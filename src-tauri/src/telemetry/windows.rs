use sha2::{Digest, Sha256};
use windows::core::{w, PCWSTR};
use windows::Storage::Streams::DataReader;
use windows::System::Profile::{SystemIdentification, SystemIdentificationSource};
use windows::Win32::Foundation::{LocalFree, ERROR_SUCCESS, HLOCAL};
use windows::Win32::Security::Cryptography::{
    BCryptGenRandom, CryptProtectData, CryptUnprotectData, BCRYPT_USE_SYSTEM_PREFERRED_RNG,
    CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
};
use windows::Win32::System::Registry::{RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ};
use windows::Win32::System::SystemInformation::GetPhysicallyInstalledSystemMemory;
use windows::Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED};

use super::{Hardware, TelemetryResult};

pub(super) fn random_hex() -> TelemetryResult<String> {
    let mut bytes = [0; 32];
    unsafe { BCryptGenRandom(None, &mut bytes, BCRYPT_USE_SYSTEM_PREFERRED_RNG) }
        .ok()
        .map_err(|_| "random_unavailable")?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

pub(super) fn machine_code() -> Option<String> {
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { RoUninitialize() };
        }
    }
    unsafe { RoInitialize(RO_INIT_MULTITHREADED) }.ok()?;
    let _apartment = Apartment;
    let system = SystemIdentification::GetSystemIdForPublisher().ok()?;
    if system.Source().ok()? == SystemIdentificationSource::None {
        return None;
    }
    let buffer = system.Id().ok()?;
    let size = buffer.Length().ok()? as usize;
    if !(1..=256).contains(&size) {
        return None;
    }
    let mut bytes = vec![0; size];
    DataReader::FromBuffer(&buffer)
        .and_then(|reader| reader.ReadBytes(&mut bytes))
        .ok()?;
    // Preserve the previous domain and format so the same publisher ID yields the same code.
    let digest = Sha256::new()
        .chain_update(b"io.luxe.tauri/device-profile/v1\0")
        .chain_update(&bytes)
        .finalize();
    bytes.fill(0);
    let code: String = digest[..16]
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect();
    Some(format!("LUXE1-{code}"))
}

fn registry_string(key: PCWSTR, name: PCWSTR) -> String {
    let mut buffer = [0u16; 256];
    let mut bytes = std::mem::size_of_val(&buffer) as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_LOCAL_MACHINE,
            key,
            name,
            RRF_RT_REG_SZ,
            None,
            Some(buffer.as_mut_ptr().cast()),
            Some(&mut bytes),
        )
    };
    if status != ERROR_SUCCESS {
        return String::new();
    }
    let end = buffer
        .iter()
        .position(|value| *value == 0)
        .unwrap_or(buffer.len());
    String::from_utf16_lossy(&buffer[..end])
        .trim()
        .chars()
        .filter(|value| !value.is_control())
        .take(80)
        .collect()
}

pub(super) fn windows_build() -> String {
    registry_string(
        w!(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion"),
        w!("CurrentBuildNumber"),
    )
}

pub(super) fn cpu_vendor() -> &'static str {
    match registry_string(
        w!(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"),
        w!("VendorIdentifier"),
    )
    .as_str()
    {
        "GenuineIntel" => "intel",
        "AuthenticAMD" => "amd",
        "" => "unknown",
        _ => "other",
    }
}

pub(super) fn installed_memory_kib() -> Option<u64> {
    let mut kib = 0;
    unsafe { GetPhysicallyInstalledSystemMemory(&mut kib) }.ok()?;
    Some(kib)
}

pub(super) fn hardware() -> Hardware {
    let bios = w!(r"HARDWARE\DESCRIPTION\System\BIOS");
    Hardware {
        manufacturer: registry_string(bios, w!("SystemManufacturer")),
        model: registry_string(bios, w!("SystemProductName")),
        processor: registry_string(
            w!(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"),
            w!("ProcessorNameString"),
        ),
    }
}

pub(super) fn protect(bytes: &mut [u8], encrypt: bool) -> TelemetryResult<Vec<u8>> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_mut_ptr(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    unsafe {
        if encrypt {
            CryptProtectData(
                &input,
                PCWSTR::null(),
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        }
    }
    .map_err(|_| "storage_unavailable")?;
    if output.pbData.is_null() {
        return Err("storage_unavailable");
    }
    let result =
        unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe { LocalFree(Some(HLOCAL(output.pbData.cast()))) };
    Ok(result)
}
