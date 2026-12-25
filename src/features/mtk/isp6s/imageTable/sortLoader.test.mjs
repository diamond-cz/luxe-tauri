import assert from "node:assert/strict";
import test from "node:test";
import { tsModuleRuntime } from "../../../../../tests/helpers/ts-module-runtime.mjs";

const load = tsModuleRuntime();
const { createImageTableSortLoader, IMAGE_SORT_BATCH_SIZE } = load("src/features/mtk/isp6s/imageTable/sortLoader.ts");
const { sortImageRows } = load("src/features/mtk/isp6s/imageTable/sortRules.ts");
const { customImageColumnText, imageColumnSourceKeys } = load("src/features/mtk/isp6s/imageTable/columnExpressions.ts");
const entries = count => Array.from({ length: count }, (_, i) => ({ name: `${i}.jpg`, jpg_path: `TEMP/public/${i}.jpg`, toml_path: `TEMP/public/${i}.toml` }));
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
function controlled() {
  const calls = []; let active = 0, peak = 0;
  const loader = createImageTableSortLoader((paths, keys, context) => {
    peak = Math.max(peak, ++active);
    return new Promise((resolve, reject) => calls.push({ paths, keys, context,
      resolve(row = { A: "8", B: "2" }) { active--; resolve(Object.fromEntries(paths.map(path => [path, row]))); },
      reject(error) { active--; reject(error); },
    }));
  });
  return { loader, calls, get active() { return active; }, get peak() { return peak; } };
}

test("0/1/1024/1025/2049 source rows use bounded batches, one scalar per row and caller-owned snapshots", async () => {
  assert.equal(IMAGE_SORT_BATCH_SIZE, 1024);
  for (const count of [0, 1, 1024, 1025, 2049]) {
    const context = { entries: entries(count), revision: 3 }, calls = [];
    let active = 0, peak = 0, valuesRead = 0;
    const loader = createImageTableSortLoader(async (paths, keys, identity) => {
      peak = Math.max(peak, ++active); calls.push(paths); assert.equal(identity, context); assert.deepEqual(keys, ["A"]);
      await tick(); active--;
      return Object.fromEntries(paths.map(path => [path, { A: "8" }]));
    });
    const snapshot = await loader.load(context, "A", ["A"], row => { valuesRead++; return row.A; });
    assert.equal(snapshot.entries, context.entries); assert.equal(snapshot.revision, 3); assert.equal(snapshot.key, "A");
    assert.equal(snapshot.values.byteLength, 8 * count); assert.equal(valuesRead, count);
    assert.ok(snapshot.values.every(value => value === 8));
    assert.deepEqual(calls.map(paths => paths.length), count === 0 ? [] : Array.from({ length: Math.ceil(count / 1024) }, (_, i) => Math.min(1024, count - i * 1024)));
    assert.equal(new Set(calls.flat()).size, count); assert.equal(peak, count ? 1 : 0);
    const before = calls.length;
    const rows = context.entries.map((e, i) => ({ e, i }));
    sortImageRows(rows.slice(), snapshot.values, "asc"); sortImageRows(rows.slice(), snapshot.values, "desc");
    assert.equal(calls.length, before, "direction changes reuse scalars, no IPC");
  }
});

test("only one active IPC and latest pending survive 100 column changes; old error cannot reject latest", async () => {
  const h = controlled(), context = { entries: entries(2049), revision: 1 };
  let oldReads = 0;
  const first = h.loader.load(context, "A", ["A"], row => { oldReads++; return row.A; });
  const pending = Array.from({ length: 100 }, (_, i) => h.loader.load(context, `B${i}`, ["B"], row => row.B));
  assert.equal(h.calls.length, 1); assert.equal(h.peak, 1);
  assert.ok((await Promise.all(pending.slice(0, -1))).every(value => value === null));
  h.calls[0].reject(Error("obsolete read")); await tick();
  assert.equal(await first, null); assert.equal(oldReads, 0);
  assert.equal(h.calls.length, 2); assert.deepEqual(h.calls[1].keys, ["B"]);
  h.calls[1].resolve(); await tick(); h.calls[2].resolve(); await tick(); h.calls[3].resolve();
  const snapshot = await pending.at(-1);
  assert.equal(snapshot.key, "B99"); assert.ok(snapshot.values.every(value => value === 2));
  assert.equal(h.peak, 1); assert.equal(h.active, 0);
});

test("dataset array replacement and same-path new revision invalidate a first-block result before parsing", async () => {
  for (const kind of ["dataset", "revision"]) {
    const h = controlled(), original = { entries: entries(1025), revision: 1 };
    let oldReads = 0;
    const old = h.loader.load(original, "A", ["A"], row => { oldReads++; return row.A; });
    const next = { entries: kind === "dataset" ? original.entries.map(entry => ({ ...entry })) : original.entries, revision: kind === "revision" ? 2 : 1 };
    const fresh = h.loader.load(next, "A", ["A"], row => row.A);
    h.calls[0].resolve({ A: "999" }); await tick();
    assert.equal(await old, null); assert.equal(oldReads, 0); assert.equal(h.calls[1].context, next);
    assert.deepEqual(h.calls[0].paths, h.calls[1].paths, "same paths are not a freshness credential");
    h.calls[1].resolve({ A: "7" }); await tick(); h.calls[2].resolve({ A: "6" });
    const result = await fresh;
    assert.equal(result.entries, next.entries); assert.equal(result.revision, next.revision);
    assert.equal(result.values[0], 7); assert.equal(result.values[1024], 6); assert.equal(h.peak, 1);
  }
});

test("formula source changes use the unchanged pure expression evaluator with ordered dependency keys", async () => {
  const h = controlled(), context = { entries: entries(1025), revision: 1 };
  const source = key => h.loader.load(context, key, imageColumnSourceKeys(key), row => customImageColumnText(key, field => row[field] ?? "-"));
  const old = source("=A+B"), current = source("=A-B");
  h.calls[0].resolve(); await tick(); assert.equal(await old, null);
  assert.deepEqual(h.calls[1].keys, ["A", "B"]);
  h.calls[1].resolve(); await tick(); h.calls[2].resolve();
  const snapshot = await current;
  assert.equal(snapshot.key, "=A-B"); assert.ok(snapshot.values.every(value => value === 6));
});

test("cancel/unmount does not pretend to abort active invoke; pending settles and remaining blocks stop", async () => {
  const h = controlled(), context = { entries: entries(3000), revision: 1 };
  const first = h.loader.load(context, "A", ["A"], row => row.A);
  const pending = h.loader.load(context, "B", ["B"], row => row.B);
  h.loader.cancel(); assert.equal(await pending, null); assert.equal(h.active, 1, "started IPC still owns its active work");
  h.calls[0].resolve(); assert.equal(await first, null); assert.equal(h.calls.length, 1); assert.equal(h.active, 0);
});

test("current transport and reader failures reject, then next load recovers without a result cache", async () => {
  const h = controlled(), context = { entries: entries(1), revision: 1 };
  const fail = h.loader.load(context, "A", ["A"], row => row.A);
  const rejected = assert.rejects(fail, /read failed/); h.calls[0].reject(Error("read failed")); await rejected;
  const parseFail = h.loader.load(context, "A", ["A"], () => { throw Error("reader failed"); });
  const parseRejected = assert.rejects(parseFail, /reader failed/); h.calls[1].resolve(); await parseRejected;
  const next = h.loader.load(context, "A", ["A"], row => row.A); h.calls[2].resolve({ A: "-" });
  const snapshot = await next; assert.ok(Number.isNaN(snapshot.values[0]));
  const again = h.loader.load(context, "A", ["A"], row => row.A); h.calls[3].resolve({ A: "5" });
  const fresh = await again;
  assert.equal(fresh.values[0], 5); assert.notEqual(fresh.values, snapshot.values); assert.equal(h.calls.length, 4);
});
