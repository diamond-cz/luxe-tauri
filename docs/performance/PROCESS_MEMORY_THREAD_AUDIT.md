# LUXE 后台进程、内存与线程检查

检查日期：2026-12-01。代码基线：`2cf7fe1`。本轮只读采样正在运行的程序并记录分析，未修改产品代码、关闭窗口、终止进程、触发本地 Rust/Tauri 编译。

## 2026-12-01 清理与生命周期优化

本节记录用户随后授权实施的工作，取代下文最初分析中的“尚未实施”状态；下文现场数据仍表示清理前的历史快照。

### 历史残留清理

新增 `scripts/recover-webview-processes.ps1`，默认仅审查。仅选择当前用户 SID、精确匹配 `io.luxe.tauri/EBWebView`、`luxe.image.sync/EBWebView` 或 `com.barrychen.hiviewer/EBWebView` 的 `msedgewebview2.exe --type=crashpad-handler`；存活至少 120 秒且原父进程已经退出或 PID 被更晚进程重用才进入候选。用户、创建时间或父进程状态无法确认时跳过。

Apply 通过 Windows 进程句柄固定进程身份，重新核对创建时间、SID、映像名与父进程状态，在同一句柄上终止并等待退出，避免 PID 重用导致误杀。不会终止 browser、renderer、GPU、其他应用 profile 或活跃父进程的 Crashpad，不清理用户数据目录。

```powershell
# 默认只读审查
.\scripts\recover-webview-processes.ps1 -ReportPath .\.tmp-process-audit\recovery-audit.json
# 审查具体清单后应用；不应把 Apply 加进应用启动流程
.\scripts\recover-webview-processes.ps1 -Apply -ReportPath .\.tmp-process-audit\recovery-applied.json
```

本机实际执行结果：LUXE 8 个、HiViewer 1,370 个，共 1,378 个候选全部返回 `retired`，表示同一进程句柄已确认退出。清单保存在忽略目录；后续 PID 可能被新进程重用，复查须同时比较创建时间。活跃安装版 LUXE、插件和 HiViewer 的 PID 保留，未清理其当前 WebView2 进程组。清理后另一次系统进程数快照约为 390；其他进程也会自然变化，不能把总数差额全部归因于本次清理，也未把工作集合计声称为实际净回收量。

清理后以同一脚本再次只读扫描：`Candidates: 0; Apply: False`。清理列表中创建时间相同的原进程身份也均已消失；存在 PID 被新进程重用的情况，因此没有按“PID 仍出现”误判清理失败。

### 防止新残留与插件按需建窗

新增共享 `src-tauri/src/webview_lifecycle.rs`，在主程序和插件的显式退出请求中先保留事件循环、销毁窗口，再以原退出码完成退出。原生窗口销毁使 Wry 有机会释放 WebView2 controller/context；插件的宿主 EOF/shutdown 不再直接进程退出。托盘重启通过可阻止的中间退出码完成销毁后才调用 Tauri 真正 restart，因为 Tauri 2.12.4 的 restart 请求本身不能被阻止。

插件 0.1.9 将窗口设为 `create: false`，只有 `view/open` 才通过 `status_window.rs` 创建；并发建窗使用原子门闩限制为一个进行中任务，关闭窗口释放 WebView，最后窗口消失时保留 Rust 后台桥接。宿主退出标志阻止迟到建窗。状态与更新仍复用 Rust 快照及 `get_bridge_state`，无需保留隐藏页面来维护同步。

现有残留已清理；上述预防代码需新构建安装后生效。HiViewer 主程序的退出实现属于另一仓库，本轮未修改其产品代码，不能承诺已修复其全部未来残留来源。新代码是否阻止 LUXE/插件新残留由 Windows CI 产物的循环测试验证，未本地编译或替换正在运行的 EXE。

### 验证接线

- `scripts/webview-process-policy.test.ps1` 执行实际纯筛选函数，覆盖父进程正常/失效/复用/时间未知、其他用户、相邻 profile、近期进程与不同 WebView2 角色；由 `npm run plugin:test` 执行。
- 共享 Rust 状态机测试覆盖重复关闭状态窗口后保持后台、显式退出、多窗口销毁期间重复请求、退出码保留和分阶段重启；由主程序 CI 与插件 CI 执行。
- `.github/workflows/plugin.yml` 在构建后运行真实产物 `scripts/plugin-lifecycle.test.ps1`，独立 profile 下验证无 UI 的 Named Pipe 选图/ACK、20 次窗口打开/关闭及关闭后继续同步，最后在窗口打开时关闭宿主 stdin，等待原生进程及该 profile 全部 WebView2 退出。
- 不能在未经新构建实测时宣称插件内存已减少某个固定数值；本轮实际执行的本地验证见经验账本。

### GitHub 插件运行验证失败的后续排查

运行 [Build HiViewer plugin #31](https://github.com/diamond-cz/luxe-tauri/actions/runs/46635359010) 对应提交 `209debaf`，原生协议测试和 release 构建均通过；生命周期验证步骤约 35 秒后失败，未进入打包发布。GitHub API 可读取步骤状态，但日志下载接口对当前凭据返回 403，检查注解只有 exit code 1。不能仅凭时长确定是哪一个窗口/进程断言失败。

代码检查确认两个验证缺口：原工作流未检查 WebView2 Runtime；脚本用 `ReadToEndAsync()` 收集 stderr，只有原生进程退出后才能取得结果，异步建窗失败可能被显示为等待窗口超时。Windows runner 上安装 Edge 浏览器不能替代 WebView2 Runtime 的明确检查；Runtime 缺失是需要排除的候选原因，尚未证实就是 #31 的原始异常。

后续工作流先执行 `scripts/ensure-webview2.ps1`，按微软文档检查机器/用户注册表中的有效 Runtime 版本，仅在 GitHub runner 缺失时下载安装经微软签名验证的 bootstrapper。该脚本不会在本机自动安装 Runtime。

`plugin-lifecycle-helpers.ps1` 提供最多 64 KiB 的持续 stderr 采集、精确 profile 匹配和带健康检查的等待函数。生命周期脚本保留全部 20 轮窗口销毁及零残留断言，额外记录阶段、原始错误、协议响应和进程快照；失败时上传 `luxe-image-sync-lifecycle-diagnostics`，包括本次 CI 构建的 EXE，避免后续无法获得失败证据。清理异常仅作为警告，不能覆盖首个失败原因。

本地 helper 行为测试可验证子进程仍存活时捕获 stderr、缓冲上限、原生建窗错误立即报告、精确 profile 选择和 Runtime 版本校验；不替代 Windows runner 上新产物的 UI 测试。具体 #31 的失败断言仍待原始日志或下一次带诊断的 CI 确认，未跳过失败步骤或声称运行验收已通过。

后续提交 `b465114` 已按用户要求推送并触发[插件构建 #32](https://github.com/diamond-cz/luxe-tauri/actions/runs/46648754484)：同步/插件测试、Rust 测试、release 编译和 Runtime 检查通过，生命周期验证仍失败，未进入正式打包发布。失败产物 `luxe-image-sync-lifecycle-diagnostics` 已生成；GitHub CLI 当前凭据无效，下载返回 401，尚未读取该产物中的具体断言及 stderr。因此 Runtime 缺失仍不能作为已确认根因，需恢复有效读取权限后继续定位。该次构建事实详见经验账本。

用户恢复系统登录后，使用沙箱外 gh 读取 #32 日志及产物，确认失败在 `cycle-1-open`，stderr 为 `could not open image-sync status window: runtime error: failed to send message to the webview`。第 0 轮 HWND 刚出现约 14ms 即被 WM_CLOSE 关闭，随后第二次开窗失败；快照中插件仍存活、无可见窗、无该 profile WebView2。下载同一 CI EXE，以独立 profile/空图片快照复现了“原生 HWND 刚可见即关闭 → 第二次打开失败”，不是 Runtime 缺失。

修复将创建状态和关闭状态协调，构建时同时 visible(false)/focused(false)，构建返回后才显示聚焦；初始化中关闭记录为待关闭，释放构建任务时再销毁。CI 正常开关测试等待实际 ready 诊断信号，不再把 HWND 可见等同完整 WebView 已构建；保留 20 轮和零残留要求。新增 Rust 状态机测试覆盖并发打开、创建中关闭和关闭期间重开。修复后的验证结果见经验账本及新 CI 运行，旧 EXE 的复现不代表新实现已验收。

2026-12-02 补正：#33 的快照显示发出 ready 后有两个可见 HWND，而非窗口未创建。实际枚举下载的 EXE 发现一个是 `Tauri Window` 状态窗，另一个是 `Tao Thread Event Target` 内部消息辅助窗。原脚本只按 PID/WS_VISIBLE 筛选，#32 在计数为一的瞬间关闭了辅助窗，导致后续消息投递失败；#33 等恰好一个可见窗则超时。窗口出现时序只是诱因，不能把前段的初步创建竞态推断当作全部根因。修正探针按窗口类精确匹配后，下载的 #33 EXE 本地隔离 20 轮窗口开关、子进程释放和带窗 EOF 退出通过（19.219 秒）。

另核实 Runtime 使用的 --user-data-dir 为指定目录下的 `EBWebView`。原测试精确匹配父目录而漏检全部进程；现改用实际目录并增加“开窗后必须检测到至少一个 WebView2 进程”断言，再验证关窗后归零，避免空通过。诊断现在保留全部窗口类及实际 Runtime profile；完整 CI 仍需验证管道选图/ACK 与更新发布链路。

最终结果：修复提交 `b012d19` 的[插件构建 #34](https://github.com/diamond-cz/luxe-tauri/actions/runs/46786045241) 全部通过。Windows runner 上 Runtime 131.0.2903.86，Rust 26 测试通过，实际 EXE 完成无 UI Named Pipe 选图/ACK、20 轮双次打开/销毁及进程组释放、每次关闭后继续后台同步、带窗 EOF 以及纯后台显式 shutdown。构建和发布 job 均成功，[插件 0.1.9](https://github.com/diamond-cz/luxe-tauri/releases/tag/luxe-image-sync-v0.1.9) 的 `.hvp` 与摘要已发布并更新稳定目录。本轮未在用户 HiViewer 中从包安装或长期运行测内存；CI 自动化验收与这些桌面验收项分别记录。

## 结论

截图中的同名进程主要来自两套独立的 WebView2 运行环境：LUXE 主程序，以及 HiViewer 启动的 LUXE 图片联动插件。每套环境都有 browser、renderer、GPU、network、storage 和 crashpad 进程，同名并不表示职责重复。

确有三个额外成本：插件在纯后台联动时也创建隐藏 WebView；当前同时运行安装版和调试版两个 LUXE；系统中存在大量旧 Crashpad 进程残留。线程检查另发现，每个 LUXE 原生进程和插件都各有 20 个 Tokio worker，与本机 20 个逻辑 CPU 的默认配置相符。

应先排查历史进程残留、按需创建插件 WebView，再调整异步线程预算。当前约 12 秒的采样未显示原生进程持续忙碌或内存快速增长，不能将本次结果写成已证实业务内存泄漏，也不能据此保证长时间运行无泄漏。

## 截图与现场数据

截图内存列的具体口径未从 Argus 设置确认；下表只复算截图显示值，不将其等同于后续 Windows API 的 WorkingSet64 或 PrivateMemorySize64。

| 截图中的组成 | 进程数 | 内存列显示值合计 |
| --- | ---: | ---: |
| LUXE 原生宿主 | 1 | 9.9 MB |
| LUXE 的 WebView2 | 6 | 239.8 MB |
| 联动插件原生宿主 | 1 | 6.4 MB |
| 联动插件的 WebView2 | 6 | 128.5 MB |
| 总计 | 14 | 384.6 MB |

插件及其 WebView2 合计 134.9 MB。它属于另一套应用运行环境，不能只看插件 EXE 的 6.4 MB 判断插件成本。

2026-12-01 17:05:06（UTC+8）的现场检查使用 CIM 建立父子进程和配置目录归属，检查父进程创建时间以排除 PID 重用；随后采样 3 次，首末间隔 11.953 秒。系统共 1,775 个进程、20 个逻辑 CPU。工作集和私有提交量单位为 MiB。

| 现场组成 | 进程数 | 工作集合计 | 私有提交量合计 | 线程数 |
| --- | ---: | ---: | ---: | ---: |
| 两个 LUXE 原生实例及关联 WebView2 | 9 | 730.52 | 1,179.70 | 299 |
| 图片联动插件及其 WebView2 | 7 | 346.06 | 222.69 | 173 |
| HiViewer 当前原生宿主及 WebView2 | 7 | 684.19 | 683.25 | 224 |
| LUXE 配置目录下父进程失效的 Crashpad | 8 | 14.76 | 5.61 | 8 |
| HiViewer 配置目录下父进程失效的 Crashpad | 1,370 | 1,466.16 | 961.29 | 1,370 |

前三行使用末次采样，残留两行使用初始 CIM 快照。跨进程工作集合计包含可共享页，不能当作无重复的物理 RAM 占用；私有提交量也不等于驻留物理内存，不能与工作集相加。HiViewer 两行用于说明系统压力来源，不归入当前 LUXE 自身的性能预算。

现场与截图并非同一时刻，且现场新增了调试实例，不能直接以两张表的差额推断泄漏。

## 进程归属与生命周期

### 两套 WebView2 环境

| 职责 | LUXE PID | 插件 PID | 含义 |
| --- | ---: | ---: | --- |
| 原生宿主 | 40088 | 51284 | Rust/Tauri、IPC、系统功能 |
| browser | 43404 | 30124 | WebView2 环境与子进程管理 |
| renderer | 23352 | 1592 | 页面 DOM、JavaScript、布局 |
| GPU | 12776 | 34144 | 合成、图形资源；其工作集不等于显存 |
| network utility | 34172 | 50936 | NetworkService |
| storage utility | 37616 | 29832 | StorageService |
| crashpad-handler | 9960 | 36408 | 当前环境的崩溃报告进程 |

LUXE 使用 `io.luxe.tauri/EBWebView`，插件使用 `luxe.image.sync/EBWebView`，用户数据目录不同。Microsoft 的 WebView2 进程模型明确说明，不同用户数据目录可形成独立的 browser 进程组。

插件是 Tauri 2.12.4 应用。证据见 [插件窗口配置](../../plugins/luxe-image-sync/native/tauri.conf.json) 与 [入口](../../plugins/luxe-image-sync/native/src/main.rs)：配置中的 `visible: false` 只表示窗口初始不可见，窗口和 WebView 仍在启动时创建；关闭请求被阻止并改为 `window.hide()`，所以关闭状态窗口后仍保留浏览器环境。

### 现场还有两个 LUXE 实例

| PID | 可执行文件 | 文件版本 |
| --- | --- | --- |
| 40088 | `D:/Tool_ml/LUXE/luxe-tauri.exe` | 0.2.19 |
| 45580 | `D:/Image_process/luxe-tauri/src-tauri/target/debug/luxe-tauri.exe` | 0.2.19 |

它们当前共用 browser PID 43404，分别有 renderer PID 23352、18096。这说明两个原生实例可以共享同一用户数据目录的 browser，但页面渲染和原生状态仍分别占用资源。不能按“每个宿主恰好六个子进程”写死诊断逻辑，也不能保证退出其中一个实例后整个 browser 进程组消失。

项目允许多实例使用，不能为省内存直接强制单实例。可评估默认激活现有窗口、显式参数允许新实例的产品行为；验收须覆盖多个工作区及 Named Pipe 路由。

### 历史 Crashpad 残留需要单独定位

初始快照中有 8 个 LUXE 与 1,370 个 HiViewer Crashpad 条目，其父 PID 不存在或已由更晚创建的进程重用。创建时间跨度为 16:08:58 至 16:52:53，早于本次采样；这些条目普遍只有 1 个线程、6 个句柄。

各来源抽样最早和最晚的进程，共检查 12 个，`GetExitCodeProcess` 均返回 `STILL_ACTIVE (259)`。这支持仍有存活进程的判断，不能简单当作任务管理器尚未刷新的旧行。12 个抽样不代替对全部条目的逐项状态验证。

当前证据不能确定残留由宿主退出方式、WebView2 版本、重启循环、第三方环境或其他因素中的哪一项造成。HiViewer 的具体退出实现本轮未审查。下一步应在隔离的 CI 产物上记录一次完整创建/退出链，并做 20 次正常关闭、重启及异常退出测试；必要时用 WPR/WPA 或 Process Explorer 检查残留进程等待对象、句柄与父进程退出时间。

插件入口在宿主 EOF 或 `plugin/shutdown` 后调用 `std::process::exit(0)`，绕过 Rust 常规析构，是值得验证的清理风险点，尚未证实它造成这些残留。直接杀全机 `msedgewebview2.exe` 会影响其他应用，不能当作产品修复。

## 内存应按所有者和存活阶段分析

1. 原生宿主：看 Rust 堆、解析树、任务持有的数据、线程栈提交页及系统句柄。
2. renderer：看 JS 堆、DOM、监听器、分离节点、解码图片和 Canvas；按切图、切页、卸载循环检查是否回到基线。
3. GPU：看纹理、合成表面和共享资源，同时结合专用/共享 GPU 内存；仅进程工作集不能定位 GPU 内存泄漏。
4. browser/utility：看 WebView 数量、配置目录数量、网络连接及存储；一个很小的页面也有运行环境固定成本。
5. 生命周期：分别记录冷启动、数据加载后、空闲、隐藏、恢复、正常退出。每阶段使用相同构建、相同数据和相同内存口径。

当前 Rust TOML 全字段缓存已有 96 项/16 MiB 预算，字段缓存已有 512 项/8 MiB 预算；元数据池为 1–2 worker，缩略图池为 2 worker。预览缓存保存的是磁盘路径，不能用“16 张 × 完整像素”直接推断这部分 Rust 常驻堆。图片解码的 128 MiB 是单任务分配上限，并非应用全局内存上限，多种任务并发时仍须测总峰值。证据见 [图片扫描实现](../../src-tauri/src/image_scan/mod.rs) 和 [元数据池](../../src-tauri/src/image_scan/metadata_import.rs)。

现场 11.953 秒内，两个 LUXE 原生宿主与插件原生宿主 CPU 增量均为 0；私有提交量与工作集未变化。两个 LUXE renderer 分别约占整机 CPU 0.288% 与 0.229%，GPU 约 0.092%，插件各进程在该区间接近 0。CPU 按 `ΔCPU秒 / Δ墙钟秒 / 20 × 100%` 归一化。这不是主动切图/排序压力测试，也不是持续增长趋势证明。

## 线程和并发的具体发现

通过 `GetThreadDescription` 读取到：

| 原生宿主 | 采样线程总数 | `tokio-rt-worker` 数 | 末次快照状态 |
| --- | ---: | ---: | --- |
| LUXE 安装版 | 58 | 20 | 58 个 Wait |
| LUXE 调试版 | 60 | 20 | 60 个 Wait |
| 图片联动插件 | 29 | 20 | 29 个 Wait |

名称查询在稍后执行，少数线程已退出或无权查询；表中 Tokio 数是成功读取名称的结果。`Unknown` 等等待原因不能推导出线程具体职责。LUXE 还读取到 `luxe-metadata-0/1`，属于已有受限元数据池；输入法、WebView、系统 COM 等也会贡献线程，不能都归因于业务代码。

本地 Tauri 2.12.4 的 `async_runtime.rs` 默认创建 `TokioRuntime::new()`，两个项目入口均未设置自定义 runtime。Tokio 默认 worker 数按可用 CPU 数确定，本机即 20。锁文件中主程序 Tokio 为 1.52.3，插件为 1.53.1；WebView2 子进程线程由 Chromium 自行管理。

优化要分别约束 async worker、blocking worker、CPU 工作池及等待队列。`spawn(async ...)` 不等于创建操作系统线程，`spawn_blocking` 使用另一组线程。Tokio 的 blocking pool 默认上限为 512，不代表已经创建 512 个线程。线程栈的地址空间预留也不等于实际驻留或提交内存，不能把线程数乘默认栈大小当作内存节省量。

主程序的重计算已有 `spawn_blocking` 和受限 Rayon 池，可试验主程序 2–4 个 async worker、插件 1–2 个 async worker，并独立评估 blocking 上限。具体数值须通过混合负载和尾延迟确定；不能把所有任务硬塞入同一个小池，或把 runtime 提前 drop。

[图片命令](../../src-tauri/src/commands/image_cmds.rs) 已在 `spawn_blocking` 前等待信号量，限制 TOML 为 2、EXIF 为 1 等。相比之下，[C++ 命令](../../src-tauri/src/commands/cpp_cmds.rs) 多次直接 `spawn_blocking`，解析缓存再用 `parse_lock` 串行化；突发请求下可能有多个 blocking 线程等待同一锁。这里应评估锁外准入、相同文件解析请求合并，以及等待队列的条数和字节预算。此问题由代码结构推导，本轮没有压测证实线程爆增。

## 优化顺序与验收条件

| 优先级 | 建议 | 可验证的验收条件 |
| --- | --- | --- |
| P0 | 定位历史 Crashpad 生命周期残留 | 20 次正常打开/退出或重启后，当前用户/该应用 profile 的残留进程、线程和句柄不逐轮累计；异常退出单列结果 |
| P1 | 插件后台启动时不创建 WebView，仅保留 Rust stdio/Named Pipe 桥接；`view/open` 时按需创建状态窗口 | 冷启动后台同步时无插件 browser/renderer/GPU 组；窗口打开/关闭 20 次只出现预期单组；后台 ACK、宿主更新进度和升级交接正常 |
| P1 | 明确安装版、开发版、多实例行为 | 性能基准只运行所需实例；默认复用与显式多开分别验证；不无条件增加独立 profile 或共享跨应用 profile |
| P2 | 设置并测量 Tokio worker 与 blocking 预算 | 以线程名称确认 worker 数；导入、预览、排序、源码查询、更新并发时，峰值内存、队列长度和 P95 响应时间满足同数据基线 |
| P2 | 按可见状态管理 WebView 内存目标 | 隐藏后为 LOW、恢复后为 NORMAL；记录私有提交量、工作集、恢复时延及缺页，不能只报 RSS 下降 |
| P3 | 继续定位 renderer 对象和 IPC 峰值 | 切图/切页/卸载循环结束后，JS 堆、DOM、监听器和解码资源回到稳定区间；取消后不再提交后续批次 |

插件桥接、ACK、最新快照和更新状态已经保存在 Rust；[bridge.js](../../plugins/luxe-image-sync/native/ui/bridge.js) 能通过 `get_bridge_state` 恢复，这是按需创建 UI 可复用的现有入口。需处理主线程建窗、并发 `view/open` 去重、最后窗口关闭时后台进程继续运行，以及明确 `plugin/shutdown` 的有序退出。预计可避免纯后台启动时创建该组六个 WebView2 子进程；未实现或测量节省量。

[当前内存回收](../../src-tauri/src/memory_trim.rs) 为 LOW 后 1.5 秒恢复 NORMAL，且额外创建短期线程。这不是本次大量后台进程的来源，但长期隐藏窗口始终维持 LOW、恢复时再切 NORMAL，更符合官方使用建议。不能仅靠强制 trim 或频繁 GC 掩盖仍被引用的数据；LOW 也可能引入换页，须同时测恢复性能。

不可直接对 LUXE 主 WebView 无条件 `TrySuspend`：[图片联动服务](../../src/services/imageSyncService.ts) 的索引匹配、状态修改和 ACK 仍在 JavaScript 中处理，暂停脚本可能导致联动超时。应先迁移必要后台逻辑，或在收到远端消息时先恢复并确保接收器就绪。插件的纯 Rust 桥接与主程序的 JS 接收链路必须分别评估。

## 本轮验证与边界

- 只读采集：`Get-CimInstance Win32_Process`、`Get-Process`，按 PID/父 PID/创建时间和 WebView2 profile 分类；3 次约 12 秒采样。
- 线程与残留检查：Windows `GetThreadDescription`、`GetExitCodeProcess`；未附加调试器、暂停线程、读取业务内存或终止进程。
- 本地原始采样、线程说明及一次性脚本保存在 Git 忽略目录 `.tmp-process-audit/`；未把完整命令行、用户状态文件或采样 JSON 加入版本控制。
- 更新本报告、文档索引和经验账本；运行 `git diff --check`。本轮为诊断文档变更，不运行前端类型检查、应用构建或 Rust 测试。
- 未做主动切图/排序/导入负载、长时间趋势、退出循环、WebView 内部堆快照、GPU 显存或 ETW 调度分析；未实现上表优化，未提供已节省内存的承诺。

## 官方依据

- [Microsoft WebView2 进程模型](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/process-model)：不同职责、进程组与用户数据目录关系。
- [Microsoft WebView2 性能建议](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/performance)：非活动 WebView 的 LOW/NORMAL 与 TrySuspend/Resume。
- [ICoreWebView2_19](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/icorewebview2_19)：LOW 是尽力而为，脚本继续运行，可能换页；不应混用暂停与手工内存目标管理。
- [Tokio runtime Builder](https://docs.rs/tokio/latest/tokio/runtime/struct.Builder.html)：worker 数、独立 blocking 上限和保活。引用为当前文档，实际依赖版本以本项目两个 Cargo.lock 及本地源码为准。
