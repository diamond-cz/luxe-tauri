import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const feature = "src/features/mtk/isp7s/";
const entries = () => ["A", "B", "C"].map(name => ({ name, jpg_path: name + ".jpg", toml_path: name + ".toml" }));
function runtime(imports = {}) {
  let index = 0, changed = false, disposed = false, lateWrites = 0;
  const slots = [], effects = [];
  const react = {
    useState(initial) { const at = index++; if (!(at in slots)) slots[at] = typeof initial === "function" ? initial() : initial;
      return [slots[at], value => { if (disposed) lateWrites++; const next = typeof value === "function" ? value(slots[at]) : value;
        if (!Object.is(next, slots[at])) { slots[at] = next; changed = true; } }]; },
    useRef(initial) { const at = index++; return slots[at] ??= { current: initial }; },
    useMemo(fn, deps) { const at = index++, old = slots[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) slots[at] = { deps, value: fn() }; return slots[at].value; },
    useCallback(fn, deps) { return react.useMemo(() => fn, deps); },
    useEffect(fn, deps) { const at = index++, old = effects[at]; if (!old || deps.some((v, i) => !Object.is(v, old.deps[i]))) {
      old?.cleanup?.(); effects[at] = { deps, pending: fn }; } },
  };
  react.useLayoutEffect = react.useEffect;
  return { load: tsModuleRuntime({ react, ...imports }), render(fn, props) {
    for (let turn = 0; turn < 16; turn++) {
      index = 0; changed = false; const result = fn(props);
      effects.forEach(effect => { if (effect?.pending) { const setup = effect.pending; delete effect.pending; effect.cleanup = setup(); } });
      if (!changed) return result;
    }
    throw Error("fixture render loop");
  }, dispose() { effects.forEach(effect => { effect?.cleanup?.(); if (effect) delete effect.cleanup; }); disposed = true; }, get lateWrites() { return lateWrites; } };
}
function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}

test("the existing 4096-entry table LRU supplies bounded AEDB projections with dataset/revision isolation", () => {
  const cache = tsModuleRuntime()(feature + "imageTable/fieldCache.ts"), rows = entries(), id = cache.IMAGE_PARAM_ID_KEY;
  cache.rememberGlobalImageTableFields(rows, 1, { "A.toml": { AE_TAG_AEDB_ID: "00401", other: "99" }, "B.toml": {} }, "other\u001f" + id);
  assert.deepEqual(cache.readGlobalImageTableFields(rows, 1, "A.toml", id), { AE_TAG_AEDB_ID: "00401" });
  assert.deepEqual(cache.readGlobalImageTableFields(rows, 1, "B.toml", id), {}, "known missing ID is distinct from an uncached row");
  assert.equal(cache.readGlobalImageTableFields([...rows], 1, "A.toml", id), undefined);
  assert.equal(cache.readGlobalImageTableFields(rows, 2, "A.toml", id), undefined);
  assert.deepEqual(cache.imageParamIdData({ AE_TAG_AEDB_ID: "9".repeat(1000) }), { AE_TAG_AEDB_ID: "invalid" });
  for (let index = 0; index < 4100; index++) cache.rememberGlobalImageTableFields(rows, 2, { ["p" + index]: { AE_TAG_AEDB_ID: String(index) } }, id);
  assert.equal(cache.readGlobalImageTableFields(rows, 2, "p0", id), undefined);
  assert.deepEqual(cache.readGlobalImageTableFields(rows, 2, "p4099", id), { AE_TAG_AEDB_ID: "4099" });
  assert.deepEqual(cache.readGlobalImageTableFields(rows, 2, "p4", id), { AE_TAG_AEDB_ID: "4" });
  cache.rememberGlobalImageTableFields(rows, 2, { p4100: { AE_TAG_AEDB_ID: "4100" } }, id);
  assert.ok(cache.readGlobalImageTableFields(rows, 2, "p4", id));
  assert.equal(cache.readGlobalImageTableFields(rows, 2, "p5", id), undefined, "LRU refresh and total budget remain effective");
});

test("cold AEDB loader bounds rapid selection to active plus latest and only requests one key", async () => {
  const gates = [], context = { entries: entries(), revision: 1 };
  const api = tsModuleRuntime()(feature + "ae/imageParamIdLoader.ts");
  const loader = api.createImageParamIdLoader((paths, keys, dataContext) => new Promise((resolve, reject) => gates.push({ paths, keys, dataContext, resolve, reject })));
  const first = loader.load("A.toml", context), promises = [];
  for (let i = 0; i < 100; i++) promises.push(loader.load("p" + i, context));
  assert.equal(gates.length, 1); assert.deepEqual(gates[0].keys, ["AE_TAG_AEDB_ID"]);
  gates[0].resolve({ "A.toml": { AE_TAG_AEDB_ID: "401" } }); await tick();
  assert.equal(await first, null); assert.equal(gates.length, 2); assert.deepEqual(gates[1].paths, ["p99"]);
  gates[1].resolve({ p99: { AE_TAG_AEDB_ID: "7" } });
  const results = await Promise.all(promises);
  assert.ok(results.slice(0, -1).every(result => result === null)); assert.deepEqual(results.at(-1), { AE_TAG_AEDB_ID: "7" });
  const canceled = loader.load("C.toml", { ...context, revision: 2 }); loader.cancel(); gates[2].reject(Error("obsolete"));
  assert.equal(await canceled, null);
  const failure = loader.load("C.toml", context); gates[3].reject(Error("current failure")); await assert.rejects(failure, /current failure/);
  const retry = loader.load("C.toml", context); gates[4].resolve({}); assert.deepEqual(await retry, {});
});

test("warm visible-row IDs match before full EXIF and cold one-key results cannot override a newer image or manual choice", async () => {
  const gates = [], requests = [], rows = entries();
  const r = runtime({ "@/ipc/imageScan": { loadImageTomlFieldsBatchShared: (paths, keys, context) => new Promise(resolve => gates.push({ paths, keys, context, resolve })) } });
  const cache = r.load(feature + "imageTable/fieldCache.ts"), hook = r.load("src/views/mtk/isp7s/useSelectedImageParamId.ts").useSelectedImageParamId;
  const match = r.load("src/views/mtk/isp7s/useImageAeParamMatch.ts").useImageAeParamMatch;
  const headers = [7, 401].map(param_id => ({ name: "p" + param_id, path: "p" + param_id, param_id }));
  let chosen = 7, live = "A.jpg";
  const props = { entry: rows[0], entries: rows, revision: 1, data: { AE_TAG_AEDB_ID: "stale previous-image data" }, pending: true };
  const isCurrent = () => live === props.entry.jpg_path;
  const onSelect = async (id, current) => { requests.push(id); if (!current()) return false; chosen = id; return true; };
  const view = input => {
    const metadata = hook(input);
    return { metadata, match: match({ headers, imagePath: input.entry.jpg_path, data: metadata.data, pending: metadata.pending,
      revision: input.revision, selectedId: chosen, onSelect, isImageCurrent: isCurrent }) };
  };
  try {
    cache.rememberGlobalImageTableFields(rows, 1, { "A.toml": { AE_TAG_AEDB_ID: "401" } }, "AE_TAG_AEDB_ID\u001fBV");
    let result = r.render(view, props); await tick(); result = r.render(view, props);
    assert.deepEqual(requests, [401]); assert.equal(gates.length, 0); assert.equal(result.match.status.kind, "matched");
    result.match.selectManual(7); await tick(); result = r.render(view, props);
    assert.equal(result.match.status.kind, "manual");
    props.pending = false; props.data = { AE_TAG_AEDB_ID: "401", thousands_of_other_fields: "now available" };
    result = r.render(view, props); await tick(); result = r.render(view, props);
    assert.deepEqual(requests, [401, 7], "late full EXIF with the same ID cannot undo a manual override");
    assert.equal(result.match.status.kind, "manual");
    props.data = {}; result = r.render(view, props); await tick(); result = r.render(view, props);
    assert.equal(result.metadata.data.AE_TAG_AEDB_ID, "401", "a failed full-EXIF read cannot erase the confirmed narrow ID");
    assert.equal(result.match.status.kind, "manual");

    props.entry = rows[1]; props.pending = true; live = "B.jpg";
    result = r.render(view, props); assert.equal(result.metadata.pending, true); assert.equal(gates.length, 1);
    assert.deepEqual(gates[0].paths, ["B.toml"]); assert.deepEqual(gates[0].keys, ["AE_TAG_AEDB_ID"]);
    props.entry = rows[2]; live = "C.jpg"; r.render(view, props);
    gates[0].resolve({ "B.toml": { AE_TAG_AEDB_ID: "401" } }); await tick();
    result = r.render(view, props); assert.equal(result.metadata.pending, true); assert.equal(gates.length, 2);
    assert.deepEqual(requests, [401, 7]);
    gates[1].resolve({ "C.toml": { AE_TAG_AEDB_ID: "401" } }); await tick(); result = r.render(view, props); await tick(); result = r.render(view, props);
    assert.equal(props.pending, true, "the full EXIF is still loading in this fixture");
    assert.equal(result.metadata.pending, false); assert.equal(result.match.status.kind, "matched");
    assert.deepEqual(requests, [401, 7, 401]);
    props.revision = 2; result = r.render(view, props); assert.equal(result.metadata.pending, true); assert.equal(gates.length, 3);
    r.dispose(); gates[2].resolve({ "C.toml": { AE_TAG_AEDB_ID: "7" } }); await tick(); assert.equal(r.lateWrites, 0);
  } finally { r.dispose(); }
});

test("cold lookup failure does not poison a later full metadata result or the next revision", async () => {
  const rows = entries(), r = runtime({ "@/ipc/imageScan": { loadImageTomlFieldsBatchShared: async () => { throw Error("key read failed"); } } });
  const hook = r.load("src/views/mtk/isp7s/useSelectedImageParamId.ts").useSelectedImageParamId;
  const cache = r.load(feature + "imageTable/fieldCache.ts");
  const props = { entries: rows, entry: rows[0], revision: 1, data: {}, pending: true };
  try {
    r.render(hook, props); await tick(); let result = r.render(hook, props);
    assert.equal(result.pending, false); assert.deepEqual(result.data, {});
    props.pending = false; props.data = { AE_TAG_AEDB_ID: "0" };
    result = r.render(hook, props); assert.equal(result.data.AE_TAG_AEDB_ID, "0");
    assert.equal(cache.readGlobalImageTableFields(rows, 1, "A.toml", "AE_TAG_AEDB_ID").AE_TAG_AEDB_ID, "0");
    props.pending = true; props.revision = 2;
    result = r.render(hook, props); assert.equal(result.pending, true);
  } finally { r.dispose(); }
});

test("filename cells render a top-right AEDB badge only for valid exact EXIF IDs, including zero", () => {
  const load = tsModuleRuntime({ "react-i18next": { useTranslation: () => ({ t: (key, params) => key + ":" + params.id }) }, "@fluentui/react-components": { Badge: "Badge" } });
  const view = load("src/views/mtk/isp7s/TablePane/ImageParamName.tsx").ImageParamName;
  for (const [raw, expected] of [["401", 401], ["0", 0], ["00401", 401], ["4294967295", 4294967295]]) {
    const tree = view({ name: "public.jpg", data: { AE_TAG_AEDB_ID: raw } }), badge = nodes(tree, node => node.type === "Badge")[0];
    assert.equal(badge.props.children, expected); assert.equal(badge.props.className, "isp7s-image-param-id");
    assert.equal(badge.props["aria-label"], "isp7s.param_match.image_id:" + expected);
  }
  for (const raw of [undefined, "", "-1", "bad", "401.5", "4294967296"]) assert.equal(nodes(view({ name: "public.jpg", data: { AE_TAG_AEDB_ID: raw } }), node => node.type === "Badge").length, 0);
  assert.equal(nodes(view({ name: "public.jpg", data: { OTHER_ID: "401" } }), node => node.type === "Badge").length, 0);
  const table = readFileSync(new URL("../../src/views/mtk/isp7s/TablePane/TablePane.tsx", import.meta.url), "utf8");
  assert.match(table, /columnEditSourceKeys, IMAGE_PARAM_ID_KEY, faceBvKey/);
  assert.match(table, /<ImageParamName name=\{e.name\} data=\{readGlobalImageTableFields\(entries, imageDataRevision/);
  const css = readFileSync(new URL("../../src/views/mtk/isp7s/isp7s.css", import.meta.url), "utf8");
  assert.match(css, /\.isp7s-image-param-id \{ position: absolute; top: 0; right: 0;/);
});
