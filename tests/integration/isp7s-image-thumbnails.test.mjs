import assert from "node:assert/strict";
import test from "node:test";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const tick = () => new Promise(resolve => setImmediate(resolve));
const first = { name: "first", jpg_path: "D:/isp7s/first.jpg", toml_path: "D:/isp7s/first.toml" };
const second = { name: "second", jpg_path: "D:/isp7s/second.jpg", toml_path: "D:/isp7s/second.toml" };
const firstAsset = "http://asset.localhost/D%3A%2Ftmp%2Ffirst.jpg";

function thumbnails() {
  let active;
  const requests = [];
  const load = tsModuleRuntime({ react: {
    useState(initial) {
      const { slots } = active, index = active.cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [slots[index], next => { slots[index] = next; }];
    },
    useEffect(setup, deps) {
      if (deps.every((value, index) => Object.is(value, active.deps?.[index]))) return;
      active.deps = deps;
      active.effect = setup;
    },
  }, "@/ipc/imageScan": {
    loadImageThumbnailBatch(paths, size) {
      return new Promise(resolve => requests.push({ paths, size, resolve }));
    },
  } });
  const { ImageTableThumbnail } = load("src/views/mtk/isp7s/TablePane/ImageTableThumbnail.tsx");
  return { requests, mount() {
    const owner = { slots: [] };
    return {
      render(entry = first) {
        active = owner; owner.cursor = 0;
        const node = ImageTableThumbnail({ entry, columnWidth: 54 }).props.children;
        if (owner.effect) {
          owner.cleanup?.(); owner.cleanup = owner.effect(); owner.effect = undefined;
        }
        return node.type === "img" ? node.props : null;
      },
      unmount() { owner.cleanup?.(); },
    };
  } };
}

test("ISP7S reloads a deleted cached thumbnail once when returning to the same image entry", async () => {
  const { requests, mount } = thumbnails();
  const before = mount();
  assert.equal(before.render(), null);
  assert.deepEqual(requests[0].paths, [first.jpg_path]);
  assert.equal(requests[0].size, 52);
  requests[0].resolve({ [first.jpg_path]: firstAsset });
  await tick();
  assert.equal(before.render().src, firstAsset);
  before.unmount();

  const after = mount();
  const stale = after.render();
  assert.equal(stale.src, firstAsset);
  assert.equal(requests.length, 1);
  stale.onError();
  assert.equal(after.render(), null, "broken image gives way to the fallback while reloading");
  assert.equal(requests.length, 2);
  requests[1].resolve({ [first.jpg_path]: firstAsset });
  await tick();
  const regenerated = after.render();
  assert.notEqual(regenerated.src, stale.src, "the browser must make a new request even for a regenerated file at the same path");
  assert.equal(new URL(regenerated.src).pathname, new URL(stale.src).pathname);
  regenerated.onError();
  assert.equal(after.render(), null);
  assert.equal(requests.length, 2, "an unreadable replacement cannot create a retry loop");
  after.unmount();

  const nextVisit = mount();
  assert.equal(nextVisit.render(), null);
  assert.equal(requests.length, 3, "an unreadable URL is not remembered for the next visit");
  nextVisit.unmount();
});

test("a replaced image row ignores an old thumbnail request", async () => {
  const { requests, mount } = thumbnails();
  const row = mount();
  row.render(first);
  row.render(second);
  requests[1].resolve({ [second.jpg_path]: "data:image/jpeg;base64,fixture" });
  await tick();
  requests[0].resolve({ [first.jpg_path]: firstAsset });
  await tick();
  assert.equal(row.render(second).alt, second.name);
  row.unmount();
  const restored = mount();
  assert.equal(restored.render(first), null, "the obsolete reply did not populate the cache");
  assert.equal(requests.length, 3);
  restored.unmount();
});
