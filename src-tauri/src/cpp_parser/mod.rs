pub mod card_source;
mod isp7s_fragment;
pub mod parser;
pub mod path_query;
pub mod search;
pub mod snapshot_admission;
pub mod types;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::SystemTime;

use dashmap::DashMap;
use parking_lot::Mutex;

use crate::error::{AppError, AppResult};
use types::ParseResult;

/// Cached per-file parse result. Re-uses the parsed AST when `mtime` matches.
pub struct CppParserCache {
    inner: DashMap<PathBuf, CachedEntry>,
    parse_lock: Mutex<()>,
    tick: AtomicU64,
    snapshots: Mutex<std::collections::HashMap<PathBuf, MemorySnapshot>>,
}

struct MemorySnapshot {
    source: Arc<str>,
    parsed: Arc<ParseResult>,
    estimated_bytes: usize,
}
const SNAPSHOT_PREFIX: &str = "luxe-memory-source-";
const SNAPSHOT_BYTES: usize = 32 * 1024 * 1024;

struct CachedEntry {
    mtime: SystemTime,
    parsed: Arc<ParseResult>,
    last_used: AtomicU64,
}

const CACHE_LIMIT: usize = 3;

impl Default for CppParserCache {
    fn default() -> Self {
        Self::new()
    }
}

impl CppParserCache {
    pub fn new() -> Self {
        Self {
            inner: DashMap::new(),
            parse_lock: Mutex::new(()),
            tick: AtomicU64::new(1),
            snapshots: Mutex::new(std::collections::HashMap::new()),
        }
    }

    /// Get a parsed result for `path`; re-parses if the file's mtime changed.
    pub fn get(&self, path: &Path) -> AppResult<Arc<ParseResult>> {
        if path.to_string_lossy().starts_with(SNAPSHOT_PREFIX) {
            return self
                .snapshots
                .lock()
                .get(path)
                .map(|snapshot| Arc::clone(&snapshot.parsed))
                .ok_or_else(|| AppError::NotFound("expired in-memory source snapshot".into()));
        }
        let canon: PathBuf = std::fs::canonicalize(path)?;
        let mtime = std::fs::metadata(&canon)?.modified()?;

        if let Some(entry) = self.inner.get(&canon) {
            if entry.mtime == mtime {
                entry
                    .last_used
                    .store(self.tick.fetch_add(1, Ordering::Relaxed), Ordering::Relaxed);
                return Ok(Arc::clone(&entry.parsed));
            }
        }

        let _guard = self.parse_lock.lock();
        if let Some(entry) = self.inner.get(&canon) {
            if entry.mtime == mtime {
                entry
                    .last_used
                    .store(self.tick.fetch_add(1, Ordering::Relaxed), Ordering::Relaxed);
                return Ok(Arc::clone(&entry.parsed));
            }
        }

        let parsed = parser::parse_file(&canon)?;
        let arc = Arc::new(parsed);
        self.inner.insert(
            canon.clone(),
            CachedEntry {
                mtime,
                parsed: Arc::clone(&arc),
                last_used: AtomicU64::new(self.tick.fetch_add(1, Ordering::Relaxed)),
            },
        );

        // Keep recently used parse trees without retaining every imported file.
        while self.inner.len() > CACHE_LIMIT {
            // Evict the least recently used tree, keeping the new result.
            let mut oldest_key: Option<PathBuf> = None;
            let mut oldest_t: Option<u64> = None;
            for kv in self.inner.iter() {
                if kv.key() == &canon {
                    continue;
                }
                let last_used = kv.value().last_used.load(Ordering::Relaxed);
                match oldest_t {
                    None => {
                        oldest_t = Some(last_used);
                        oldest_key = Some(kv.key().clone());
                    }
                    Some(t) if last_used < t => {
                        oldest_t = Some(last_used);
                        oldest_key = Some(kv.key().clone());
                    }
                    _ => {}
                }
            }
            if let Some(k) = oldest_key {
                self.inner.remove(&k);
            }
        }
        Ok(arc)
    }

    pub fn parse_snapshot(&self, file_label: &str, text: String) -> AppResult<String> {
        if text.len() > 16 * 1024 * 1024 {
            return Err(AppError::Invalid("source snapshot exceeds 16 MiB".into()));
        }
        let parsed = Arc::new(parser::parse_source(file_label, &text)?);
        let estimated_bytes = text
            .len()
            .saturating_add(serde_json::to_vec(parsed.as_ref())?.len().saturating_mul(2));
        let mut snapshots = self.snapshots.lock();
        if snapshots.len() >= 32
            || snapshots
                .values()
                .map(|snapshot| snapshot.estimated_bytes)
                .sum::<usize>()
                + estimated_bytes
                > SNAPSHOT_BYTES
        {
            return Err(AppError::Invalid("source snapshot budget exhausted".into()));
        }
        let handle = format!(
            "{SNAPSHOT_PREFIX}{}-{}",
            std::process::id(),
            self.tick.fetch_add(1, Ordering::Relaxed)
        );
        snapshots.insert(
            PathBuf::from(&handle),
            MemorySnapshot {
                source: Arc::from(text),
                parsed,
                estimated_bytes,
            },
        );
        Ok(handle)
    }

    pub fn release_snapshot(&self, handle: &str) {
        self.snapshots.lock().remove(Path::new(handle));
    }

    /// Pin an immutable source/AST pair in one lookup. Release revokes only future lookups.
    pub fn pin(&self, path: &Path) -> AppResult<(Arc<str>, Arc<ParseResult>)> {
        if path.to_string_lossy().starts_with(SNAPSHOT_PREFIX) {
            let snapshots = self.snapshots.lock();
            return snapshots
                .get(path)
                .map(|snapshot| (Arc::clone(&snapshot.source), Arc::clone(&snapshot.parsed)))
                .ok_or_else(|| AppError::NotFound("expired in-memory source snapshot".into()));
        }
        Ok((self.source(path)?, self.get(path)?))
    }

    pub fn source(&self, path: &Path) -> AppResult<Arc<str>> {
        if path.to_string_lossy().starts_with(SNAPSHOT_PREFIX) {
            return self
                .snapshots
                .lock()
                .get(path)
                .map(|snapshot| Arc::clone(&snapshot.source))
                .ok_or_else(|| AppError::NotFound("expired in-memory source snapshot".into()));
        }
        Ok(Arc::from(crate::source_text::read_source(path)?))
    }

    pub fn clear(&self) {
        let _guard = self.parse_lock.lock();
        self.inner.clear();
    }

    pub fn len(&self) -> usize {
        self.inner.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pinned_memory_pair_survives_release_until_resolve_finishes() {
        let cache = CppParserCache::new();
        let handle = cache
            .parse_snapshot(
                "source.cpp",
                "// selected keyword\nint values[] = { 1, 2 };".into(),
            )
            .unwrap();
        let (source, parsed) = cache.pin(Path::new(&handle)).unwrap();
        cache.release_snapshot(&handle);
        assert!(cache.pin(Path::new(&handle)).is_err());
        assert!(cache.get(Path::new(&handle)).is_err());
        let spec = card_source::CardSourceSpec {
            keywords: vec!["selected keyword".into()],
            ..Default::default()
        };
        let hit = card_source::resolve_source(&source, &parsed, &spec).unwrap();
        assert_eq!(hit.jump_line, 1);
        assert!(source.contains("int values"));
    }

    #[test]
    fn memory_snapshots_never_need_disk_and_release_is_exact() {
        let cache = CppParserCache::new();
        let handle = cache
            .parse_snapshot("missing-AE.cpp", "int values[] = { 1, 2, 3 };".into())
            .unwrap();
        let path = Path::new(&handle);
        assert!(!path.exists());
        assert_eq!(&*cache.source(path).unwrap(), "int values[] = { 1, 2, 3 };");
        assert!(cache.get(path).is_ok());
        cache.clear(); // Generic disk-cache trimming cannot revoke active snapshot leases.
        assert!(cache.get(path).is_ok());
        cache.release_snapshot(&handle);
        assert!(cache.get(path).is_err());
        assert!(cache.source(path).is_err());
    }

    #[test]
    fn memory_snapshot_budget_rejects_without_evicting_active_readers() {
        let cache = CppParserCache::new();
        let mut handles = Vec::new();
        for _ in 0..32 {
            handles.push(
                cache
                    .parse_snapshot("source.cpp", "int x = 1;".into())
                    .unwrap(),
            );
        }
        assert!(cache
            .parse_snapshot("source.cpp", "int x = 2;".into())
            .is_err());
        assert!(cache.get(Path::new(&handles[0])).is_ok());
        for handle in handles {
            cache.release_snapshot(&handle);
        }
        assert!(cache
            .parse_snapshot("source.cpp", "int x = 3;".into())
            .is_ok());
    }

    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn concurrent_reads_share_a_bounded_cache() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir =
            std::env::temp_dir().join(format!("luxe-cpp-cache-{}-{unique}", std::process::id()));
        std::fs::create_dir(&dir).unwrap();
        let paths: Vec<_> = (0..5)
            .map(|index| {
                let path = dir.join(format!("sample-{index}.cpp"));
                std::fs::write(&path, format!("int value_{index} = {index};\n")).unwrap();
                path
            })
            .collect();

        let cache = Arc::new(CppParserCache::new());
        let handles: Vec<_> = (0..8)
            .map(|_| {
                let cache = Arc::clone(&cache);
                let path = paths[0].clone();
                std::thread::spawn(move || cache.get(&path).unwrap())
            })
            .collect();
        let results: Vec<_> = handles
            .into_iter()
            .map(|handle| handle.join().unwrap())
            .collect();
        assert!(results
            .iter()
            .all(|result| Arc::ptr_eq(result, &results[0])));

        for path in paths.iter().skip(1) {
            cache.get(path).unwrap();
        }
        assert_eq!(cache.len(), CACHE_LIMIT);
        assert!(Arc::ptr_eq(
            &cache.get(&paths[4]).unwrap(),
            &cache.get(&paths[4]).unwrap()
        ));

        std::fs::remove_dir_all(dir).unwrap();
    }
}
