import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Static Rust source/dependency/whole-caller proof, not a Rust interpreter.
// Native file/progress/error behavior must run in exact-SHA Windows CI.
const root = new URL("../../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const fixture = JSON.parse(read("tests/fixtures/metadata-error-original.json"));
const leafPath = "src-tauri/src/image_scan/metadata_source.rs", errorPath = "src-tauri/src/error.rs";
const modPath = "src-tauri/src/image_scan/mod.rs", exifPath = "src-tauri/src/image_scan/exif_document.rs";
const leaf = read(leafPath), error = read(errorPath), host = read(modPath), exif = read(exifPath);
const production = source => source.split("#[cfg(test)]")[0];
const compact = source => source.replace(/\s+/g, "");
const strings = source => source.match(/"(?:\\.|[^"\\])*"/g) ?? [];

test("static leaf payload/path/progress/cache core matches the complete original after error type renaming", () => {
  assert.equal(fixture.base, "45b9f21b1935e5e5249d32b62dfbb5554d225908");
  const marker = "pub(super) struct MetadataSource";
  const current = production(leaf).slice(production(leaf).indexOf(marker));
  const previous = fixture[leafPath].slice(fixture[leafPath].indexOf(marker))
    .replaceAll("AppResult", "MetadataResult").replaceAll("AppError", "MetadataSourceError")
    .replace('.ok_or_else(|| MetadataSourceError::NotFound(format!("image metadata: {}", path.display())))',
      '.ok_or_else(|| { MetadataSourceError::NotFound(format!("image metadata: {}", path.display())) })');
  assert.equal(compact(current), compact(previous), "only failure types and explicit rustfmt closure block changed");
  assert.deepEqual(strings(current), strings(previous), "message and path/progress literal spaces remain identical");
});

test("static host keeps original AppError variants and JSON serialization with a one-to-one leaf adapter", () => {
  const adapterStart = error.indexOf("// Preserve the existing host variants");
  const adapterEnd = error.indexOf("pub type AppResult", adapterStart);
  assert.ok(adapterStart >= 0 && adapterEnd > adapterStart);
  const restored = production(error).slice(0, adapterStart) + production(error).slice(adapterEnd);
  assert.equal(restored.trimEnd(), fixture[errorPath].trimEnd());
  const adapter = error.slice(adapterStart, adapterEnd);
  for (const [variant, binding] of [["Io", "error"], ["Invalid", "message"], ["NotFound", "message"], ["Other", "message"]])
    assert.ok(adapter.includes(`MetadataSourceError::${variant}(${binding}) => Self::${variant}(${binding})`));
  assert.doesNotMatch(adapter, /to_string\(|format!|unwrap|\.clone\(/);
});

test("static domain error direction and real callee signatures do not require host error or new access", () => {
  const pure = production(leaf);
  const imports = [...pure.matchAll(/^use ([^;]+);/gm)].map(match => match[1]);
  assert.deepEqual(imports, ["std::fs", "std::io::Read", "std::path::{Path, PathBuf}"]);
  assert.doesNotMatch(pure, /use crate::error|\b(?:AppResult|tauri|State|Channel|AppHandle|tokio)\b/);
  assert.match(pure, /pub\(crate\) enum MetadataSourceError/);
  assert.match(pure, /impl From<std::io::Error> for MetadataSourceError/);
  assert.ok(host.includes("pub(crate) use self::metadata_source::MetadataSourceError;"));
  assert.ok(host.includes("fn read_jpeg_metadata(path: &Path) -> std::io::Result<Vec<u8>>"));
  const decoder = read("src-tauri/src/image_scan/mtk_exif.rs");
  assert.match(decoder, /fn decode_to_toml_with_progress\([\s\S]*?\) -> Result<DirectExifOutput, String>/);
  assert.ok(pure.includes(".map_err(MetadataSourceError::Other)?"));
});

test("static full callers preserve direct question-mark conversion, source selection, batch tolerance and cache owners", () => {
  const previous = fixture[modPath];
  const moved = previous.slice(previous.indexOf("fn generate_image_thumbnail("), previous.indexOf("pub fn load_image_toml_sections("));
  assert.ok(moved.length > 0);
  const restored = host.replace("pub(crate) use self::metadata_source::MetadataSourceError;\n", "")
    .replace("mod thumbnail_decode;\n", "")
    .replace("use self::thumbnail_decode::{\n    embedded_thumbnail_data_url_from_jpeg_file, generate_image_thumbnail,\n    platform_thumbnail_data_url,\n};\n", "")
    .replace("use once_cell::sync::Lazy;", "use image::{metadata::Orientation, DynamicImage, ImageDecoder, ImageEncoder, Limits};\nuse once_cell::sync::Lazy;");
  assert.equal(restored, previous.replace(moved, ""), "only private thumbnail decoder relocation changes the original host; cache/task/source owners stay byte-identical");
  assert.equal(exif, fixture[exifPath]);
  assert.ok(host.includes("let text = source.read_text_with_progress(&mut on_progress)?;"));
  assert.ok(exif.includes("let text = source.read_text_with_progress(&mut on_progress)?;"));
  assert.ok(host.includes('tracing::warn!(%path, %err, "image TOML batch item failed");'));
  assert.ok(host.includes("out.insert(path, HashMap::new());"));
});
