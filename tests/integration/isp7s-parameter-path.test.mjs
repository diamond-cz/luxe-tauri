import test from "node:test";
import assert from "node:assert/strict";
import { loadPureTsModule } from "../helpers/load-pure-ts.mjs";
import { tsModuleRuntime } from "../helpers/ts-module-runtime.mjs";

const { formatParameterPath } = await loadPureTsModule(new URL("../../src/features/mtk/isp7s/ae/parameterPath.ts", import.meta.url));
const drive = String.raw`\\?\D:\Tuning\调参 😀\GL`;
const unc = String.raw`\\?\UNC\server\share\GL`;

test("display only removes known Windows DOS/UNC verbatim prefixes without shortening long paths", () => {
  for (const [path, expected] of [
    [drive, drive.slice(4)], [unc, String.raw`\\server\share\GL`],
    [String.raw`\\?\unc\server\share`, String.raw`\\server\share`],
    [drive + "\\long-folder".repeat(40), drive.slice(4) + "\\long-folder".repeat(40)],
  ]) assert.equal(formatParameterPath(path), expected);
  for (const path of ["", "D:/GL", String.raw`D:\GL`, String.raw`\\server\share\GL`, "/tmp/GL", "relative.h",
    String.raw`\\.\PhysicalDrive0`, String.raw`\\?\Volume{abc}\GL`, String.raw`\\?\D:relative`, String.raw`\\?\UNC\server`]) {
    assert.equal(formatParameterPath(path), path, "ordinary/unknown namespaces must be unchanged");
  }
});

function nodes(node, match) {
  if (!node || typeof node !== "object") return [];
  return [...(match(node) ? [node] : []), ...[node.props?.children].flat(Infinity).flatMap(child => nodes(child, match))];
}
test("root picker text/title use readable paths while selection passes original paths unchanged", async () => {
  let picked = drive;
  const imports = [], selected = [];
  const load = tsModuleRuntime({
    "./isp7s.css": {},
    react: { useRef: () => ({ current: null }), useState: value => [value, () => {}], useEffect() {} },
    "@fluentui/react-components": { Button: "Button" },
    "@fluentui/react-icons": { FolderOpen24Regular: "Folder" },
    "@tauri-apps/plugin-dialog": { open: async () => picked },
    "@tauri-apps/api/window": {},
    "react-i18next": { useTranslation: () => ({ t: key => key }) },
    "./useRootPickerAlignment": { useRootPickerAlignment: () => ({ rootRef: {}, navigationWidth: null }) },
    "./Isp7sIspSelect": { Isp7sIspSelect: "IspSelect" },
  });
  const { Isp7sSelectBar } = load("src/views/mtk/isp7s/Isp7sSelectBar.tsx");
  for (const directory of [drive, unc, null]) {
    const tree = Isp7sSelectBar({ tabIdx: 0, directory, loading: false, onDirectory: path => imports.push(path),
      onIspChange: id => selected.push(id), onTabChange() {} });
    const button = nodes(tree, node => node.type === "Button" && node.props["aria-label"] === "isp7s.ae_import")[0];
    assert.equal(button.props.title, directory ? formatParameterPath(directory) : "isp7s.ae_import");
    assert.deepEqual(button.props.children.props.children, ["isp7s.ae_import", directory ? ` · ${formatParameterPath(directory)}` : ""]);
    picked = directory ?? drive;
    button.props.onClick(); await Promise.resolve(); await Promise.resolve();
    assert.equal(imports.at(-1), picked);
  }
  assert.deepEqual(selected, []);
});
