# LUXE

LUXE 是面向 Camera Tuning 工程师的 AE（自动曝光）算法可视化工具，将厂商参数文件与单帧 `jpg + toml` 数据放在同一界面中，帮助核对参数、分析异常帧。

## 功能

- MTK ISP6S AE 可视化：Normal、Face/Touch、LCE、ToneMap、参数对比和源码定位。
- 图片目录扫描、JPG/TOML 配对、搜索、表格和多种预览模式。
- 使用 tree-sitter-c 解析参数文件；Qualcomm/Unisoc 已支持文件导入与解析。
- 五种语言（简体中文、繁體中文、English、日本語、Türkçe）、主题、界面缩放、托盘、快捷键和应用内更新。
- 支持同时启动多个 LUXE 进程，各自使用独立窗口、工作区与图片缓存。

## 开发

当前自动构建目标为 **Windows x64**。环境参照 CI：Node.js 24.15.0、Rust 1.95.0、Visual Studio 2022 的 C++ 桌面开发工具及 Windows SDK；包管理器固定为 npm 11.12.1。运行应用需要 WebView2 Runtime；Tauri 首次打包会下载 WiX/NSIS 工具。本机性能有限时，本地仅运行类型检查和脚本测试；Rust/Tauri 编译、桌面开发运行及安装包生成交给 GitHub Actions。

```powershell
git clone https://github.com/diamond-cz/luxe-tauri.git
cd luxe-tauri
npm run toolchain:check
npm ci
npm run typecheck
```

使用 npm 和已提交的锁文件；Tauri CLI 已包含在开发依赖中。开发流程、完整测试入口与提交要求见 [参与开发](CONTRIBUTING.md)，当前目录边界及重构进度见 [架构说明](docs/engineering/ARCHITECTURE.md)。

HiViewer 图片联动插件的功能边界、GitHub Actions 构建产物和手动安装验收步骤见 [`plugins/luxe-image-sync/README.md`](plugins/luxe-image-sync/README.md)。


| 命令                   | 用途                              |
| ---------------------- | --------------------------------- |
| `npm run toolchain:check` | 校验 Node/npm 版本及 npm 启动器一致性 |
| `npm run dev`          | 仅启动 Vite，完整桌面功能需 Tauri |
| `npm run typecheck`    | TypeScript 类型检查               |
| `npm test`             | 全部 Node 脚本、同目录业务和集成测试（主 CI 同入口） |
| `npm run test:list`     | 查看自动发现的 Node 测试文件清单 |
| `npm run test:suites`   | 查看快速子集；`test:list -- --suite release` 列出其精确目标 |
| `npm run docs:check`    | 检查经验导航；新增账本记录后用 `docs:index` 更新 |
| `npm run build`        | 类型检查并生成前端`dist/`，由 CI 执行 |
| `npm run rust:test`    | Rust 测试，由 GitHub Actions 执行 |
| `npm run release:test` | 版本同步与发布清单脚本测试        |
| `npm run tauri:build`  | Tauri 安装包构建脚本（由 CI 执行） |
| `npm run tauri:msi`    | MSI 构建脚本（由 CI 执行）         |
| `npm run tauri:debug`  | 调试包构建脚本（由 CI 执行）        |

Rust 测试在 GitHub Actions 中先运行前端构建生成 `dist/`，再执行 Cargo 测试。解析器外部 AE.cpp 样例通过 `LUXE_AE_CPP_FIXTURE` 指定；缺少外部样例时会跳过对应断言。

### 统一清理构建产物与临时材料

在项目根目录执行统一脚本（只需 Node.js 和 Git，无需编译或安装额外清理工具）：

```powershell
# 建议先预览，不删除任何文件
npm run clean -- --dry-run

# 清理明确列出的构建目录
npm run clean

# 连同根目录 .tmp-* 历史验证材料一起清理：先预览，再执行
npm run clean -- --all --dry-run
npm run clean -- --all
```

默认清理范围由 `scripts/clean.mjs` 的 `BUILD_DIRS` 集中维护：

- `dist/`
- `src-tauri/target/`
- `target-codex/`、`src-tauri/target-codex/`
- `plugins/luxe-image-sync/native/target/`
- `plugins/luxe-image-sync/bin/`

`--all` 额外包含**项目根目录**中名称为 `.tmp-*` 的目录；这些材料可能包含无法从 Git 恢复的截图、验证脚本、诊断记录及旧安装包，执行前请按需归档。普通 `.tmp-*` 文件及其他层级的同名目录不在额外扫描范围内。

**安全边界：**

- 清理根目录由脚本自身位置确定，不取当前工作目录、环境变量或用户传入路径；必须是名为 `luxe-tauri` 的项目及 Git 工作区根目录，Git 不可用或检查失败时停止。
- 不依据 `.gitignore` 批量删除，不接受自定义清理路径，也不执行 `git clean`、Cargo 或构建命令；不会自动清理项目外的 `CARGO_TARGET_DIR`、系统 `%TEMP%` 或其他工作区。
- 保留源码、锁文件、`node_modules/`、本地状态与配置、签名密钥、智能体配置，以及未列入白名单的目录（包括 `src-tauri/gen/`）。白名单及 `.tmp-*` 是可丢弃区，不要将唯一的图片、参数源码或个人文件放入其中。
- 删除前检查**全部候选目录**；任一候选内含 Git 跟踪文件、受保护名称（如 `state.toml` 及备份、`.env*`、`.tauri-updater.*`、清单/锁文件、`.git` 或 `node_modules`），或目标、父级路径、内部子项存在符号链接/目录联接时，整个预检查失败，不开始删除。不会为了完成清理而绕过保护；请先将这些内容移出可丢弃区后重试。预览也执行相同检查，安全检查不通过时不是可直接执行的删除清单。
- 清理前必须停止构建、测试、临时预览和使用产物的进程；脚本不自动终止进程。每个目录删除前再次检查，但文件系统检查与删除不是原子事务，不能抵御其他进程并发替换路径。文件占用、权限或中途变化会报错并返回非零退出码；先前已删除的产物不会回滚。

### 代码导航


| 路径                                       | 内容                          |
| ------------------------------------------ | ----------------------------- |
| `src/views/`、`src/components/`            | React 页面和通用组件          |
| `src/features/`                            | 按业务内聚的模型、配置和纯计算（渐进迁移） |
| `src/stores/`、`src/ipc/`、`src/services/` | Zustand 状态、IPC 和服务      |
| `src-tauri/src/`                           | Rust 命令、解析器、窗口与配置 |
| `src-tauri/resources/`                     | 随应用打包的表格、映射和翻译  |
| `src-tauri/tests/`、`scripts/`             | 集成测试与构建/发布脚本       |
| `docs/`                                   | 功能实现与性能维护文档，见[文档索引](docs/README.md) |

技术栈为 React 18、TypeScript、Vite 6、Fluent UI 9、Tauri 2 和 Rust。开发时状态保存到 `src-tauri/resources/state.toml`，与 `Isp6s.toml` 等可维护配置放在一起；发布版使用程序旁的 `resources/state.toml`，目录不可写时回退到用户配置目录。首次使用自动迁移旧位置的状态文件。状态包含 DP 工具、各页面参数文件、图片目录、当前选中图片和页面；启动时按需检查、加载，不会自动执行 DP。可从应用设置打开实际配置目录，详见 [本地工作状态](docs/config/LOCAL_STATE.md)。

新增预览、详情面板、缓存、观察器或后台任务前，先阅读 [CPU 与内存性能维护约定](docs/performance/MEMORY_RECOVERY.md)。Face 表格与热力图实现见[功能维护说明](docs/features/FACE_TABLE_HEATMAP.md)。提交 PR 时说明影响范围和验证命令，UI 改动附截图。

## 打包与发布

### 本地打包与签名

GitHub Actions 使用 Secrets 构建 Windows 安装包；本地不运行 `npm run tauri:build`、`npm run tauri:msi` 或其他 Tauri/Rust 编译命令。

CI 产物包含 Windows 安装包；需要桌面交互验收时，从对应 GitHub Actions 运行下载产物。

在仓库 **Settings → Secrets and variables → Actions** 配置：


| Secret                               | 值                                      |
| ------------------------------------ | --------------------------------------- |
| `TAURI_SIGNING_PRIVATE_KEY`          | `.tauri-updater.key` 的完整 Base64 内容 |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | `.tauri-updater.password` 的单行内容    |

私钥和密码须备份，不要提交或输出到日志。Secret 应填文件内容，不能填路径、公钥或额外引号。工作流会先试签临时文件，确认密钥可用后再构建。客户端公钥位于 `src-tauri/tauri.conf.json`；不要通过重新生成密钥来修复 Secret，否则已安装客户端将无法验证新更新。

Tauri updater 签名用于更新验证；Windows 代码签名用于安装包身份认证，需另行配置。

### 发版步骤

版本唯一来源为 `src-tauri/tauri.conf.json.version`。修改后运行 `version:sync`，同步 npm 和 Cargo 的清单及锁文件；`version:check` 只检查，不改文件。

```powershell
# 1. 修改 tauri.conf.json 的 version 为 X.Y.Z，然后同步
npm run version:sync
npm run version:check

# 2. 验证；CI 也会执行这些检查
npm run release:test
# npm run build、Rust 测试和安装包构建由 GitHub Actions 执行

# 3. 提交已验证的代码和版本文件，再推送目标 tag
git add src-tauri/tauri.conf.json package.json package-lock.json src-tauri/Cargo.toml src-tauri/Cargo.lock
git commit -m "chore: release vX.Y.Z"
git tag vX.Y.Z
git push origin main
git push origin vX.Y.Z
```

发布稳定版使用 `vX.Y.Z`，tag 版本须与配置一致；不要使用 `git push --tags`。源码变更应在打 tag 前提交；预发布版本暂不进入自动更新通道。

### 自动化流程

仓库只保留三条 GitHub Actions 工作流，各自负责代码验证、HiViewer 插件构建和 LUXE 正式版本发布：

| 工作流 | 触发条件 | 职责 |
| --- | --- | --- |
| [Validate changes](.github/workflows/ci.yml) | Pull request、`main` 推送、手动运行 | 校验版本同步，运行发布和图片联动脚本测试，构建前端并运行 LUXE Rust 测试；Pull request 和 `main` 推送忽略纯 Markdown 变更 |
| [Build HiViewer plugin](.github/workflows/plugin.yml) | 插件、联动协议/服务、插件打包相关文件变更，手动运行 | 测试并编译 Windows x64 sidecar，校验 `.hvp` 包结构与 SHA-256，上传插件 artifact；不发布 LUXE 正式版 |
| [Publish Windows release](.github/workflows/release.yml) | 推送 `vX.Y.Z` tag，或手动指定已有 tag | 校验 tag、版本和签名密钥，测试并构建 Windows x64 安装包，生成更新清单后发布 GitHub Release |

日常代码改动由 `ci.yml` 验证；改动 HiViewer 联动时，`plugin.yml` 独立生成可安装插件包；正式发版时推送与 `src-tauri/tauri.conf.json` 版本一致的 `vX.Y.Z` tag，由 `release.yml` 发布签名安装包。插件构建与正式应用发布互不替代。

发布任务固定 Node.js 24.15.0、Rust 1.95.0，复用 npm/Rust 依赖缓存，并按以下顺序执行：

1. 核对 tag 对应提交、版本文件、Secret 和 Release 状态，试签密钥。
2. 执行脚本测试；通过 `tauri build --no-bundle` 一次构建前端和应用，再运行 Rust 测试。
3. 使用 `tauri bundle` 生成 NSIS/MSI，检查产物版本、架构和签名文件，生成更新清单及 SHA-256 校验清单。
4. 将五项产物存入 Actions artifact（保留 14 天），再上传 Draft Release；确认资产名称、数量和大小后公开。

Release 包含 NSIS `.exe`、对应 `.exe.sig`、MSI、`latest.json` 和 `SHA256SUMS.txt`。NSIS 用于应用内更新；MSI 用于手动/企业分发。应用内更新日志、标题栏更新预览、更新清单和 Release 说明统一读取 `src/data/changelog.json`，发版前须新增对应版本记录。标题栏与主页“关于”共用下载和安装状态，可从预览中直接更新。

更新内容按版本维护 `version`、`date`、`items`；每条 `items` 只需填写类别 `type`（新增、优化、修复）和一句话 `content`。例如：

```json
{ "type": "修复", "content": "修复图片列表切换页面后丢失滚动位置的问题。" }
```

### 更新行为与失败恢复

客户端通过 Tauri updater 检查 [最新 Release 的 latest.json](https://github.com/diamond-cz/luxe-tauri/releases/latest/download/latest.json)；清单中的 NSIS 地址使用 `gh-proxy.com` 加速并由 Tauri updater 验证安装包签名。updater 检查失败时，应用会尝试从代理或 GitHub 直连读取版本元数据，并提供 Release 页面入口；手动下载不绕过签名验证流程。

`auto_update` 只控制启动检查，默认关闭；`update_notify` 控制更新提示。用户点击“下载并安装”后才执行升级。首次接入 updater 的旧版本需手动安装；真实升级须从上一版已安装的 NSIS 客户端验证。


| 情况                 | 处理                                                                     |
| -------------------- | ------------------------------------------------------------------------ |
| 构建或上传临时失败   | 在 Actions 重跑任务，或手动输入原 tag；Draft 可复用                      |
| Draft 有多余的旧资产 | 删除 Draft 中多余资产后重试；工作流会覆盖同名文件                        |
| 已公开 Release       | 工作流拒绝覆盖；源码或工作流修复使用新版本、新 tag                       |
| 更新下载失败         | 重试或打开 Release 页面手动安装；清单直连 GitHub，安装包代理可能独立失效 |

并发组避免同时发布；正式公开前失败会中止发布。云端产物校验不能替代安装/升级验收。

### 方案依据

稳定版采用 tag + GitHub Actions + Draft 校验后发布，正式 Release 资产由 `release.yml` 创建；该流程适合当前单应用、人工选择版本的节奏。[release-please](https://github.com/googleapis/release-please) 通过规范提交生成版本 PR，[semantic-release](https://github.com/semantic-release/semantic-release) 通过提交信息自动决定版本；后续统一提交规范并需要更高发布频率时可再引入。

- [Tauri GitHub Actions 发布指南](https://v2.tauri.app/distribute/pipelines/github/)：工具链、缓存、构建与 Release。
- [Tauri updater](https://v2.tauri.app/plugin/updater/)：签名、安装包与更新清单。
- [GitHub 自动发布说明](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes)：生成变更记录。

## 许可

© 2026 diamond-cz · 仅内部 Camera Tuning 使用。
