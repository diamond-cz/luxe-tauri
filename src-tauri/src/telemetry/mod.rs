use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tokio::sync::{watch, Mutex};

#[cfg(windows)]
mod windows;
#[cfg(not(windows))]
mod windows {
    use super::{Hardware, TelemetryResult};
    pub(super) fn random_hex() -> TelemetryResult<String> {
        Err("random_unavailable")
    }
    pub(super) fn machine_code() -> Option<String> {
        None
    }
    pub(super) fn protect(_: &mut [u8], _: bool) -> TelemetryResult<Vec<u8>> {
        Err("storage_unavailable")
    }
    pub(super) fn hardware() -> Hardware {
        Hardware::default()
    }
    pub(super) fn cpu_vendor() -> &'static str {
        "unknown"
    }
    pub(super) fn installed_memory_kib() -> Option<u64> {
        None
    }
    pub(super) fn windows_build() -> String {
        String::new()
    }
}

pub type TelemetryResult<T> = Result<T, &'static str>;
const FILE_LIMIT: u64 = 8192;
const EVENT_NAME: &str = "app_started";
const OS_NAME: &str = "Windows";
const SDK_VERSION: &str = "aptabase-luxe@1";
const APTABASE_EVENTS: &str = "https://us.aptabase.com/api/v0/events";

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Preferences {
    enabled: bool,
    last_analytics_day: Option<String>,
    debug_receipt: Option<AnalyticsReceipt>,
    release_receipt: Option<AnalyticsReceipt>,
}

impl Preferences {
    fn receipt(&self, debug: bool) -> Option<&AnalyticsReceipt> {
        if debug {
            self.debug_receipt.as_ref()
        } else {
            self.release_receipt.as_ref()
        }
    }

    fn sent_on(&self, debug: bool, day: &str) -> bool {
        self.receipt(debug)
            .is_some_and(|receipt| receipt.event_day == day)
            || (debug && self.last_analytics_day.as_deref() == Some(day))
    }
}

#[derive(Clone, Serialize, Deserialize)]
struct AnalyticsReceipt {
    event_day: String,
    accepted_at: String,
}

#[derive(Clone, Copy, Default, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
enum AnalyticsAttempt {
    #[default]
    Pending,
    Sending,
    Accepted,
    Rejected {
        code: u16,
    },
    NetworkError,
    Cancelled,
    LocalError,
    AcceptedStorageError,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DebugStatus {
    event_name: &'static str,
    attempt: AnalyticsAttempt,
    sent_today: bool,
    last_accepted_at: Option<String>,
}

#[derive(Default, Serialize)]
pub struct Hardware {
    manufacturer: String,
    model: String,
    processor: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AnalyticsDevice {
    windows_major: &'static str,
    architecture: &'static str,
    cpu_vendor: &'static str,
    logical_cores: &'static str,
    #[serde(rename = "memoryGiBRange")]
    memory_gib_range: &'static str,
}

impl AnalyticsDevice {
    fn collect() -> Self {
        let windows_major = match windows::windows_build().parse::<u32>() {
            Ok(build) if build >= 22000 => "11",
            Ok(_) => "10",
            Err(_) => "unknown",
        };
        Self {
            windows_major,
            architecture: std::env::consts::ARCH,
            cpu_vendor: windows::cpu_vendor(),
            logical_cores: core_bucket(std::thread::available_parallelism().ok().map(usize::from)),
            memory_gib_range: memory_bucket(windows::installed_memory_kib()),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EventInfo {
    name: &'static str,
    os_name: &'static str,
    app_version: String,
    sdk_version: &'static str,
    is_debug: bool,
}

impl EventInfo {
    fn new(app_version: &str) -> Self {
        Self {
            name: EVENT_NAME,
            os_name: OS_NAME,
            app_version: app_version.to_owned(),
            sdk_version: SDK_VERSION,
            is_debug: cfg!(debug_assertions),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetryStatus {
    enabled: bool,
    machine_code: Option<String>,
    analytics_available: bool,
    storage_available: bool,
    event: Option<EventInfo>,
    hardware: Option<Hardware>,
    analytics_device: Option<AnalyticsDevice>,
    debug: Option<DebugStatus>,
}

pub struct Telemetry {
    preferences: Mutex<Preferences>,
    file: Option<PathBuf>,
    _owner: Option<File>,
    revision: watch::Sender<u64>,
    analytics_request: Mutex<()>,
    attempt: Mutex<AnalyticsAttempt>,
    client: Client,
    aptabase_key: Option<&'static str>,
    version: String,
}

impl Telemetry {
    pub fn new(directory: Option<PathBuf>, version: String) -> Arc<Self> {
        let owner = directory.as_deref().and_then(try_own_storage);
        let file = directory
            .filter(|_| owner.is_some())
            .map(|dir| dir.join("telemetry-v1.dpapi"));
        let (preferences, file) = match file.as_deref().map(read_preferences).transpose() {
            Ok(stored) => (stored.unwrap_or_default(), file),
            Err(_) => (Preferences::default(), None),
        };
        let aptabase_key = option_env!("LUXE_APTABASE_APP_KEY").filter(|key| {
            key.strip_prefix("A-US-").is_some_and(|part| {
                part.len() == 10 && part.bytes().all(|byte| byte.is_ascii_digit())
            })
        });
        let client = Client::builder()
            .timeout(Duration::from_secs(6))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("build telemetry HTTP client");
        Arc::new(Self {
            preferences: Mutex::new(preferences),
            file,
            _owner: owner,
            revision: watch::channel(0).0,
            analytics_request: Mutex::new(()),
            attempt: Mutex::default(),
            client,
            aptabase_key,
            version,
        })
    }

    fn save(&self, preferences: &Preferences) -> TelemetryResult<()> {
        let path = self.file.as_deref().ok_or("storage_unavailable")?;
        let mut bytes = serde_json::to_vec(preferences).map_err(|_| "storage_unavailable")?;
        let protected = windows::protect(&mut bytes, true);
        bytes.fill(0);
        let protected = protected?;
        let parent = path.parent().ok_or("storage_unavailable")?;
        fs::create_dir_all(parent).map_err(|_| "storage_unavailable")?;
        let random = windows::random_hex().map_err(|_| "storage_unavailable")?;
        let temporary = path.with_extension(format!("{random}.tmp"));
        let written = (|| -> std::io::Result<()> {
            let mut output = OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&temporary)?;
            output.write_all(&protected)?;
            output.sync_all()?;
            drop(output);
            fs::rename(&temporary, path)
        })();
        if written.is_err() {
            let _ = fs::remove_file(&temporary);
            return Err("storage_unavailable");
        }
        Ok(())
    }

    fn invalidate(&self) {
        self.revision
            .send_modify(|version| *version = version.wrapping_add(1));
    }

    pub async fn status(&self) -> TelemetryStatus {
        let settings = self.preferences.lock().await;
        let enabled = settings.enabled;
        let debug = if enabled && cfg!(debug_assertions) {
            Some(DebugStatus {
                event_name: EVENT_NAME,
                attempt: *self.attempt.lock().await,
                sent_today: settings.sent_on(true, &utc_day(chrono::Utc::now())),
                last_accepted_at: settings
                    .receipt(true)
                    .map(|receipt| receipt.accepted_at.clone()),
            })
        } else {
            None
        };
        drop(settings);
        let (hardware, analytics_device, machine_code) = if enabled {
            tauri::async_runtime::spawn_blocking(|| {
                (
                    Some(windows::hardware()),
                    Some(AnalyticsDevice::collect()),
                    windows::machine_code(),
                )
            })
            .await
            .unwrap_or_default()
        } else {
            (None, None, None)
        };
        TelemetryStatus {
            enabled,
            machine_code,
            analytics_available: self.aptabase_key.is_some(),
            storage_available: self.file.is_some(),
            event: enabled.then(|| EventInfo::new(&self.version)),
            hardware,
            analytics_device,
            debug,
        }
    }

    pub async fn set_preferences(self: &Arc<Self>, enabled: bool) -> TelemetryResult<()> {
        let mut current = self.preferences.lock().await;
        // Retry saving a disable request even if a prior write only revoked it in memory.
        if current.enabled && enabled {
            return Ok(());
        }
        self.invalidate();
        // Apply revocations in memory before writing. Grants only take effect on save.
        current.enabled &= enabled;
        let next = Preferences {
            enabled,
            ..current.clone()
        };
        self.save(&next)?;
        *current = next;
        drop(current);
        if enabled {
            self.start();
        }
        Ok(())
    }

    pub fn start(self: &Arc<Self>) {
        let service = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            service.report_analytics().await;
        });
    }

    async fn report_analytics(&self) {
        let _job = self.analytics_request.lock().await;
        let Some(key) = self.aptabase_key else { return };
        let now = chrono::Utc::now();
        let day = utc_day(now);
        let debug = cfg!(debug_assertions);
        let current = self.preferences.lock().await;
        if !current.enabled || current.sent_on(debug, &day) {
            return;
        }
        let mut consent = self.revision.subscribe();
        drop(current);

        let Ok(session) = windows::random_hex() else {
            *self.attempt.lock().await = AnalyticsAttempt::LocalError;
            return;
        };
        let Ok((device, hardware, machine_code)) = tauri::async_runtime::spawn_blocking(|| {
            (
                AnalyticsDevice::collect(),
                windows::hardware(),
                windows::machine_code(),
            )
        })
        .await
        else {
            *self.attempt.lock().await = AnalyticsAttempt::LocalError;
            return;
        };
        let event = analytics_event(
            &self.version,
            &session,
            now,
            &device,
            &hardware,
            machine_code.as_deref(),
        );
        let request = self
            .client
            .post(APTABASE_EVENTS)
            .header("App-Key", key)
            .json(&[event]);
        *self.attempt.lock().await = AnalyticsAttempt::Sending;
        let result = tokio::select! {
            biased;
            _ = consent.changed() => Err(AnalyticsAttempt::Cancelled),
            response = request.send() => response.map(|response| response.status()).map_err(|_| AnalyticsAttempt::NetworkError),
        };
        match result {
            Ok(status) if status.is_success() => {
                let receipt = AnalyticsReceipt {
                    event_day: day,
                    accepted_at: chrono::Utc::now()
                        .to_rfc3339_opts(chrono::SecondsFormat::Secs, true),
                };
                let mut current = self.preferences.lock().await;
                if debug {
                    current.debug_receipt = Some(receipt);
                    current.last_analytics_day = None;
                } else {
                    current.release_receipt = Some(receipt);
                }
                *self.attempt.lock().await = if self.save(&current).is_ok() {
                    AnalyticsAttempt::Accepted
                } else {
                    AnalyticsAttempt::AcceptedStorageError
                };
            }
            Ok(status) => {
                *self.attempt.lock().await = AnalyticsAttempt::Rejected {
                    code: status.as_u16(),
                }
            }
            Err(attempt) => *self.attempt.lock().await = attempt,
        }
    }
}

fn utc_day(timestamp: chrono::DateTime<chrono::Utc>) -> String {
    timestamp.format("%Y-%m-%d").to_string()
}

fn core_bucket(count: Option<usize>) -> &'static str {
    match count {
        Some(1..=4) => "1-4",
        Some(5..=8) => "5-8",
        Some(9..=16) => "9-16",
        Some(17..) => "17+",
        _ => "unknown",
    }
}

fn memory_bucket(kib: Option<u64>) -> &'static str {
    const KIB_PER_GIB: u64 = 1024 * 1024;
    match kib {
        None | Some(0) => "unknown",
        Some(kib) if kib <= 8 * KIB_PER_GIB => "<=8",
        Some(kib) if kib <= 16 * KIB_PER_GIB => ">8-16",
        Some(kib) if kib <= 32 * KIB_PER_GIB => ">16-32",
        Some(kib) if kib <= 64 * KIB_PER_GIB => ">32-64",
        Some(_) => ">64",
    }
}

fn read_preferences(path: &std::path::Path) -> TelemetryResult<Preferences> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(Preferences {
                enabled: true,
                ..Preferences::default()
            })
        }
        Err(_) => return Err("storage_unavailable"),
    };
    let mut bytes = Vec::new();
    file.take(FILE_LIMIT + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "storage_unavailable")?;
    if bytes.len() as u64 > FILE_LIMIT {
        return Err("storage_unavailable");
    }
    let mut clear = windows::protect(&mut bytes, false)?;
    let prefs = serde_json::from_slice(&clear).map_err(|_| "storage_unavailable");
    clear.fill(0);
    prefs
}

#[cfg(windows)]
fn try_own_storage(directory: &std::path::Path) -> Option<File> {
    use std::os::windows::fs::OpenOptionsExt;
    fs::create_dir_all(directory).ok()?;
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .share_mode(0)
        .open(directory.join("telemetry-v1.lock"))
        .ok()
}

#[cfg(not(windows))]
fn try_own_storage(_: &std::path::Path) -> Option<File> {
    None
}

fn analytics_event(
    version: &str,
    entropy: &str,
    timestamp: chrono::DateTime<chrono::Utc>,
    device: &AnalyticsDevice,
    hardware: &Hardware,
    machine_code: Option<&str>,
) -> serde_json::Value {
    // Aptabase accepts nonnumeric session IDs of up to 36 characters.
    let session = format!("luxe-{}", &entropy[..24]);
    let info = EventInfo::new(version);
    let mut props = json!({
        "architecture": device.architecture,
        "cpuVendor": device.cpu_vendor,
        "logicalCores": device.logical_cores,
        "memoryGiBRange": device.memory_gib_range,
    });
    for (key, value) in [
        ("deviceManufacturer", &hardware.manufacturer),
        ("deviceModel", &hardware.model),
        ("processorName", &hardware.processor),
    ] {
        if !value.is_empty() {
            props[key] = json!(value);
        }
    }
    if let Some(code) = machine_code {
        props["machineCode"] = json!(code);
    }
    json!({
        "timestamp": timestamp.to_rfc3339_opts(chrono::SecondsFormat::Millis, true),
        "sessionId": session,
        "eventName": info.name,
        "systemProps": {
            "isDebug": info.is_debug, "osName": info.os_name, "osVersion": device.windows_major,
            "appVersion": info.app_version, "sdkVersion": info.sdk_version,
        },
        "props": props,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn anonymous_payload_uses_only_the_declared_fields_and_valid_session_format() {
        let device = AnalyticsDevice {
            windows_major: "11",
            architecture: "x86_64",
            cpu_vendor: "intel",
            logical_cores: core_bucket(Some(12)),
            memory_gib_range: memory_bucket(Some(16 * 1024 * 1024)),
        };
        let event = analytics_event(
            "0.2.21",
            &"0".repeat(64),
            chrono::Utc::now(),
            &device,
            &Hardware::default(),
            None,
        );
        assert_eq!(event.as_object().unwrap().len(), 5);
        assert_eq!(event["sessionId"], "luxe-000000000000000000000000");
        assert_eq!(
            event["props"],
            json!({"architecture": "x86_64", "cpuVendor": "intel", "logicalCores": "9-16", "memoryGiBRange": ">8-16"})
        );
        assert_eq!(event["systemProps"].as_object().unwrap().len(), 5);
        assert_eq!(event["systemProps"]["osVersion"], "11");
        let preview = serde_json::to_value(&device).unwrap();
        for (key, value) in event["props"].as_object().unwrap() {
            assert_eq!(&preview[key.as_str()], value);
        }
        assert_eq!(preview["windowsMajor"], event["systemProps"]["osVersion"]);

        let hardware = Hardware {
            manufacturer: "Fixture manufacturer".into(),
            model: "Fixture model".into(),
            processor: "Fixture processor".into(),
        };
        let extended = analytics_event(
            "0.2.21",
            &"0".repeat(64),
            chrono::Utc::now(),
            &device,
            &hardware,
            None,
        );
        assert_eq!(
            extended["props"],
            json!({
                "architecture": "x86_64", "cpuVendor": "intel", "logicalCores": "9-16", "memoryGiBRange": ">8-16",
                "deviceManufacturer": "Fixture manufacturer", "deviceModel": "Fixture model", "processorName": "Fixture processor",
            })
        );
        let missing = analytics_event(
            "0.2.21",
            &"0".repeat(64),
            chrono::Utc::now(),
            &device,
            &Hardware::default(),
            None,
        );
        assert_eq!(missing["props"], event["props"]);
        let code = "LUXE1-0123456789ABCDEF0123456789ABCDEF";
        let identified = analytics_event(
            "0.2.21",
            &"0".repeat(64),
            chrono::Utc::now(),
            &device,
            &hardware,
            Some(code),
        );
        assert_eq!(identified["props"]["machineCode"], code);
        assert_eq!(identified["props"].as_object().unwrap().len(), 8);
    }

    #[test]
    fn installed_memory_reports_only_the_declared_ranges() {
        assert_eq!(memory_bucket(None), "unknown");
        assert_eq!(memory_bucket(Some(0)), "unknown");
        for (gib, bucket, above) in [
            (8, "<=8", ">8-16"),
            (16, ">8-16", ">16-32"),
            (32, ">16-32", ">32-64"),
            (64, ">32-64", ">64"),
        ] {
            let kib = gib * 1024 * 1024;
            assert_eq!(memory_bucket(Some(kib)), bucket);
            assert_eq!(memory_bucket(Some(kib + 1)), above);
        }
    }

    #[tokio::test]
    async fn disabled_status_hides_device_information() {
        let telemetry = Telemetry::new(None, "0.2.21".to_owned());

        let status = telemetry.status().await;
        assert!(!status.enabled);
        assert!(status.machine_code.is_none());
        assert!(status.event.is_none());
        assert!(status.hardware.is_none());
        assert!(status.analytics_device.is_none());
        assert!(status.debug.is_none());
    }

    #[test]
    fn preferences_ignore_old_alias_and_keep_consent_and_debug_quota() {
        let defaults: Preferences = serde_json::from_value(json!({})).unwrap();
        assert!(!defaults.enabled);
        let mut prefs: Preferences = serde_json::from_value(json!({
            "enabled": true, "alias": "Operator", "share_profile": true,
            "credential": {}, "last_analytics_day": "2026-12-31"
        }))
        .unwrap();
        assert!(prefs.enabled);
        assert!(prefs.sent_on(true, "2026-12-31"));
        assert!(!prefs.sent_on(false, "2026-12-31"));
        prefs.release_receipt = Some(AnalyticsReceipt {
            event_day: "2027-01-01".to_owned(),
            accepted_at: "2027-01-01T00:00:01Z".to_owned(),
        });
        assert!(prefs.sent_on(false, "2027-01-01"));
        assert!(!prefs.sent_on(true, "2027-01-01"));
        let saved = serde_json::to_value(&prefs).unwrap();
        assert!(saved.get("alias").is_none());
        assert!(saved.get("share_profile").is_none());
        assert!(saved.get("credential").is_none());
        let old_opt_out: Preferences = serde_json::from_value(json!({
            "enabled": false, "include_hardware": true, "include_machine_code": true
        }))
        .unwrap();
        assert!(!old_opt_out.enabled);
        let saved_opt_out = serde_json::to_value(&old_opt_out).unwrap();
        assert!(saved_opt_out.get("include_hardware").is_none());
        assert!(saved_opt_out.get("include_machine_code").is_none());
    }

    #[cfg(windows)]
    #[tokio::test]
    async fn first_run_enables_telemetry_and_a_saved_opt_out_survives_restart() {
        let directory = std::env::temp_dir().join(format!(
            "luxe-telemetry-opt-out-{}",
            windows::random_hex().unwrap()
        ));
        let telemetry = Telemetry::new(Some(directory.clone()), "0.2.21".into());
        assert!(telemetry.preferences.lock().await.enabled);
        telemetry.set_preferences(false).await.unwrap();
        drop(telemetry);
        let restarted = Telemetry::new(Some(directory.clone()), "0.2.21".into());
        assert!(!restarted.status().await.enabled);
        drop(restarted);
        fs::remove_dir_all(directory).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn protected_preferences_round_trip_and_have_one_runtime_owner() {
        let directory =
            std::env::temp_dir().join(format!("luxe-telemetry-{}", windows::random_hex().unwrap()));
        let owner = try_own_storage(&directory).unwrap();
        assert!(try_own_storage(&directory).is_none());
        let mut original = b"fixture preferences".to_vec();
        let mut protected = windows::protect(&mut original, true).unwrap();
        assert_ne!(original, protected);
        assert_eq!(windows::protect(&mut protected, false).unwrap(), original);
        drop(owner);
        fs::remove_dir_all(directory).unwrap();
    }
}
