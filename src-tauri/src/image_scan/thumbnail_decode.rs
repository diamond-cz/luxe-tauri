//! Thumbnail decoding and encoding only. Cache ownership, publication and cleanup stay in the parent.

use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use image::{metadata::Orientation, DynamicImage, ImageDecoder, ImageEncoder, Limits};

use crate::error::{AppError, AppResult};

use super::{EncodedThumbnail, MAX_DECODE_ALLOC};

pub(super) fn generate_image_thumbnail(
    path: &Path,
    size: u32,
    allow_embedded: bool,
    allow_platform_thumbnail: bool,
) -> AppResult<EncodedThumbnail> {
    if allow_embedded {
        if let Some(thumbnail) = embedded_thumbnail_data_url_from_jpeg_file(path, size) {
            return Ok(thumbnail);
        }
    }
    if allow_platform_thumbnail {
        if let Some(data_url) = platform_thumbnail_data_url(path, size) {
            return Ok(data_url);
        }
    }

    if is_jpeg_path(path) {
        let orientation = read_image_orientation(path).unwrap_or(Orientation::NoTransforms);
        if let Ok(encoded) = generate_turbojpeg_thumbnail(path, size, orientation) {
            return Ok(encoded);
        }
    }

    let reader = image::ImageReader::open(path)?;
    let mut decoder = reader
        .with_guessed_format()?
        .into_decoder()
        .map_err(|err| AppError::Other(format!("thumbnail decode error: {err}")))?;
    let mut decode_limits = Limits::default();
    decode_limits.max_image_width = Some(16_000);
    decode_limits.max_image_height = Some(16_000);
    decode_limits.max_alloc = Some(MAX_DECODE_ALLOC);
    decoder
        .set_limits(decode_limits)
        .map_err(|err| AppError::Other(format!("thumbnail decode limits exceeded: {err}")))?;
    let exif = decoder
        .exif_metadata()
        .map_err(|err| AppError::Other(format!("thumbnail EXIF read error: {err}")))?;
    let orientation = decoder
        .orientation()
        .map_err(|err| AppError::Other(format!("thumbnail orientation error: {err}")))?;
    if allow_embedded {
        if let Some(exif) = exif.as_deref() {
            if let Some(thumbnail) = embedded_thumbnail_data_url(exif, orientation, size) {
                return Ok(thumbnail);
            }
        }
    }

    let mut img = DynamicImage::from_decoder(decoder)
        .map_err(|err| AppError::Other(format!("thumbnail decode error: {err}")))?;
    img.apply_orientation(orientation);
    encode_png_thumbnail_data_url(img, size)
}

fn is_jpeg_path(path: &Path) -> bool {
    matches!(
        path.extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.to_ascii_lowercase())
            .as_deref(),
        Some("jpg" | "jpeg"),
    )
}

fn read_image_orientation(path: &Path) -> AppResult<Orientation> {
    let mut decoder = image::ImageReader::open(path)?
        .with_guessed_format()?
        .into_decoder()
        .map_err(|err| AppError::Other(format!("JPEG metadata decoder error: {err}")))?;
    decoder
        .orientation()
        .map_err(|err| AppError::Other(format!("JPEG orientation error: {err}")))
}

fn generate_turbojpeg_thumbnail(
    path: &Path,
    size: u32,
    orientation: Orientation,
) -> AppResult<EncodedThumbnail> {
    let jpeg_data = fs::read(path)?;
    let mut decompressor = turbojpeg::Decompressor::new()
        .map_err(|err| AppError::Other(format!("TurboJPEG initialization error: {err}")))?;
    let header = decompressor
        .read_header(&jpeg_data)
        .map_err(|err| AppError::Other(format!("TurboJPEG header error: {err}")))?;
    let max_dimension = header.width.max(header.height);
    let scale = turbojpeg::Decompressor::supported_scaling_factors()
        .into_iter()
        .filter(|factor| factor.scale(max_dimension) >= size as usize)
        .min_by_key(|factor| factor.scale(max_dimension))
        .unwrap_or(turbojpeg::ScalingFactor::ONE_EIGHTH);
    decompressor
        .set_scaling_factor(scale)
        .map_err(|err| AppError::Other(format!("TurboJPEG scaling error: {err}")))?;
    let scaled = header.scaled(scale);
    let pixel_size = turbojpeg::PixelFormat::RGBA.size();
    let mut decoded = turbojpeg::Image {
        pixels: vec![0; scaled.width * scaled.height * pixel_size],
        width: scaled.width,
        pitch: scaled.width * pixel_size,
        height: scaled.height,
        format: turbojpeg::PixelFormat::RGBA,
    };
    decompressor
        .decompress(&jpeg_data, decoded.as_deref_mut())
        .map_err(|err| AppError::Other(format!("TurboJPEG decode error: {err}")))?;
    let mut image = DynamicImage::ImageRgba8(
        image::RgbaImage::from_raw(scaled.width as u32, scaled.height as u32, decoded.pixels)
            .ok_or_else(|| AppError::Other("TurboJPEG returned invalid image dimensions".into()))?,
    );
    image.apply_orientation(orientation);
    encode_png_thumbnail_data_url(image, size)
}

pub(super) fn embedded_thumbnail_data_url_from_jpeg_file(
    path: &Path,
    size: u32,
) -> Option<EncodedThumbnail> {
    let mut file = fs::File::open(path).ok()?;
    let mut soi = [0; 2];
    file.read_exact(&mut soi).ok()?;
    if soi != [0xFF, 0xD8] {
        return None;
    }

    loop {
        let marker = read_jpeg_marker(&mut file)?;
        match marker {
            // Start of Scan / End of Image: metadata segments are over.
            0xDA | 0xD9 => return None,
            // Restart markers and TEM have no payload length.
            0x01 | 0xD0..=0xD7 => continue,
            _ => {
                let len = read_be_u16(&mut file)? as usize;
                if len < 2 {
                    return None;
                }
                let payload_len = len - 2;

                if marker == 0xE1 {
                    let mut payload = vec![0; payload_len];
                    file.read_exact(&mut payload).ok()?;
                    if !payload.starts_with(b"Exif\0\0") {
                        continue;
                    }
                    let orientation = exif_orientation(&payload);
                    if let Some(data_url) = embedded_thumbnail_data_url(&payload, orientation, size)
                    {
                        return Some(data_url);
                    }
                } else {
                    file.seek(SeekFrom::Current(payload_len as i64)).ok()?;
                }
            }
        }
    }
}

fn read_jpeg_marker(file: &mut fs::File) -> Option<u8> {
    let mut byte = [0; 1];

    loop {
        file.read_exact(&mut byte).ok()?;
        if byte[0] == 0xFF {
            break;
        }
    }

    loop {
        file.read_exact(&mut byte).ok()?;
        match byte[0] {
            0xFF => continue,
            0x00 => return None,
            marker => return Some(marker),
        }
    }
}

fn read_be_u16(file: &mut fs::File) -> Option<u16> {
    let mut bytes = [0; 2];
    file.read_exact(&mut bytes).ok()?;
    Some(u16::from_be_bytes(bytes))
}

fn exif_orientation(exif: &[u8]) -> Orientation {
    let tiff = exif.strip_prefix(b"Exif\0\0").unwrap_or(exif);
    Orientation::from_exif_chunk(tiff).unwrap_or(Orientation::NoTransforms)
}

fn embedded_thumbnail_data_url(
    exif: &[u8],
    orientation: Orientation,
    size: u32,
) -> Option<EncodedThumbnail> {
    let jpeg = extract_exif_jpeg_thumbnail(exif)?;
    if orientation == Orientation::NoTransforms {
        return Some(EncodedThumbnail {
            bytes: jpeg.to_vec(),
            extension: "jpg",
        });
    }

    let mut img = image::load_from_memory(jpeg).ok()?;
    img.apply_orientation(orientation);
    encode_png_thumbnail_data_url(img, size).ok()
}

fn encode_png_thumbnail_data_url(img: DynamicImage, size: u32) -> AppResult<EncodedThumbnail> {
    let thumb = img.thumbnail(size, size).to_rgba8();
    let mut bytes = Vec::new();
    let encoder = image::codecs::png::PngEncoder::new(&mut bytes);
    encoder
        .write_image(
            thumb.as_raw(),
            thumb.width(),
            thumb.height(),
            image::ExtendedColorType::Rgba8,
        )
        .map_err(|err| AppError::Other(format!("thumbnail encode error: {err}")))?;
    Ok(EncodedThumbnail {
        bytes,
        extension: "png",
    })
}

#[cfg(target_os = "windows")]
pub(super) fn platform_thumbnail_data_url(path: &Path, size: u32) -> Option<EncodedThumbnail> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{RPC_E_CHANGED_MODE, SIZE};
    use windows::Win32::Graphics::Gdi::{DeleteObject, HGDIOBJ};
    use windows::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, IBindCtx, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_RESIZETOFIT,
    };

    unsafe {
        let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let should_uninit = hr.is_ok();
        if !hr.is_ok() && hr != RPC_E_CHANGED_MODE {
            return None;
        }

        let wide: Vec<u16> = OsStr::new(path)
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let factory: IShellItemImageFactory =
            match SHCreateItemFromParsingName::<_, _, IShellItemImageFactory>(
                PCWSTR(wide.as_ptr()),
                None::<&IBindCtx>,
            ) {
                Ok(factory) => factory,
                Err(_) => {
                    if should_uninit {
                        CoUninitialize();
                    }
                    return None;
                }
            };

        let hbitmap = match factory.GetImage(
            SIZE {
                cx: size as i32,
                cy: size as i32,
            },
            SIIGBF_RESIZETOFIT,
        ) {
            Ok(hbitmap) => hbitmap,
            Err(_) => {
                if should_uninit {
                    CoUninitialize();
                }
                return None;
            }
        };

        let data_url = hbitmap_to_png_data_url(hbitmap, size);
        let _ = DeleteObject(HGDIOBJ(hbitmap.0));
        if should_uninit {
            CoUninitialize();
        }
        data_url
    }
}

#[cfg(target_os = "windows")]
unsafe fn hbitmap_to_png_data_url(
    hbitmap: windows::Win32::Graphics::Gdi::HBITMAP,
    size: u32,
) -> Option<EncodedThumbnail> {
    use std::mem::size_of;

    use windows::Win32::Graphics::Gdi::{
        GetDC, GetDIBits, GetObjectW, ReleaseDC, BITMAP, BITMAPINFO, BI_RGB, DIB_RGB_COLORS,
        HGDIOBJ,
    };

    let mut bitmap = BITMAP::default();
    let got = GetObjectW(
        HGDIOBJ(hbitmap.0),
        size_of::<BITMAP>() as i32,
        Some((&mut bitmap as *mut BITMAP).cast()),
    );
    if got == 0 || bitmap.bmWidth <= 0 || bitmap.bmHeight == 0 {
        return None;
    }

    let width = bitmap.bmWidth as usize;
    let height = bitmap.bmHeight.unsigned_abs() as usize;
    if width > size as usize || height > size as usize {
        return None;
    }
    let mut info = BITMAPINFO::default();
    info.bmiHeader.biSize = size_of::<windows::Win32::Graphics::Gdi::BITMAPINFOHEADER>() as u32;
    info.bmiHeader.biWidth = width as i32;
    info.bmiHeader.biHeight = -(height as i32);
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info.bmiHeader.biCompression = BI_RGB.0;

    let hdc = GetDC(None);
    if hdc.0.is_null() {
        return None;
    }

    let mut pixels = vec![0u8; width.checked_mul(height)?.checked_mul(4)?];
    let lines = GetDIBits(
        hdc,
        hbitmap,
        0,
        height as u32,
        Some(pixels.as_mut_ptr().cast()),
        &mut info,
        DIB_RGB_COLORS,
    );
    let _ = ReleaseDC(None, hdc);
    if lines == 0 {
        return None;
    }

    let all_alpha_zero = pixels.chunks_exact(4).all(|px| px[3] == 0);
    for px in pixels.chunks_exact_mut(4) {
        px.swap(0, 2);
        if all_alpha_zero {
            px[3] = 255;
        }
    }

    let img = image::RgbaImage::from_raw(width as u32, height as u32, pixels)?;
    encode_png_thumbnail_data_url(DynamicImage::ImageRgba8(img), size).ok()
}

#[cfg(not(target_os = "windows"))]
pub(super) fn platform_thumbnail_data_url(_path: &Path, _size: u32) -> Option<EncodedThumbnail> {
    None
}

#[derive(Clone, Copy)]
enum TiffEndian {
    Big,
    Little,
}

fn extract_exif_jpeg_thumbnail(exif: &[u8]) -> Option<&[u8]> {
    let tiff = exif.strip_prefix(b"Exif\0\0").unwrap_or(exif);
    if tiff.len() < 8 {
        return None;
    }

    let endian = match &tiff[0..2] {
        b"II" => TiffEndian::Little,
        b"MM" => TiffEndian::Big,
        _ => return None,
    };
    if read_tiff_u16(tiff, 2, endian)? != 42 {
        return None;
    }

    let ifd0_offset = read_tiff_u32(tiff, 4, endian)? as usize;
    let ifd1_offset = next_ifd_offset(tiff, ifd0_offset, endian)? as usize;
    if ifd1_offset == 0 {
        return None;
    }

    let entries = read_tiff_u16(tiff, ifd1_offset, endian)? as usize;
    let entries_start = ifd1_offset.checked_add(2)?;
    let entries_bytes = entries.checked_mul(12)?;
    entries_start.checked_add(entries_bytes)?;

    let mut jpeg_offset: Option<usize> = None;
    let mut jpeg_len: Option<usize> = None;

    for index in 0..entries {
        let entry = entries_start.checked_add(index.checked_mul(12)?)?;
        let tag = read_tiff_u16(tiff, entry, endian)?;
        let value = read_tiff_u32(tiff, entry + 8, endian)? as usize;
        match tag {
            0x0201 => jpeg_offset = Some(value),
            0x0202 => jpeg_len = Some(value),
            _ => {}
        }
    }

    let start = jpeg_offset?;
    let len = jpeg_len?;
    let end = start.checked_add(len)?;
    let jpeg = tiff.get(start..end)?;
    if jpeg.starts_with(&[0xFF, 0xD8]) && jpeg.ends_with(&[0xFF, 0xD9]) {
        Some(jpeg)
    } else {
        None
    }
}

fn next_ifd_offset(tiff: &[u8], ifd_offset: usize, endian: TiffEndian) -> Option<u32> {
    let entries = read_tiff_u16(tiff, ifd_offset, endian)? as usize;
    let next_offset_pos = ifd_offset
        .checked_add(2)?
        .checked_add(entries.checked_mul(12)?)?;
    read_tiff_u32(tiff, next_offset_pos, endian)
}

fn read_tiff_u16(buf: &[u8], offset: usize, endian: TiffEndian) -> Option<u16> {
    let bytes = buf.get(offset..offset.checked_add(2)?)?;
    Some(match endian {
        TiffEndian::Big => u16::from_be_bytes([bytes[0], bytes[1]]),
        TiffEndian::Little => u16::from_le_bytes([bytes[0], bytes[1]]),
    })
}

fn read_tiff_u32(buf: &[u8], offset: usize, endian: TiffEndian) -> Option<u32> {
    let bytes = buf.get(offset..offset.checked_add(4)?)?;
    Some(match endian {
        TiffEndian::Big => u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]),
        TiffEndian::Little => u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{SystemTime, UNIX_EPOCH};

    static NEXT_FIXTURE: AtomicU64 = AtomicU64::new(0);

    struct Fixture(PathBuf);

    impl Fixture {
        fn new() -> Self {
            let stamp = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let sequence = NEXT_FIXTURE.fetch_add(1, Ordering::Relaxed);
            let path = std::env::temp_dir().join(format!(
                "luxe-thumbnail-decode-{}-{stamp}-{sequence}",
                std::process::id()
            ));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn png_decode_is_bounded_without_creating_or_mutating_cache_files() {
        let fixture = Fixture::new();
        let source = fixture.0.join("source.png");
        image::RgbImage::from_pixel(80, 40, image::Rgb([90, 120, 150]))
            .save(&source)
            .unwrap();
        let before = fs::read(&source).unwrap();
        let encoded = generate_image_thumbnail(&source, 16, false, false).unwrap();
        let decoded = image::load_from_memory(&encoded.bytes).unwrap();
        assert_eq!(encoded.extension, "png");
        assert_eq!((decoded.width(), decoded.height()), (16, 8));
        assert_eq!(fs::read(&source).unwrap(), before);
        assert_eq!(fs::read_dir(&fixture.0).unwrap().count(), 1);
        assert!(
            generate_image_thumbnail(&fixture.0.join("missing.png"), 16, false, false).is_err()
        );
    }

    #[test]
    fn turbojpeg_decode_keeps_orientation_and_png_output_contract() {
        let fixture = Fixture::new();
        let source = fixture.0.join("source.jpg");
        image::RgbImage::from_pixel(80, 40, image::Rgb([100, 130, 160]))
            .save(&source)
            .unwrap();
        let before = fs::read(&source).unwrap();
        for (orientation, dimensions) in [
            (Orientation::NoTransforms, (16, 8)),
            (Orientation::Rotate90, (8, 16)),
        ] {
            let encoded = generate_turbojpeg_thumbnail(&source, 16, orientation).unwrap();
            let decoded = image::load_from_memory(&encoded.bytes).unwrap();
            assert_eq!(encoded.extension, "png");
            assert_eq!((decoded.width(), decoded.height()), dimensions);
        }
        assert_eq!(fs::read(&source).unwrap(), before);
    }

    fn exif_fixture(big_endian: bool) -> Vec<u8> {
        let u16_bytes = |value: u16| {
            if big_endian {
                value.to_be_bytes()
            } else {
                value.to_le_bytes()
            }
        };
        let u32_bytes = |value: u32| {
            if big_endian {
                value.to_be_bytes()
            } else {
                value.to_le_bytes()
            }
        };
        let mut tiff = vec![0; 48];
        tiff[..2].copy_from_slice(if big_endian { b"MM" } else { b"II" });
        tiff[2..4].copy_from_slice(&u16_bytes(42));
        tiff[4..8].copy_from_slice(&u32_bytes(8));
        tiff[10..14].copy_from_slice(&u32_bytes(14));
        tiff[14..16].copy_from_slice(&u16_bytes(2));
        for (at, tag, value) in [(16, 0x0201, 44), (28, 0x0202, 4)] {
            tiff[at..at + 2].copy_from_slice(&u16_bytes(tag));
            tiff[at + 2..at + 4].copy_from_slice(&u16_bytes(4));
            tiff[at + 4..at + 8].copy_from_slice(&u32_bytes(1));
            tiff[at + 8..at + 12].copy_from_slice(&u32_bytes(value));
        }
        tiff[44..48].copy_from_slice(&[0xff, 0xd8, 0xff, 0xd9]);
        [b"Exif\0\0".as_slice(), &tiff].concat()
    }

    #[test]
    fn embedded_jpeg_extraction_preserves_both_endians_and_rejects_truncation_or_invalid_offsets() {
        for big_endian in [false, true] {
            let exif = exif_fixture(big_endian);
            assert_eq!(
                extract_exif_jpeg_thumbnail(&exif),
                Some([0xff, 0xd8, 0xff, 0xd9].as_slice())
            );
            let encoded =
                embedded_thumbnail_data_url(&exif, Orientation::NoTransforms, 16).unwrap();
            assert_eq!(encoded.extension, "jpg");
            assert_eq!(encoded.bytes, [0xff, 0xd8, 0xff, 0xd9]);
            for end in 0..exif.len() {
                assert!(
                    extract_exif_jpeg_thumbnail(&exif[..end]).is_none(),
                    "truncated at {end}"
                );
            }
            let mut invalid = exif;
            invalid[30..34].copy_from_slice(&[0xff; 4]);
            assert!(extract_exif_jpeg_thumbnail(&invalid).is_none());
            assert!(read_tiff_u16(&invalid, usize::MAX, TiffEndian::Little).is_none());
            assert!(read_tiff_u32(&invalid, usize::MAX, TiffEndian::Big).is_none());
        }
    }
}
