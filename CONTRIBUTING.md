# 参与开发

本文件是所有开发者共享的开发与验证入口，不依赖本地智能体配置。代码导航与依赖边界见 [架构说明](docs/engineering/ARCHITECTURE.md)，专题文档见 [文档索引](docs/README.md)。

## 环境与依赖

- 当前 CI 目标：Windows x64；Node.js 24.15.0、npm 11.12.1、Rust 1.95.0。
- Node 版本以 `.node-version` 为准；`package.json` 的 engines 与 packageManager 同步约束 Node/npm。先运行 `npm run toolchain:check`，再用 `npm ci`；实际 JS/Rust 依赖版本以 `package-lock.json`、`src-tauri/Cargo.lock` 为准，不以范围推断安装版本。
- 本阶段保留 npm，不混用 pnpm/Yarn 锁文件。工具链升级、Windows 多 Node 启动器排查和包管理器取舍见 [工具链与包管理器](docs/engineering/TOOLCHAIN.md)。
- React 18、Fluent UI 9、Zustand 5、Tauri 2 是现有基础；不要仅为目录整理引入第二套 UI、状态或测试框架。
- 本地性能约束：不要运行 `cargo build/check/test`、`npm run rust:test`、`npm run tauri:dev` 或 `npm run tauri:build/msi/debug`。前端打包、Rust 编译和测试、原生插件及安装包交给 GitHub Actions。

## 修改与验证

1. 先运行 `git status --short`，阅读相关入口、类型、IPC、测试和专题文档，保留已有改动。
2. 明确职责边界；业务计算放在所属 feature，页面只组合和协调。迁移期间不同时修改公式、IPC 名称和 TOML 字段。
3. 本地运行：

   ```powershell
   npm run toolchain:check
   npm run typecheck
   npm test
   npm run version:check
   git diff --check
   ```

   `npm test` 递归发现 `scripts/`、`src/` 和 `tests/` 中的 `.test.mjs`，与主 CI 共用入口；`npm run test:list` 查看清单。新业务纯逻辑测试尽量随模块维护，跨模块边界测试放在 `tests/integration/`。`release:test`、`sync:test`、`plugin:test` 保留为快速子集，清单统一在 `scripts/test-suites.mjs`；`npm run test:suites` 查看用途，`npm run test:list -- --suite release` 查看精确目标。子集不代表全部测试，缺失目标必须报错。测试归属、历史迁移及生成文件例外见 [测试与仓库维护](docs/engineering/MAINTENANCE.md)。

4. Rust 修改只对受影响文件运行 `rustfmt --check --edition 2021 <file.rs>` 等不触发编译的检查；编译和行为测试等待 CI。PowerShell 桌面/原生生命周期测试有独立运行条件，不能由 Node 文件发现器自动执行。
5. 窗口、主题、拖拽、多显示器、插件安装及更新等交互，使用 CI 产物或现成可运行版本实测并附截图。类型检查、脚本测试和编译结果不能代替桌面验收。
6. 更新 [实现亮点与痛点账本](docs/engineering/IMPLEMENTATION_LESSONS.md)，记录实际亮点、根因、闭坑条件和已执行/未执行验证；运行 `npm run docs:index` 同步 [经验导航](docs/engineering/LESSONS_INDEX.md)，`npm run docs:check` 校验。新增专题文档同步更新索引。

## 不可破坏的契约

- React 使用 Fluent 语义令牌；共享状态复用既有 Zustand store，不为迁移创建平行状态。
- IPC 经过 `src/ipc/` 类型化封装；新命令同时核对 Rust 实现、`src-tauri/src/lib.rs`、双端类型及 capabilities。退出、重启和隐藏的 UI 入口统一调用 `src/services/appLifecycle.ts`，不得直接调用无保护的原生命令。
- 既有 `ChartMapMode`/`TablePane` 热点受运行时 AST 预算约束；新增业务先建立窄模块边界，不通过压缩代码、提高预算或新增全局 store 绕过。共享编辑合同只从 `ImagePane/contracts.ts` 导入。
- 持久化复用 `src/ipc/stateIo.ts` 的队列与 flush 入口；字段变化核对 Rust schema、默认值、旧 TOML 兼容和测试。
- 语言固定为 `zh_CN`、`zh_TW`、`en_US`、`ja_JP`、`tr_TR`，不改变既有顺序及迁移语义。
- 图片、Canvas、Blob URL、缓存、观察器和后台任务改动前先读 [内存维护约定](docs/performance/MEMORY_RECOVERY.md)。缓存有预算和清理入口，异步结果隔离过期请求，监听器随卸载释放，跨页面清理用 `trimMemory(true)`。
- 更新继续使用现有代理与 Tauri updater 签名验证；参数源码继续统一解码并保留原编码。

## 版本与提交

正式版本从 `src-tauri/tauri.conf.json` 修改，再运行 `npm run version:sync` 和 `npm run version:check`，提交同步后的清单与锁文件。

不提交签名密钥/密码、本地 `state.toml`、`node_modules/`、`dist/` 或 Rust target。智能体及技能配置仅保留本地，公共工程约定在本文件和 `docs/` 维护。

PR 说明影响范围、改动文件与行为、配置/平台差异、实际验证命令和未验证项。重构应保持对外行为稳定，不能将“代码已迁移”描述为“所有架构问题已解决”。
