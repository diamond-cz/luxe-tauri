/** Fast subsets only. Full discovery remains the authority for npm test. */
export const TEST_SUITES = {
  release: {
    description: "版本、发布清单与更新元数据的快速回归（不是安装验收）",
    files: [
      "scripts/prepare-release.test.mjs",
      "scripts/sync-version.test.mjs",
      "tests/integration/update-check.test.mjs",
    ],
  },
  sync: {
    description: "图片联动、工作区、EXIF、图表与设置的历史快速子集",
    files: [
      "scripts/image-sync.test.mjs",
      "scripts/workspace-persistence.test.mjs",
      "scripts/image-exif.test.mjs",
      "scripts/mtk-headers.test.mjs",
      "scripts/face-link-target.test.mjs",
      "scripts/tone-lce-target.test.mjs",
      "scripts/image-table-sort.test.mjs",
      "scripts/font-settings.test.mjs",
    ],
  },
  plugin: {
    description: "插件校验、打包及更新脚本回归（不是原生插件验收）",
    files: ["scripts/plugin-package.test.mjs"],
  },
};
