# 测试与仓库维护

## 日常入口

| 任务 | 入口 | 边界 |
| --- | --- | --- |
| 环境一致性 | `npm run toolchain:check` | Node 24.15.0 / npm 11.12.1；启动器排查见 [工具链](TOOLCHAIN.md) |
| 全部 Node 回归 | `npm test` | 自动发现 scripts/src/tests 的 `.test.mjs`，不是桌面/Rust 验收 |
| 全部 Node 文件清单 | `npm run test:list` | 不执行测试；不是通过结果 |
| 快速子集说明 | `npm run test:suites` | 输出子集名称、文件数、用途；同时核对目标仍在完整发现范围 |
| 子集精确清单 | `npm run test:list -- --suite release` | 也可选 sync/plugin；未知名字、缺失目标返回失败 |
| 快速回归 | `npm run release:test` / `sync:test` / `plugin:test` | 原命令保留，统一进入 `scripts/test-suites.mjs` 清单，不替代全量 |
| 文档导航更新 | `npm run docs:index` | 只重建经验导航，不重写账本 |
| 文档导航校验 | `npm run docs:check` | 过期返回非零；完整 npm test 也检查 |

开发、测试与 CI 分工以 [CONTRIBUTING](../../CONTRIBUTING.md) 为准。不要为了目录整理本地运行 Cargo/Tauri 或前端打包。

## 测试归属

```text
scripts/                         开发/发布/维护脚本及其自身测试
src/<所属模块>/*.test.mjs         模块纯逻辑或局部行为测试
tests/integration/*.test.mjs      跨模块、平台适配和边界回归
tests/helpers/                   测试加载/调度工具及这些工具的单测
tests/fixtures/                  定值输入、历史基线，不是新的业务实现
src-tauri/tests/                 Rust 行为测试，仅 CI 执行
```

当前仍有业务历史测试在 `scripts/`。按以下顺序渐进处理，不做全量机械迁移：

| 历史入口 | 当前处理 |
| --- | --- |
| `scripts/update-check.test.mjs` | 已迁至 `tests/integration/update-check.test.mjs`；release 子集同步更新 |
| `scripts/image-table-mapping.test.mjs` | 已迁至 `src/views/mtk/isp6s/TablePane/imageTableMapping.test.mjs`；统一发现自动纳入 |
| `scripts/face-link-target.test.mjs` | 大量真实 UI 声明依赖，暂保留；先建立可导入的完整模块边界再拆测试 |
| `scripts/image-exif.test.mjs`、`image-sync.test.mjs`、`workspace-persistence.test.mjs` | 仍横跨 service/store/IPC；按完整场景分批迁移，不能复制状态机 |
| `scripts/font-settings.test.mjs`、`tone-lce-target.test.mjs`、`image-table-sort.test.mjs`、`mtk-headers.test.mjs` | 历史业务子集暂保留，未来迁移须同步 catalog/CI 路径过滤器 |
| `scripts/native-test/` | 已取消出包的固定源观察工具历史；按其 [README](../../scripts/native-test/README.md) 保留，不因 P3 重启执行入口 |

P3 两份测试仅改变加载源码的相对 URL，原断言/调度保持；`p3-test-relocations.json` 保存固定 7f18155 的原文本摘要用于迁移审查，不得为消除失败例行刷新。旧路径不留 `.test.mjs` 转发壳，否则递归发现会重复注册测试。保留的是 npm 命令兼容，不承诺废弃的直接文件路径永久可用。

`TEST_SUITES` 只维护快速子集；全量继续自动发现。插件 workflow 的 push/PR 路径过滤器已补入 runner/catalog 及 runner 测试，避免清单从 package.json 迁出后漏触发原验证链；构建/发布步骤和权限未改。新增 `.test.mjs` 不必编辑子集；加入快速子集时先确认测试 owner 与运行成本。子集目标必须存在于完整发现结果，禁止拼写错误静默跳过。PowerShell `.test.ps1` 有平台/原生产物条件，仍由原 Node 包装和 plugin CI 管理；不能因出现在文件夹里就直接全执行。

## 生成文件跟踪策略

### 保留的插件历史例外

`plugins/luxe-image-sync/native/gen/schemas/` 当前四份文件继续跟踪：

- `acl-manifests.json`
- `capabilities.json`
- `desktop-schema.json`
- `windows-schema.json`

这是渐进整理中的**兼容快照例外**，不是另一个权限或版本权威。不手改这些文件来增加权限；真正的入口是 `native/capabilities/default.json`、`native/tauri.conf.json`、Rust/依赖声明与 `native/Cargo.lock`。`default.json` 的 `$schema` 仍引用 desktop schema，供编辑器辅助。

本轮已核对：插件 `build.rs` 调用 `tauri_build::build()`；锁定的 tauri-build 2.7.3 本地依赖源码在 ACL build 流程生成 schema/保存 ACL 和 capability，再解析/验证 `capabilities/**/*` 并写 OUT_DIR。该静态证据不等于新 SHA 实际生成行为已在 CI 验收。`scripts/plugin-package.mjs` 排除整个 native 目录，schema 不是 `.hvp` payload。

`.gitignore` 显式放行这四份旧快照，忽略插件其余 gen 输出；主应用 `src-tauri/gen/` 继续全部忽略。测试在独立 TEMP Git 仓库验证规则，不在真实工作区删除生成文件，也不扩大 clean 白名单。

将来移除四份快照前，另做一批变更：从干净检出验证 CI 自动生成、编辑器引用处置、插件打包/权限行为，再删除旧跟踪记录。未完成这些验证前，不为消除 diff 直接 `git rm`。构建后若快照变化，应核对锁文件/权限来源并单独审查，不自动接受或自动还原。忽略规则不能阻止强制添加文件，也不等于密钥扫描。

### 其他路径

| 路径 | 策略 |
| --- | --- |
| node_modules、dist、Rust target、插件 bin | 本地依赖/产物，忽略且不提交 |
| 本地 state.toml、updater 私钥/密码 | 不提交；本轮不读取或迁移凭据 |
| Cargo.lock、package-lock.json | 应用构建可复现输入，继续提交 |
| MTK headers、TOML、翻译资源 | 业务/构建输入，不当成可删缓存 |
| `tests/fixtures/*` | 审查基线与输入，不当成构建输出；修改须说明来源 |
| `docs/engineering/LESSONS_INDEX.md` | 唯一新增的生成文档：提交供浏览，必须能由脚本确定性重建 |

## 长文档维护

- [架构说明](ARCHITECTURE.md) 维护当前目录与依赖边界，并提供小节导航；历史实施细节保留，但不能把候选状态当作当前验收。
- [经验账本](IMPLEMENTATION_LESSONS.md) 继续追加真实记录，本轮不搬动历史正文或改写旧链接。
- [经验导航](LESSONS_INDEX.md) 从账本所有日期三级标题生成，按月分组、同月保持原顺序，支持直接跳转和全文查找。
- 新增账本记录后执行 `npm run docs:index`，再执行 `npm run docs:check`；脚本跳过代码围栏中的模板，处理重复标题后缀。片段规则针对当前账本的纯文本/行内代码标题，不是通用 Markdown 渲染器；更复杂的 HTML/富文本标题需先扩展并验证规则。
- 新增专题文档必须加入 [文档索引](../README.md)；已有导航索引不替代该入口，也不复制业务规范。
