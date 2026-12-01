# LUXE 图片联动插件

## 0.1.9：后台桥接与状态窗口按需创建

当前源码版本为 0.1.9；需由 GitHub Actions 构建并安装新 `.hvp` 后生效，以下改动不改变已经运行的旧版插件。

- `viewer/start`、`viewer/update`、`updater/open` 仅运行 Rust stdio/Named Pipe 桥接与更新任务，启动时 `main` 窗口配置为 `create: false`，不创建隐藏 WebView。
- `view/open` 才异步创建唯一状态窗口；创建期间合并重复打开请求，已打开时恢复并聚焦。创建入口使用受限 blocking 任务，避免 Windows WebView2 在同步事件回调中建窗的死锁。
- 关闭状态窗口会销毁窗口及 WebView，Rust 桥接、ACK、最新快照和更新任务继续运行。再次打开通过原 `get_bridge_state` 恢复最新状态；关闭窗口不再表示隐藏并保留整套 WebView2。
- 宿主 EOF 或 `plugin/shutdown` 改为请求 Tauri 有序退出，先销毁窗口再退出事件循环，移除直接 `std::process::exit`。退出期间拒绝迟到的窗口创建。
- CI 的 `scripts/plugin-lifecycle.test.ps1` 使用独立临时 WebView profile，验证无 UI 时的真实 Named Pipe 选图/ACK、20 次开关窗口及每轮后台继续选图、带窗口的 EOF 退出和子进程回收。此测试只能对 CI 构建产物执行，尚未将接线等同于实测通过。

主程序的退出及托盘重启也复用 `src-tauri/src/webview_lifecycle.rs`。Tauri 的原生 restart 请求不能被 `prevent_exit` 拦截，因此托盘先提交普通的退出意图，待窗口销毁后才请求真正重启。保留 TOML flush 与多实例行为，不按名称终止 WebView2。

历史孤立 Crashpad 的审查与一次性清理入口见 [进程检查报告](../../docs/performance/PROCESS_MEMORY_THREAD_AUDIT.md#2026-12-01-清理与生命周期优化)。以下旧版本安装与更新说明保留其历史版本边界；0.1.9 包名为 `luxe-image-sync-0.1.9-windows-x86_64.hvp`。

当前插件源码版本 **0.1.9**，仅支持 Windows x64。HiViewer 通过 `native-view` 快照推送图片路径，LUXE 将路径映射到已扫描工作区中的图片 index；两个应用的列表排序可以不同，不直接复制数字 index。

## 0.1.8：卡片内更新与启用即联动

本节覆盖下方历史版本说明。本轮同时修改 `D:/Image_process/hiviewer_rs`；需安装配套 HiViewer 宿主。仅安装插件无法给旧宿主增加卡片进度或启用启动能力。

- 授权启用后由宿主启动隐藏后台会话，重启 HiViewer 后恢复，无需打开“HiViewer 图片联动”窗口。关闭状态窗口继续同步，禁用或卸载停止联动。
- 在插件卡片底部点击“检查插件更新”只检查，不弹窗、不下载或安装；发现新版后显示“更新至版本号”按钮，点击才开始下载安装。
- 同一卡片显示实际下载字节、已知大小的百分比和校验/解包/准备/安装阶段；未知总大小和非下载阶段使用不确定进度，失败可重试。
- 状态检查与更新复用已有会话；安装交接恢复 viewer/start 和最新选图，不重放更新命令。

`updater/open` 默认检查，宿主明确传入 `updateAction:"install"` 才安装；进度使用已有 `plugin/progress` 的有界递增快照。0.1.8 与 0.1.7 的 manifest 除版本外一致，保留原权限、数据版本与宿主 prepare/commit/complete 审查。旧 0.1.7 在首次升级前仍可能弹旧窗口，也可直接通过完整包安装。

下载 [luxe-image-sync-v0.1.8](https://github.com/diamond-cz/luxe-tauri/releases/tag/luxe-image-sync-v0.1.8) 中的 `luxe-image-sync-0.1.8-windows-x86_64.hvp`，在配套 HiViewer **设置 → 自定义插件 → 从插件包安装／更新** 安装、启用并授权。启动 LUXE、启用图片联动并加载图片工作区后直接切图验证。插件版本独立于 LUXE 应用版本 0.2.18。

本地只执行前端/脚本验证与 rustfmt，原生测试、插件包及配套 HiViewer Windows NSIS 安装包由 GitHub Actions 构建。具体结果见经验账本；构建或浏览器模拟通过不等于 Windows 实际安装与联动已经验收。

## 以下为历史版本说明

设置测试机列后，跟随宿主快照的 `testMachineCurrentPath`：点击参考机图片时，同步同一行的测试机图片；该行缺少测试机图片时停止该次同步，不跳首图或参考机。未设置测试机列时跟随 `currentPath`。关闭插件窗口会隐藏窗口并保持后台同步；A/D 和上一张/下一张按钮控制 LUXE 的图片选择。

LUXE 必须运行且图片目录已被扫描。路径必须命中唯一的已索引图片；未匹配或多个工作区匹配时不会猜测、扫描或改写工作区。

## 0.1.7 卡片一键更新与真实进度

点击HiViewer插件卡片上的“检查插件更新”，原插件进程立即在后台执行检查、下载、校验及安装，并显示自身的进度窗口；不需要等窗口初始化后再点击下载。该卡片由宿主 `PluginCenter.tsx` 绘制，当前没有原位展示native-view更新进度的入口，因此只改本插件时进度显示在插件窗口，不承诺嵌入宿主卡片。宿主改造边界见集成指南。

下载阶段经PowerShell JSONL流逐步传递实际字节计数，最多约每150ms报告一次；已知Content-Length时显示百分比和已下载/总大小，未知时仅显示已下载MiB与不确定进度。校验、准备文件、宿主检查、宿主安装分别显示阶段，不用计时器伪造百分比。只有commit成功才显示安装完成。每条进度带递增sequence，后台保存最近一条快照，WebView晚加载或同进程重载可恢复；同一进程内重复触发复用运行任务，错误可重试，关闭窗口会隐藏并继续任务。当前宿主再次点击卡片原生命令可能结束旧会话并重启插件，因此更新期间应查看已打开的进度窗口；跨会话复用须由宿主另行接线。

0.1.7相对0.1.6的manifest仅改变版本，权限、命令和数据契约不变，已授权native.update的0.1.6可用原有检查/下载安装升级至0.1.7；之后使用新的卡片一键流程。旧宿主仍按一次点击完成检查与下载，安装需走宿主手动包审查。本次没有修改HiViewer项目。

## 0.1.6 宿主接管的自更新

按2026-11-18只读核对的 HiViewer 提交 `faa06671`，宿主已支持 `native.update` 权限和 `plugin.update.v1` stdio 回调。首次将0.1.5升级到0.1.6仍须从完整 `.hvp` 安装，并在启用时授予新增的 `native.update`；旧版插件不能自行追加权限。完成这一次安装后，后续契约兼容的新版本可在插件窗口点击“检查插件更新 → 下载并安装”，无需再次选包或重新启用。

插件先经固定代理目录下载 `.hvp` 并验证 SHA-256、ID/版本/平台，再对比除版本外的完整 manifest 契约。只将 `bin/` 文件解至私有 `updates/runtime-<version>-<nonce>/`，不执行新程序、不覆盖当前安装。随后仍连接宿主的原插件进程发送 `host/plugin.update.prepare`，使用响应的规范路径/版本/digest发送commit；校验并保存commit回执后，发送无ID的complete通知。宿主导入新revision并保留授权/数据，终止旧进程，尝试恢复原生视图和最新viewer快照；界面最终提示可能随旧进程交接而消失，应以宿主安装版本和重开后的握手为准。

等待回执期间，stdin读取线程继续分派viewer/update，回调使用唯一字符串ID、单个在途槽位、60秒等待上限；stdout共用同一互斥写入器。超时不把“下载成功”当作“安装成功”，也不自动重发commit；先检查宿主实际安装状态。已成功复制或明确失败的候选目录会尝试删除，超时保留供核查；未解决候选最多2份。权限、命令、dataVersion或其他集成声明变化时，提示改走完整包审查。

旧宿主未同时公布能力和授权时不发送host更新回调，继续下载/定位包并提示手动安装。LUXE应用版本不随插件0.1.6修改；本次不修改HiViewer代码、不承诺启用生命周期已由宿主接线。

## 0.1.5 更新与状态命令（历史）

插件清单新增可见命令 `check-update / updater/open`。现有 HiViewer 根据清单自动在插件卡片的状态命令旁显示“检查插件更新”；点击后打开状态窗口并自动检查，窗口尚未就绪时通过恢复状态保留检查请求。原 `sync / view/open` 的文字改为“检查 LUXE 图片联动状态”，命令 ID 保留。

检查目录优先走 gh-proxy.com，单次目录请求限制 15 秒；代理网络失败或 404 后尝试 GitHub 原地址，同样 15 秒。两者都为 404 时显示“更新目录尚未发布”，不能把未发布或网络失败当成已是最新版。包下载继续使用目录中的代理 URL，180 秒总限时、128 MiB 上限及 SHA-256/包身份验证保持不变。

线上曾只运行 main 的构建 job，发布 job 被跳过，导致固定目录与版本 Release 均不存在，这是 0.1.4 检查更新报 404 的实际原因。0.1.5 的 workflow 改为 **main 推送构建成功后自动发布**，先发布版本包，再更新稳定目录；PR 和非 main 手动运行仍不发布。源码变更未推送并成功完成发布前，旧客户端的 404 不会仅因本地改码而消失。

## 0.1.4 修复说明

新版 HiViewer 的 `userCommands()` 会隐藏 `viewer/update`，该方法仅用于已打开会话的内部刷新。旧插件只有这个命令，导致打开入口消失，无法建立持续接收图片快照的会话。

此版本保留贡献点引用的 `sync` 命令 ID，将方法改为可见的 `view/open`；另声明隐藏的 `viewer/update`。原生进程已分别处理这两种调用。打包检查拦截仅有刷新命令、贡献点引用隐藏命令和 Manifest/Cargo/Tauri 版本不一致；后者会造成宿主握手失败。

快照处理提取到 `native/src/viewer_snapshot.rs`，测试覆盖测试机行映射、缺图不回退、清除测试机配置和 Windows 路径规范化。宿主 JSON 帧上限对齐到 8 MiB，图片路径列表各不超过 1000 项、单路径不超过 8192 字节。

## 首次获取与安装

1. 从 GitHub Actions 的 **Build HiViewer plugin** 下载 artifact `luxe-image-sync-windows-x86_64` 并解压，取出 `luxe-image-sync-0.1.7-windows-x86_64.hvp`。选择内部 `.hvp`，不要选择 artifact 外层 ZIP。
2. 发布 job 完成后也可从 Release `luxe-image-sync-v0.1.7` 获取同名 `.hvp`。构建 job 成功与发布 job 成功需要分别核对；尚未推送/发布的版本在线上不可下载。
3. 在 HiViewer **设置 → 自定义插件 → 从插件包安装／更新** 选择 `.hvp`，确认安装，启用 **LUXE 图片联动** 并授权 `selection.read` / `native.execute` / `native.update`。
4. 启动 LUXE 并加载图片工作区。在目前尚未扩展生命周期的 HiViewer 上，首次仍需点击 **检查 LUXE 图片联动状态** 建立会话，之后隐藏窗口可继续同步。只修改清单文字不等于宿主启用时已经自动启动。

## 后续更新

0.1.7卡片上的“检查插件更新”和插件窗口的“一键检查并安装更新”都执行同一完整流程：有新版本自动下载、校验并请求宿主安装，无新版本显示当前版本；无安装能力时执行检查与下载，校验后在资源管理器定位 `.hvp`，再从HiViewer完整包安装并授权，无需卸载旧版。0.1.6的旧窗口仍是先检查、再点击下载，升级后生效。

更新需要 Windows 自带的 Windows PowerShell 5.1；下载在隐藏进程中进行，流式读写、限时与限额，失败后可重试。包保存在宿主授权的 `HIVIEWER_PLUGIN_DATA_DIR/updates/`，只复用同一版本且摘要一致的文件，不覆盖已有文件。该目录保留已下载版本用于手动安装；不存入已安装包目录。

Windows PowerShell 5.1 启动时将 `PSModulePath` 限定为自身 `$PSHOME/Modules`，仅影响更新子进程；避免从 PowerShell 7 经 Node 或宿主继承不兼容模块路径，导致 `Get-FileHash` 无法使用。`npm run plugin:test` 包含带不兼容模块路径的完整校验测试；CI 仍使用 Node 22，不能通过跳过更新脚本测试解决此问题。

**边界：新版HiViewer的安装回调仅在当前stdio会话获得native.update授权后开放；完整包声明变化不能通过该接口绕过审查。“启用即同步”生命周期与自更新分开验收。本次没有修改 `D:\Image_process\hiviewer_rs`，不会覆盖正在运行的 EXE 或自行改写宿主安装记录。**

## 启用即同步需要的宿主接线

后续实施文档：[HiViewer 插件启用、状态检查与更新安装改造指南](../../docs/engineering/HIVIEWER_PLUGIN_INTEGRATION_GUIDE.md)。本轮只交付该指南，不修改宿主代码。

插件已准备隐藏 `start / viewer/start` 命令：接收同样的 `{viewer}` 快照并启动同步，原生窗口默认隐藏；`view/open` 与 `updater/open` 才显示窗口。现有宿主不会自动调用该命令，因此这个插件侧入口是接线准备，不能作为自动启动已完成的验收结果。

需要修改的宿主边界（尚未授权修改，以下为待接线契约）：

- `D:/Image_process/hiviewer_rs/src-tauri/src/commands/hiviewer_plugins.rs` 的 configure 在启用并保存授权后，调用声明的后台启动方法并注册持续快照会话；禁用、卸载与更新继续撤销会话，授权/版本检查不能省略。
- `D:/Image_process/hiviewer_rs/src-tauri/src/plugins/native_view.rs` 为后台会话增加幂等启动/复用，状态和更新命令复用活动会话，避免当前 `open()` 先结束旧进程造成同步中断。宿主启动时恢复已授权插件，不能依赖设置页先打开；启动失败可观察、可重试。
- `D:/Image_process/hiviewer_rs/src/hiviewer/plugins/PluginCenter.tsx` 的更新入口复用宿主 catalog → download → 安装确认 → install 流程，以旧 revision 与摘要核对安装，完成后按授权契约恢复同步。插件 v1 没有可从 sidecar 直接调用的安装 callback，不能伪造 `host/install`。
- 若新增公共插件 API 或清单字段，需要同步宿主 Schema、SDK、CLI、校验器与测试；当前 `viewer/start` 使用已有 method 声明格式，不向 v1 清单加入未知字段。

当前项目的命令声明让按钮出现在命令区，但具体像素位置由宿主布局决定。自动启动、会话复用与宿主内安装的验收需要宿主代码获准修改后完成。

HiViewer 已有在线目录输入框也可填写以下地址并刷新，然后点击对应包的“下载安装”，复用宿主的检查和确认流程：

```text
https://gh-proxy.com/https://github.com/diamond-cz/luxe-tauri/releases/download/luxe-plugin-updates/plugins.json
```

固定目录必须先通过下面的发布流程生成。尚未发布、网络失败或目录返回 404 时显示更新失败，不显示“已是最新版”。

## 发布流程

版本同时修改 `manifest.json`、`native/Cargo.toml`、`native/Cargo.lock` 和 `native/tauri.conf.json`；插件版本独立于 LUXE 主应用版本。

- main 推送 / PR：Windows CI 运行同步测试、包与更新脚本测试、Rust 测试及 release 构建；生成 `.hvp`、`.sha256`、`plugins.json` 和安装说明 artifact。
- 正式发布：main 推送构建成功后自动执行；也支持推送匹配 Manifest 的 `luxe-image-sync-v<版本>` tag 或在 main 手动运行并勾选 `publish`。手动运行默认发布；PR 与其他分支不发布。
- 发布 job 先把 `.hvp` 上传到对应的版本 Release，完成后更新固定 Release `luxe-plugin-updates` 的 `plugins.json`。两类 Release 均设置 `latest=false`，不替代 LUXE 应用更新 Release。
- 包的 URL 包含版本 tag；目录 SHA-256 来自实际构建的 `.hvp`。已发布同版包不允许换字节，固定目录不允许降级；更改插件内容必须增加版本。发布 job 串行执行，PR 不发布。

本次代码修改本身没有上传 Release；只有上述工作流成功完成后，线上更新地址才可用。

## 验证与验收

本机禁止 Rust/Tauri 编译。轻量检查：

```powershell
npm run typecheck
npm run sync:test
npm run plugin:test
rustfmt --check --edition 2021 plugins/luxe-image-sync/native/src/main.rs plugins/luxe-image-sync/native/src/viewer_snapshot.rs plugins/luxe-image-sync/native/src/plugin_update.rs plugins/luxe-image-sync/native/src/host_update.rs
```

完整 `npm run plugin -- check plugins/luxe-image-sync` 和 `pack` 需要 `bin/luxe-image-sync.exe`，由 CI 构建后执行。本地包测试使用不执行的二进制夹具验证真实打包、目录生成及摘要；更新脚本测试用本地 ZIP 和模拟传输覆盖真实校验、下载、复用与失败清理，不代表远程下载或安装包已验收。

安装产物后应检查：主窗口/对比窗口切图、设置测试机并切换参考机同一行、测试机缺图、取消测试机配置、隐藏插件窗口继续同步、LUXE晚启动重连、A/D；新版宿主上安装0.1.6完整包并授予native.update，随后用实际发布的更高版本验证插件内下载安装、宿主版本/启用/数据保留、视图及最新选图恢复；另验证旧宿主回退、权限撤销、下载/commit失败和契约变化。仅把当前版本号改低或伪装新版本不能替代真实新程序握手。Windows实际安装、网络和桌面交互需要单独验收。

stdout 只用于 HiViewer JSON-RPC，日志写入 stderr。LUXE 联动使用 Windows Named Pipe `\\.\pipe\luxe-image-sync-v1` 与有界 JSONL。
