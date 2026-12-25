//! Admission before any await: no unbounded queue of complete source Strings.
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;

pub const SNAPSHOT_INPUT_LIMIT: usize = 16 * 1024 * 1024;
#[derive(Default)]
pub struct SnapshotAdmission {
    active: AtomicBool,
    bytes: AtomicUsize,
}
pub struct SnapshotPermit {
    gate: Arc<SnapshotAdmission>,
}
#[derive(Debug, PartialEq, Eq)]
pub enum AdmissionFailure {
    TooLarge,
    Busy,
}
impl SnapshotAdmission {
    pub fn try_admit(self: &Arc<Self>, bytes: usize) -> Result<SnapshotPermit, AdmissionFailure> {
        if bytes > SNAPSHOT_INPUT_LIMIT {
            return Err(AdmissionFailure::TooLarge);
        }
        if self
            .active
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return Err(AdmissionFailure::Busy);
        }
        self.bytes.store(bytes, Ordering::Release);
        Ok(SnapshotPermit {
            gate: Arc::clone(self),
        })
    }
}
impl Drop for SnapshotPermit {
    fn drop(&mut self) {
        self.gate.bytes.store(0, Ordering::Release);
        self.gate.active.store(false, Ordering::Release);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn oversized_input_is_rejected_before_work_and_congestion_does_not_queue_sources() {
        let gate = Arc::new(SnapshotAdmission::default());
        assert!(matches!(
            gate.try_admit(SNAPSHOT_INPUT_LIMIT + 1),
            Err(AdmissionFailure::TooLarge)
        ));
        assert_eq!(gate.bytes.load(Ordering::Acquire), 0);
        let active = gate.try_admit(SNAPSHOT_INPUT_LIMIT).unwrap();
        for _ in 0..128 {
            assert!(matches!(gate.try_admit(1024), Err(AdmissionFailure::Busy)));
        }
        assert_eq!(gate.bytes.load(Ordering::Acquire), SNAPSHOT_INPUT_LIMIT);
        drop(active);
        assert_eq!(gate.bytes.load(Ordering::Acquire), 0);
        assert!(gate.try_admit(1024).is_ok());
    }
    #[test]
    fn owner_cancellation_does_not_release_an_in_progress_worker_permit() {
        let gate = Arc::new(SnapshotAdmission::default());
        let permit = gate.try_admit(100).unwrap();
        let (release, wait) = std::sync::mpsc::channel();
        let worker = std::thread::spawn(move || {
            let _permit = permit;
            wait.recv().unwrap();
        });
        // A caller can disappear, but the blocking worker owns admission until it finishes.
        assert!(matches!(gate.try_admit(1), Err(AdmissionFailure::Busy)));
        release.send(()).unwrap();
        worker.join().unwrap();
        assert!(gate.try_admit(1).is_ok());
    }
}
