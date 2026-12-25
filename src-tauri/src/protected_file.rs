//! Atomically create a sensitive temporary file with the source security descriptor.
//! Never write cleartext first and tighten permissions afterward.
use std::fs::File;
use std::io;
use std::path::Path;

#[cfg(windows)]
fn native_error(error: windows::core::Error) -> io::Error {
    io::Error::from_raw_os_error(error.code().0 & 0xffff)
}

#[cfg(windows)]
pub fn reject_encrypted_attributes(attributes: u32) -> io::Result<()> {
    use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_ENCRYPTED;
    if attributes & FILE_ATTRIBUTE_ENCRYPTED.0 != 0 {
        return Err(io::Error::new(
            io::ErrorKind::Unsupported,
            "EFS-encrypted sources are not supported for temporary/recovery copies",
        ));
    }
    Ok(())
}

#[cfg(windows)]
pub fn create_new(path: &Path, source: &Path) -> io::Result<File> {
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::fs::MetadataExt;
    use std::os::windows::io::FromRawHandle;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{LocalFree, GENERIC_WRITE, HLOCAL};
    use windows::Win32::Security::Authorization::{GetNamedSecurityInfoW, SE_FILE_OBJECT};
    use windows::Win32::Security::{
        SetSecurityDescriptorControl, DACL_SECURITY_INFORMATION, GROUP_SECURITY_INFORMATION,
        OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES, SE_DACL_PROTECTED,
    };
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_MODE,
    };
    reject_encrypted_attributes(std::fs::metadata(source)?.file_attributes())?;
    let source: Vec<u16> = source.as_os_str().encode_wide().chain(Some(0)).collect();
    let destination: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    struct Descriptor(PSECURITY_DESCRIPTOR);
    impl Drop for Descriptor {
        fn drop(&mut self) {
            unsafe {
                let _ = LocalFree(Some(HLOCAL(self.0 .0)));
            }
        }
    }
    let mut descriptor = PSECURITY_DESCRIPTOR::default();
    let error = unsafe {
        GetNamedSecurityInfoW(
            PCWSTR(source.as_ptr()),
            SE_FILE_OBJECT,
            DACL_SECURITY_INFORMATION | OWNER_SECURITY_INFORMATION | GROUP_SECURITY_INFORMATION,
            None,
            None,
            None,
            None,
            &mut descriptor,
        )
    };
    if error.0 != 0 {
        return Err(io::Error::from_raw_os_error(error.0 as i32));
    }
    let descriptor = Descriptor(descriptor);
    // Protect the in-memory descriptor before creation so the destination parent cannot
    // append inherited grants. No source ACL or global security policy is modified.
    unsafe { SetSecurityDescriptorControl(descriptor.0, SE_DACL_PROTECTED, SE_DACL_PROTECTED) }
        .map_err(native_error)?;
    let attributes = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: descriptor.0 .0,
        bInheritHandle: false.into(),
    };
    let handle = unsafe {
        CreateFileW(
            PCWSTR(destination.as_ptr()),
            GENERIC_WRITE.0,
            FILE_SHARE_MODE(0),
            Some(&attributes),
            CREATE_NEW,
            FILE_ATTRIBUTE_NORMAL,
            None,
        )
    }
    .map_err(native_error)?;
    // CreateFileW returned a unique owned handle; File closes it on every later path.
    Ok(unsafe { File::from_raw_handle(handle.0) })
}

#[cfg(windows)]
pub fn check_copy_target(source: &Path, target: &Path) -> io::Result<()> {
    use std::os::windows::fs::MetadataExt;
    reject_encrypted_attributes(std::fs::metadata(source)?.file_attributes())?;
    reject_encrypted_attributes(std::fs::metadata(target)?.file_attributes())?;
    if access_descriptor(source)? != access_descriptor(target)? {
        return Err(io::Error::new(
            io::ErrorKind::PermissionDenied,
            "existing Save As target has a different security descriptor; select a new filename",
        ));
    }
    Ok(())
}

#[cfg(windows)]
fn access_descriptor(path: &Path) -> io::Result<String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Authorization::{
        ConvertSecurityDescriptorToStringSecurityDescriptorW, GetNamedSecurityInfoW,
        SDDL_REVISION_1, SE_FILE_OBJECT,
    };
    use windows::Win32::Security::{
        DACL_SECURITY_INFORMATION, GROUP_SECURITY_INFORMATION, OWNER_SECURITY_INFORMATION,
        PSECURITY_DESCRIPTOR,
    };
    let name: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
    let info = DACL_SECURITY_INFORMATION | OWNER_SECURITY_INFORMATION | GROUP_SECURITY_INFORMATION;
    let mut descriptor = PSECURITY_DESCRIPTOR::default();
    let result = unsafe {
        GetNamedSecurityInfoW(
            PCWSTR(name.as_ptr()),
            SE_FILE_OBJECT,
            info,
            None,
            None,
            None,
            None,
            &mut descriptor,
        )
    };
    if result.0 != 0 {
        return Err(io::Error::from_raw_os_error(result.0 as i32));
    }
    let mut string = PWSTR::null();
    let converted = unsafe {
        ConvertSecurityDescriptorToStringSecurityDescriptorW(
            descriptor,
            SDDL_REVISION_1,
            info,
            &mut string,
            None,
        )
    };
    let value = converted.map_err(native_error).and_then(|_| {
        unsafe { string.to_string() }
            .map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error.to_string()))
    });
    unsafe {
        if !string.is_null() {
            let _ = LocalFree(Some(HLOCAL(string.0.cast())));
        }
        let _ = LocalFree(Some(HLOCAL(descriptor.0)));
    }
    value
}

#[cfg(not(windows))]
pub fn check_copy_target(_source: &Path, _target: &Path) -> io::Result<()> {
    Ok(())
}

#[cfg(not(windows))]
pub fn create_new(path: &Path, source: &Path) -> io::Result<File> {
    use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
    let mode = std::fs::metadata(source)?.mode() & 0o777;
    std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(mode)
        .open(path)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    #[test]
    fn encrypted_source_policy_fails_closed_without_writing_bytes() {
        assert_eq!(
            reject_encrypted_attributes(0x4000).unwrap_err().kind(),
            io::ErrorKind::Unsupported
        );
        assert!(reject_encrypted_attributes(0x80).is_ok());
    }

    #[test]
    fn new_file_has_the_source_dacl_and_is_protected_before_first_write() {
        use std::io::Write;
        use std::os::windows::ffi::OsStrExt;
        use std::os::windows::io::FromRawHandle;
        use windows::core::{PCWSTR, PWSTR};
        use windows::Win32::Foundation::{LocalFree, GENERIC_WRITE, HLOCAL};
        use windows::Win32::Security::Authorization::{
            ConvertSecurityDescriptorToStringSecurityDescriptorW,
            ConvertStringSecurityDescriptorToSecurityDescriptorW, GetNamedSecurityInfoW,
            SDDL_REVISION_1, SE_FILE_OBJECT,
        };
        use windows::Win32::Security::{
            GetSecurityDescriptorControl, DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR,
            SECURITY_ATTRIBUTES, SE_DACL_PROTECTED,
        };
        use windows::Win32::Storage::FileSystem::{
            CreateFileW, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_MODE,
        };
        let root = std::env::temp_dir().join(format!(
            "luxe-protected-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let source = root.join("source.cpp");
        let copy = root.join("private.tmp");
        let sddl: Vec<u16> = "D:P(A;;FA;;;SY)(A;;FA;;;BA)(A;;FA;;;OW)"
            .encode_utf16()
            .chain(Some(0))
            .collect();
        let mut descriptor = PSECURITY_DESCRIPTOR::default();
        unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                PCWSTR(sddl.as_ptr()),
                SDDL_REVISION_1,
                &mut descriptor,
                None,
            )
        }
        .unwrap();
        let attributes = SECURITY_ATTRIBUTES {
            nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
            lpSecurityDescriptor: descriptor.0,
            bInheritHandle: false.into(),
        };
        let wide: Vec<u16> = source.as_os_str().encode_wide().chain(Some(0)).collect();
        let handle = unsafe {
            CreateFileW(
                PCWSTR(wide.as_ptr()),
                GENERIC_WRITE.0,
                FILE_SHARE_MODE(0),
                Some(&attributes),
                CREATE_NEW,
                FILE_ATTRIBUTE_NORMAL,
                None,
            )
        }
        .unwrap();
        unsafe {
            let _ = LocalFree(Some(HLOCAL(descriptor.0)));
        }
        let mut file = unsafe { File::from_raw_handle(handle.0) };
        file.write_all(b"fixture").unwrap();
        drop(file);
        let destination = create_new(&copy, &source).unwrap();
        fn acl(path: &Path) -> (String, u16) {
            let name: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
            let mut descriptor = PSECURITY_DESCRIPTOR::default();
            let result = unsafe {
                GetNamedSecurityInfoW(
                    PCWSTR(name.as_ptr()),
                    SE_FILE_OBJECT,
                    DACL_SECURITY_INFORMATION,
                    None,
                    None,
                    None,
                    None,
                    &mut descriptor,
                )
            };
            assert_eq!(result.0, 0);
            let mut control = 0;
            let mut revision = 0;
            unsafe { GetSecurityDescriptorControl(descriptor, &mut control, &mut revision) }
                .unwrap();
            let mut string = PWSTR::null();
            unsafe {
                ConvertSecurityDescriptorToStringSecurityDescriptorW(
                    descriptor,
                    SDDL_REVISION_1,
                    DACL_SECURITY_INFORMATION,
                    &mut string,
                    None,
                )
            }
            .unwrap();
            let result = unsafe { string.to_string() }.unwrap();
            unsafe {
                let _ = LocalFree(Some(HLOCAL(string.0.cast())));
                let _ = LocalFree(Some(HLOCAL(descriptor.0)));
            }
            (result, control)
        }
        // Close the zero-share creation handle; no sensitive bytes have been written yet.
        drop(destination);
        let (source_acl, _) = acl(&source);
        let (copy_acl, control) = acl(&copy);
        assert_eq!(source_acl, copy_acl);
        assert_ne!(control & SE_DACL_PROTECTED.0, 0);
        assert_eq!(std::fs::metadata(&copy).unwrap().len(), 0);
        let duplicate = create_new(&copy, &source).unwrap_err();
        assert!(matches!(duplicate.raw_os_error(), Some(80 | 183)));
        std::fs::remove_dir_all(root).unwrap();
    }
}
