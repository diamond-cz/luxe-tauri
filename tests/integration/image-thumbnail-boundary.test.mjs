import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Static relocation/ownership proof only. Actual decoders, COM and TEMP tests run in Rust CI.
const root = new URL("../../", import.meta.url);
const read = file => readFileSync(new URL(file, root), "utf8").replaceAll("\r\n", "\n");
const original = JSON.parse(read("tests/fixtures/metadata-error-original.json"))["src-tauri/src/image_scan/mod.rs"];
const baseline = original.slice(original.indexOf("fn generate_image_thumbnail("), original.indexOf("pub fn load_image_toml_sections("));
const source = read("src-tauri/src/image_scan/thumbnail_decode.rs");
const production = source.split("#[cfg(test)]")[0];
const moved = production.slice(production.indexOf("pub(super) fn generate_image_thumbnail("))
  .replaceAll("pub(super) fn", "fn");
const strings = text => text.match(/"(?:\\.|[^"\\])*"/g) ?? [];
// rustfmt can add/remove trailing separators; every string is additionally compared verbatim.
const tokens = text => text.replace(/\s+/g, "").replace(/,([}\])])/g, "$1");

const useStatements = /^\s*use\s+[^;]+;/gm;
const imports = text => [...text.matchAll(useStatements)].map(([statement]) => tokens(statement)
  .replace(/\{([^{}]+)\}/g, (_, names) => `{${names.split(",").filter(Boolean).sort().join(",")}}`)).sort();

test("private thumbnail decoder retains the entire original decode/EXIF/COM pipeline modulo visibility and rustfmt", () => {
  assert.ok(baseline.length > 10000);
  assert.equal(tokens(moved.replace(useStatements, "")), tokens(baseline.replace(useStatements, "")));
  assert.deepEqual(imports(moved), imports(baseline), "rustfmt may sort use members, but cannot add/remove dependencies");
  assert.deepEqual(strings(moved), strings(baseline), "preserve every error, format and platform literal including spaces");
});

test("thumbnail decoder has no cache, task or file-publication owner and only exposes the three existing parent ports", () => {
  assert.deepEqual([...production.matchAll(/^pub\(super\) fn (\w+)/gm)].map(match => match[1]), [
    "generate_image_thumbnail", "embedded_thumbnail_data_url_from_jpeg_file", "platform_thumbnail_data_url", "platform_thumbnail_data_url",
  ]);
  assert.match(production, /use super::\{EncodedThumbnail, MAX_DECODE_ALLOC\};/);
  assert.doesNotMatch(production, /\b(?:DashMap|AtomicU64|CACHE_GENERATION|CACHE_WRITE_LOCK|ThreadPool|AppHandle|Channel|tokio)\b|fs::(?:write|remove_file|remove_dir_all|create_dir)|thread::spawn/);
  const host = read("src-tauri/src/image_scan/mod.rs");
  assert.ok(host.includes("mod thumbnail_decode;"));
  for (const port of ["generate_image_thumbnail(path, size, false, allow_platform_thumbnail)",
    "embedded_thumbnail_data_url_from_jpeg_file(path, size)", "platform_thumbnail_data_url(path, size)"]) assert.ok(host.includes(port), port);
  assert.doesNotMatch(host, /pub use .*thumbnail_decode/);
  for (const owner of ["TOML_CACHE", "TOML_FIELD_CACHE", "THUMBNAIL_CACHE", "PREVIEW_CACHE", "HOVER_PREVIEW_CACHE", "CACHE_GENERATION", "THUMBNAIL_POOL"]) {
    assert.match(host, new RegExp(`static ${owner}:`), owner);
  }
});
