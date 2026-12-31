# 实现亮点与痛点账本

## 用途

每次完成修改后，记录已验证的可复用方案、实际遇到的根因和后续修改的闭坑条件；没有新经验时明确记录“无新增亮点或痛点”。本文不替代 .codex/rules/ 中的规范断言。新记录应包含日期、主题、亮点、痛点、闭坑和验证；每项写出具体路径、行为或命令。未运行的验证必须标为“未验证”。

快速定位：[按月经验导航](LESSONS_INDEX.md) · [当前架构](ARCHITECTURE.md) · [测试与仓库维护](MAINTENANCE.md) · [记录模板](#记录模板)。本页保留历史记录原貌，候选/计划/未验证项不自动升级为当前结论；新增日期记录后运行 `npm run docs:index` 同步导航。

### 2026-12-31：遥测使用单一总开关

- **亮点**：通用设置只保留一个遥测开关，设备厂商、型号、处理器名称和机器码直接放在表格里。前端 IPC 与 Rust 使用同一个布尔值控制采集和发送。
- **痛点**：首次运行与已有用户关闭需要区分。仅在设置文件不存在时默认开启，已有关闭记录继续生效。存储不可用时不发送。
- **闭坑**：关闭后收起表格，Rust 在硬件读取和事件构造前检查开关，且通过现有取消机制撤销仍可取消的在途请求。旧的两个上传开关在反序列化时忽略，下一次写入清除。
- **验证**：全量 Node 测试 940/940，定向 Node 测试 12/12，TypeScript 类型检查、Rust 格式检查、Windows 锁定离线 Cargo 元数据、文档索引检查与 Git 空白检查通过。默认开启及关闭后重启的 Windows 单元测试、桌面交互及实际 Aptabase 入库待产物验证。

### 2026-12-31：设备信息上传增加独立机器码授权

- **亮点**：遥测卡片在设备信息上传开启后提供独立的机器码开关。Rust 沿用原 Windows 发布者标识派生规则，表格显示已授权的本机机器码，Aptabase 使用可选的 `props.machineCode`。
- **痛点**：Aptabase MCP 实查最近 30 天仅有 1 条 Debug 启动事件，其自定义属性只有 `architecture`。Release 为 0，设备厂商、型号、处理器名称和机器码均未查询到。
- **闭坑**：旧配置默认没有机器码授权。关闭设备信息上传或总开关会清除该授权。原始 Windows 标识留在本机，派生码无需写入本地遥测偏好。日限额不因授权变更重置。
- **验证**：定向 Node 测试 12/12，TypeScript 类型检查、Rust 格式检查、Windows 锁定离线 Cargo 元数据、文档索引检查与 Git 空白检查通过。新增机器码的原生运行和 Aptabase 入库待新版产物验证。

### 2026-12-31：遥测上报表格与可选设备字段

- **亮点**：`TelemetrySettings.tsx` 使用一张双列表格展示事件和设备数据。Rust 的事件元数据同时用于预览和请求，设备信息上传走原有遥测偏好 IPC 和 Aptabase 事件入口。
- **痛点**：旧遥测开关只授权基本启动统计，升级后原有配置不能直接发送更细的硬件字段。可选字段在旧配置中默认关闭，同一 UTC 日已发送时沿用原日限额。
- **闭坑**：新增字段显式列出设备厂商、设备型号、处理器名称，并忽略空值。总开关关闭后清除设备信息授权，偏好变更通知在途请求取消。用户身份和机器码仍无读取入口。
- **验证**：全量 Node 测试 940/940、定向测试 12/12，TypeScript 类型检查、Rust 格式检查、锁定离线 Windows Cargo 元数据、文档索引检查和 Git 空白检查通过。Rust 单元测试、Windows 桌面布局和 Aptabase 接收新增属性待新版产物验收。

### 2026-12-31：统一 Aptabase 遥测文案

- **亮点与痛点**：无新增亮点或痛点。五种语言的遥测开关和上报范围说明统一使用 Aptabase 服务名称，功能文档同步。
- **闭坑**：用户文案通过五种语言的 JSON 更新，服务地址由原有遥测配置管理。
- **验证**：遥测设置定向测试 3/3，文档索引检查和 Git 空白检查通过。新版 Windows Debug 产物的五种语言资源与仓库一致。已在简体中文 WebView2 窗口的「设置 → 通用」滚动到遥测卡片，通过 Windows UI Automation 核对开关说明和开启后的上报范围说明均可见，均使用 Aptabase 服务名称。

### 2026-12-31：移除本机遥测标识并公开上报范围

- **亮点**：移除 Rust 遥测模块对 Windows 发布者设备标识的读取、机器码生成和 IPC 字段。开启遥测后，卡片直接显示事件白名单、隐私说明和本机数据范围，五种语言同步。
- **痛点**：本机机器码曾通过独立的 WinRT 标识链路生成，即使它从未进入 Aptabase 事件。Aptabase 仍按自己的隐私说明在网络接收时处理 IP 地址和 User-Agent，界面明确区分请求处理与 LUXE 的上报内容。
- **闭坑**：遥测事件保留每次生成的临时随机会话 ID，且发送白名单与本机完整型号采集分开。旧偏好记录继续兼容，过时字段在下一次保存时移除。
- **验证**：全量 Node 测试 940/940，定向 Node 测试 12/12，TypeScript 类型检查、Rust 格式检查、Windows 目标的锁定离线 Cargo 元数据、文档索引检查及 Git 空白检查通过。新版 WebView2 卡片和真实网络流量待产物验收。

### 2026-12-31：移除遥测虚拟用户名

- **亮点**：从遥测卡片、五种语言资源、IPC 与 Rust 偏好模型移除虚拟用户名，开启后仍可查看只读机器码。
- **痛点**：旧 DPAPI 文件可能含有用户名，继续兼容读取开关与上报记录，已移除字段随下一次写入清理。
- **闭坑**：Aptabase 日用户数以每日轮换标识计算。现有上报白名单保持本机机器码于本地，跨日设备去重需要独立的数据口径。
- **验证**：定向 Node 测试 12/12，TypeScript 类型检查、Rust 格式检查、文档索引检查与 Git 空白检查通过。Rust 单元测试和 Windows 桌面交互待产物验收。

### 2026-12-31：通用设置遥测卡片与上报字段预览

- **亮点**：`GeneralPanel.tsx` 将遥测放在通用设置末尾。单张卡片包含开关、本机设备信息、昵称编辑和 Debug 状态；`TelemetrySettings.tsx` 展开的预览与事件构造共用 Rust 的 `AnalyticsDevice` 采集入口。
- **痛点**：原设备信息和 MCP 操作分散在多个区块，关闭遥测后仍有设备信息占位。旧 IPC 状态在关闭时仍可返回已保存昵称，现由 Rust 在返回前按开关收起设备数据和 Debug 状态。
- **闭坑**：上报 JSON 对系统和硬件字段使用显式白名单。新增物理内存由 Windows API 读取，并在 Rust 转为 GiB 区间；设备型号、完整 CPU 名称、机器码和昵称只用于本机。关闭时不读取硬件预览。Aptabase MCP 查询留在 Codex 客户端和运维文档。
- **验证**：全量 `npm test` 940/940，定向 Node 测试 12/12，`npm run typecheck`、Rust `rustfmt --check`、锁定离线 Cargo 元数据、文档索引检查及 `git diff --check` 均通过。Rust 单元测试、Windows WebView2 实际布局和新版事件中的内存分档待产物验收。

### 2026-12-31：Aptabase MCP 实际查询验收

- **亮点**：以用户级 Codex Streamable HTTP 配置接入 Aptabase，使用 `stats:read` OAuth 授权。通过 Codex App Server 直调 `list_apps`、`get_metrics`、`get_breakdown` 和 `get_event_props`。
- **痛点**：Luxe 当前套餐拒绝 `period: "all"`，单次查询上限为 30 天。
- **闭坑**：Debug 查询显式传 `buildMode: "debug"`，用 `period: "30d"` 明确时间窗口。查询正式版显式传 `buildMode: "release"`。
- **验证**：`codex mcp get aptabase` 核对配置，App Server 返回 OAuth 已连接，`list_apps` 仅返回 Luxe。Debug 汇总、`app_started` 事件及其属性、Release 对照查询均成功。文档索引生成及检查、`git diff --check` 均通过。

### 2026-12-31：Aptabase 零部署遥测与 Debug 诊断

- **亮点**：`src-tauri/src/telemetry/mod.rs` 只向 Aptabase US 发送主动启用的匿名启动统计，Debug 与 Release 分别按 UTC 日去重。沿用 DPAPI 和独占句柄保存开关、昵称及上报记录。`TelemetrySettings.tsx` 依据 Rust 构建信息显示 Debug 诊断和 Aptabase MCP 的复制及授权入口。
- **痛点**：用户截图的顶部已统计 1 个事件，自定义图表仍在 Select Event；旧设置仅显示配置是否存在，无法区分网络失败、服务端拒绝和当日已发送。旧草稿的单日成功记录没有时间，迁移时沿用为 Debug 日限额。
- **闭坑**：刷新只调用 `telemetry_status`。HTTP 成功记录与控制台查询分别验收。机器码、昵称和完整型号只用于本机显示，MCP 汇总查询走 Aptabase OAuth。Windows 无法落盘时保留本进程的成功记录并显示相应状态。
- **验证**：定向 Node 测试 11/11，全量 `npm test` 939/939。`npm run typecheck`、锁定离线 Cargo 元数据、受影响 Rust 文件 `rustfmt --check` 与 `git diff --check` 通过。历史 Debug 收数来自用户截图。新版 Windows 安装包、WebView2 交互和真实 MCP OAuth 查询待验收。

### 2026-12-31：匿名遥测与第一方设备档案

- **亮点**：`TelemetrySettings.tsx` 接入通用设置，使用两个默认关闭的开关。Rust 通过 `telemetry/mod.rs` 控制发送，`telemetry/windows.rs` 派生只读机器码并用 DPAPI 保护当前 Windows 用户的配置。`services/device-registry/server.mjs` 提供 SQLite 登记、改名、查询和删除。
- **痛点**：Aptabase 的会话 ID 有长度限制，最终使用短随机会话 ID。LUXE 现有 `state.toml` 在可移植配置与用户目录之间回退，且应用允许多开，遥测同意状态与设备凭证改由当前 Windows 用户的受保护文件和独占句柄集中管理。
- **闭坑**：Aptabase 的事件字段白名单排除设备档案内容。第一方登记须经过一次性邀请码，更新和删除须验证设备凭证。撤回授权取消可取消请求，删除使用撤销记录拦截迟到的同一凭证写入。原始设备标识、本地 App Key 和档案管理凭证均有明确的存放边界。
- **验证**：`npm test` 最终 937/937，通过前一次复跑仅出现既有 TEMP Git 工作区身份保护测试波动，单独和全量重跑均通过。定向档案、架构与状态测试 21/21，`npm run typecheck`、锁定 Windows 目标依赖元数据、受影响 Rust 文件 `rustfmt --check`、`git diff --check` 及文档索引检查通过。档案 HTTP 验证使用本地 SQLite 与模拟设备。原生 Rust 用例、真实 Aptabase 收数、Windows 安装包重装及生产档案地址尚未验收。

### 2026-12-31：修复图表预算、迁移指纹与参数编号对比度

- **亮点**：`faceBvDrLayoutStyles.ts` 等价接收 15 个 Face BV/DR 布局与边框声明。`useNsProbabilityController.ts` 接收 NS 展开与折叠回调。`ChartMapMode.tsx` 和 `NsProbabilityCard.tsx` 的运行时 AST 分别收紧到 96,078 和 1,243。ISP7S 编号正文与下拉箭头的默认状态使用 `colorNeutralForeground1`，实际主题对比度为浅色 15.52∶1、深色 14.55∶1。
- **痛点**：此前 Face 圆角及图标样式增加了运行时节点，NS 按钮样式改变了两处迁移指纹。深色主题原品牌前景与编号背景的对比度为 3.08∶1。
- **闭坑**：`chart-shared-declarations.json` 保留原 69f03bd 指纹，两个经过审查的声明各记录新的精确指纹和变更原因。断言仍逐一校验 64 项及其唯一归属。编号对比度继续以 4.5∶1 为下限，并同时覆盖实际浅色、深色主题。
- **验证**：15 个迁出声明逐项与迁出前一致。5 个定向 Node 测试文件 136/136，全量 `npm test` 936/936。`npm run toolchain:check`、`npm run typecheck`、`npm run version:check`、`npm run docs:index`、`npm run docs:check` 与 `git diff --check` 通过。Windows Tauri 中的深浅主题视觉验收未执行。

### 2026-12-31：ISP7S 缩略图恢复与 CAE 单行底栏

- **亮点**：`ImageTableThumbnail.tsx` 沿用原条目弱引用缓存和缩略图 IPC，检测到失效地址后淘汰并重新读取。`CaeToneThdPage.tsx` 把统计与增益状态汇总到一个底栏，问号可悬浮查看或点击固定，复用 Fluent Popover 和五语言文案。Face Tuning 将当前可见子表的统计放入父卡底栏。
- **痛点**：不同 ISP 目录的扫描共用一套进程内临时缩略图目录，目录切换清理了文件，前端仍能命中长寿命图片条目的旧 URL。散点的空提示虽然隐藏了显示，仍有绝对定位盒和内边距，可能将数值区撑出额外的竖向滚动范围。
- **闭坑**：每次挂载遇到缩略图加载错误最多重读一次，重新生成到同一路径时加入新的请求标识，过期响应不得回填。将散点叠层及空提示限制在数值区，宽表继续支持横向滚动。详细说明和被截断的状态可通过问号查看，悬浮打开时保持原编辑焦点。
- **验证**：`npm run toolchain:check`、`npm run typecheck`、文档索引检查和 `git diff --check` 通过。7 个定向 Node 测试文件 79/79。Edge 无界面在深浅主题核对缩略图坏链恢复、散点开关前后滚动高度一致、单行状态及问号悬浮、固定和 Esc。全量 `npm test` 933/936，只有原 ISP6S AST 预算、NS 声明指纹及 ISP7S 参数文字对比度三项失败。Edge 使用模拟 IPC，实际 Windows Tauri 的目录切换和图片解码未验收。

### 2026-12-31：CAE 紧凑悬浮提示与 ISP6S 输入拦截排查

- **亮点**：`CaeScatter.tsx` 和 `isp7s.css` 将鼠标悬浮改为 `fd_th_tbl` 风格的单行坐标提示与散点描边。BV 与 B2D/B2M/M2D 数值复用 `formatComputedNumber`。重叠点继续显示序号，键盘浏览保留文件名与辅助线。
- **痛点**：原鼠标提示的文件名与辅助线遮挡表格。ISP6S 的「操作未完成」可由未获提交确认的输入触发，通知的关闭按钮只清除通知。`App.tsx` 的同步点击保护仍会拦截未标记的 ISP6S 标签和型号选择，真正取消需由对应输入格处理 Escape。旧数字格未提供 `aria-invalid` 标记，失焦后难以识别。截图无法确定具体字段或提交失败分支。
- **闭坑**：沿用当前表格可见区的提示边界与指针穿透，保留两类输入方式的信息差异。排查 ISP6S 导航前分别观察通知状态、输入缓冲状态及目标点击是否已到达导航回调。
- **验证**：`npm run toolchain:check`、`npm run typecheck`、6 个定向 Node 测试文件 73/73、文档索引和 `git diff --check` 通过。Edge 无界面用真实组件验证两种主题、窄表滚动后的单行坐标及提示边界、鼠标描边和键盘信息。实际输入与导航模块的探针复现关闭通知后继续拦截、重置对应输入后下一次点击放行。未用用户图库复现截图所在字段，也未执行 Windows Tauri 桌面验收。

### 2026-12-31：CAE 散点坐标轴、精确定位与键盘浏览

- **亮点**：`CaeScatter.tsx` 和 `isp7s.css` 在原表体叠层内绘制参考图的带箭头轴线与虚线网格，用空心、实心和双环区分普通、已选和当前图片。悬停提示展示辅助线、文件名、BV、第二轴值和重叠点序号。方向键按屏幕上的点位移动，窄表会水平滚动到目标点，Enter 或空格沿用现有选图入口。
- **痛点**：将绘图坐标与分组键一起取整会在宽表偏离实际格中心。按样本输入顺序移动焦点会跳向与方向键不符的点。提示以全表宽度限制时，窄表横向滚动后会被裁掉。
- **闭坑**：`caeStatistics.ts` 保留归组代表点的精确投影，量化仅用于分组键。点位、命中和辅助线共享 SVG 坐标，表体起点继续排除 BV 标题和 MaxGain。提示宽度取当前可见表段，轴线、辅助线和提示保持指针穿透；样本或轴改变时清除旧焦点。
- **验证**：`npm run toolchain:check`、`npm run typecheck`、`npm run docs:index`、`npm run docs:check` 和 `git diff --check` 通过。Edge 无界面用实际组件和 CSS 在深浅主题验证数值区四边对齐、虚线网格、空格命中、重叠点轮换及窄表键盘滚动和提示范围。全量 `npm test` 为 931/934，三项既有失败为 ISP6S AST 预算、NS 声明指纹及 ISP7S 参数 ID 和文件名对比度。Windows Tauri 真实图库与桌面焦点切换未验收。

### 2026-12-31：v0.2.21 发布准备

- **亮点**：从 `src-tauri/tauri.conf.json` 提升到 0.2.21，复用 `version:sync` 同步 npm/Cargo 清单和锁文件；`src/data/changelog.json` 用中文汇总相对 v0.2.20 的 ISP7S AE／Tone、CAE 图表、状态记忆和源码编辑保护改动。
- **痛点**：全量 Node 测试仍有三项既有失败（ISP6S AST 预算、NS 声明指纹、ISP7S 文字对比度）；未修改测试、阈值或发布流程来掩盖失败。
- **闭坑**：只由既有 Windows 发布工作流构建、签名并校验附件，不本地编译、不提交密钥及产物。源码版本、标签和发布说明必须一致；标签推送不等同于正式 Release 已发布。
- **验证**：`toolchain:check`、`version:sync`、`version:check`、`typecheck` 和发布子集 24/24 通过；全量 `npm test` 929/932；`releaseNotesFor('0.2.21')` 生成完整中文说明。`docs:index`、`docs:check` 和 `git diff --check` 纳入提交前检查。安装、桌面交互和真机更新未验证。

### 2026-12-30：CAE 散点叠加表体与 Face 双布局对齐

- **亮点**：`CaeThdTable.tsx` 把 `CaeScatter.tsx` 渲染到首个数值格内，SVG 绝对定位以 `tbody` 为基准，共用原横向滚动。田视图各子表独立用自己的轴，口视图只挂载当前 idx，并用列宽变量排除 MaxGain 与 BV 表头列；图表开关仍放在 Face Tuning 主标题栏。
- **痛点**：独立散点面板的尺寸和位置与表格轴无共同基准；直接覆盖整个表又会拦截格子编辑。改用绝对定位，不增加表格行；SVG 只让散点透明描边接收命中，其余位置让事件落回原单元格。有效表轴按格中心布置，空轴仍用样本实测范围并留边，避免把空轴当成实际参数。
- **闭坑**：不添加 Canvas、观察器或缓存；热力和散点仍共用已验证的同 AEDB 样本，各自的点击和 stale guard 保留；不改源文件、持久化或 ISP6S。测试口视图切换 idx、MaxGain、窄表滚动和非散点处命中，不仅验证 SVG 出现。
- **验证**：工具链、`typecheck`、`version:check`、`docs:index`、`docs:check` 与 `git diff --check` 通过。定向 Node **71/71**，全量 **929/932**，仅三个既有失败。Edge headless 使用实际 JSX/CSS 验证四个普通表和一个 MaxGain 表：横向滚动前后散点范围与有效矩阵四边对齐、点上命中而空处仍命中原单元格。未用 Windows Tauri 真实图库手动验收。

### 2026-12-30：Face Tuning 统计按钮集中与同组切图避免闪烁

- **亮点**：`CaeToneThdPage.tsx` 将 Face 四张子表的开关移至主标题栏，田模式批量写同一已持久化的 per-card map，混合状态首次点击统一开启；口模式只控制当前 idx；右键切换命中数也遵循同一范围。各子表标题只保留原结果。
- **痛点**：前一版切图 pending 时先把 `points` 置空，计数格退回参数输入、散点卸载，EXIF 完成又反向替换；普通表格重渲染也同步重算热力矩阵，即使轴和样本均不变。仅缓存 EXIF 读取不能解决这两类问题。
- **闭坑**：`useCaeStatistics.ts` 用当前批量结果中的已匹配路径验证 pending 当前图，只有数据集、修订、头编号和路径都有证据时保留图表对象；此时可用当前已验证坐标更新插值焦点，暂不接受再次选图。失败/跨组立即隔离；成员 Set 仅随当前有界样本快照生存，无跨组缓存。Memo 表格比较实际参与轴索引和当前编辑/选图回调，热力矩阵每表只按样本及轴 memo，不跳过权限变动；退化轴热力图仍不伪造，散点按实际坐标范围显示。
- **验证**：工具链、类型、版本、文档检查及 `git diff --check` 通过；八个定向 Node 文件 **98/98**，全量 **929/932**，仍仅已有 ISP6S AST 预算、NS 声明指纹及 ISP7S 文字对比度三失败。覆盖父栏范围、模式保留、同组 pending 样本引用、未知组拒绝、轴/样本改变才重算矩阵、编辑/保存与选图旧回调隔离。没有 Windows 桌面交互或 WebView2 绘制 trace，不把减少 React 渲染准备和重算声称为零 repaint。

### 2026-12-30：CAE 对齐 fd_th_tbl 命中统计与独立散点选图

- **亮点**：`caeStatistics.ts` 将最近单节点分箱替换为 `fd_th_tbl` 的插值角格计数，二分定位且只预排序一次。`CaeThdTable.tsx` 用共用主题变量的对数色阶，支持右键图标切换命中数/参数值；命中数格可选图或右键跳源码。无需为每格长期保存一份图片路径集合，按点击时的相同轴规则求路径。
- **亮点**：`CaeScatter.tsx` 保持在各表下方，按原轴位置绘制独立 SVG，点击/键盘调用已有左侧选择与定位，Ctrl/⌘ 可追加或取消，重叠标记可重复点击轮换；保留原图路径并回显当前/已选点，不另建图片选择状态。用现有输入屏障，换源后拒绝迟到选图。
- **痛点**：上一版本把样本压到一个最近格，导致真实位于 BV 与第二轴节点之间的图没有给其他参与角格计数；伪元素命中数也可能与编辑值重叠。旧 SVG 只留下绘制路径，已经无法把点映射回图片；必须在同 AEDB 的采样步骤保留路径身份。
- **闭坑**：沿用同 AEDB 校验、分块及过期请求隔离。选图等待 EXIF 时隐藏当前统计，只借用同已验证编号/数据集/修订的一份快照；确认仍属同组不重复读取整目录。命中计数不是样本总数：区间内一张图可参与四个格。按期望区分图表与编辑态；不修改 ISP6S、不写客户参数，不新增 Rust/IPC。
- **验证**：`toolchain:check`、`typecheck`、`version:check`、`docs:index`、`docs:check` 和 `git diff --check` 通过；定向 Node 93/93，完整 `npm test` 927/930，仅三项既有失败。覆盖真实组件点击命中格和散点坐标转发路径、Ctrl 多选参数、右键恢复带色参数值、AEDB 变化后拒旧、插值四角、精确/越界单节点、重叠点身份及同组读取复用；未做 Windows 桌面实测或本地 Tauri 编译。

### 2026-12-30：ISP7S 控件状态恢复与 CAE 同 AEDB 图表

- **亮点**：`ImagePane.tsx`、`Isp7sAeVisual.tsx`、`ToneTncChartMap.tsx` 等把 Tone 一级/二级标签、源码/图表模式、详情/EXIF 模块、工作区隐藏侧、CAE 排列和 Face 单表选择接回现有 `isp7s_ae_visual` TOML 保存和关闭刷新链路；每卡用 `CAE.*` 保留两个统计开关，不共享 ISP6S 状态，不持久化任何图片样本。
- **亮点**：`caeStatistics.ts`、`useCaeStatistics.ts` 为 CAE 四张 Tone 表与四张 Face 表提供同一批次的 AEDB 样本。复用原 TOML 字段 IPC，每批最多 512 条去重路径；热力图按最近 BV/第二轴节点计数，散点图使用真实坐标并合并重叠像素标记。原插值、编辑、源码跳转不变。
- **痛点**：Tone 原本在重新进入时主动重置选中项，CAE 图表按钮为禁用占位。选图后 EXIF 加载、手动选头或自动 AEDB 匹配都可能暂时出现参数头与图片 ID 不一致；此时不能拿当前头或上张图的统计代替。
- **闭坑**：当前图、当前头、样本必须满足同一合法 AEDB（含 0）；无效或缺失字段不补零。数据集、元数据修订或 AEDB 变动即隔离旧结果，在途批次不承诺物理取消；只持有当前组的三个有效坐标数组，未开启图表不发起统计。旧 TOML 无新字段时走原界面默认值，保存仍用原队列；聚合曲线和测试统计不等于桌面性能实测。
- **验证**：Node/npm 锁定工具链下 `toolchain:check`、`typecheck`、`version:check`、`docs:index`、`docs:check`、`git diff --check` 与两 Rust 文件 `rustfmt --check --edition 2021` 通过。7 个定向 `node --test` 文件 **93/93**，全量 `npm test` **927/930**，仅已有 ISP6S AST 预算、NS 声明指纹、ISP7S 文字对比度失败。新增测例覆盖状态恢复、图表双开共享只读样本、不同/无效 ID、编号 0、批次去重及旧结果取消；新增 Rust TOML 往返用例待 CI 执行。未做本地 Rust/Tauri 编译或 Windows 桌面重启、深浅主题及真实图库验收。

### 2026-12-30：ISP7S Tone TNC 子标签移至同一行右侧

- **亮点**：`ToneGroupTabs.tsx` 允许在主标签组后接子标签组；`ToneTncChartMap.tsx` 将原本独立一行的 Fluent GTM/BCE 标签放到 TNC 右侧，给内容区腾出一行空间，继续沿用原主题和窄栏横向滚动容器。
- **痛点**：主组和子组共用视觉行，但不能把两个 tablist 嵌套；保留独立键盘语义及 GTM/BCE 的标签与面板关联。
- **闭坑**：仅 TNC 图表映射显示子标签，不改变默认 GTM、GTM/BCE 正文、LTM 或源码编辑及参数文件映射；不新增 IPC 或持久化。
- **验证**：`typecheck` 和 Tone/LTM/工作区定向 `node --test` 24/24 通过，覆盖同一行结构、子标签切换及源码模式不显示子标签；`docs:index`、`docs:check`、`git diff --check` 通过。未重跑全量测试，未在 Windows 桌面实测窄栏或键盘，不编译 Tauri。

### 2026-12-30：ISP7S Tone TNC 的 GTM / BCE 子标签

- **亮点**：`ImagePane.tsx` 将 TNC 图表占位替换为 `ToneTncChartMap.tsx`，使用 Fluent TabList、语义主题令牌和可访问的 panel 关联。默认 GTM；BCE 保留独立占位。GTM 四条说明覆盖 TNC 组成、版本、作用和统计来源，五语言齐全。
- **痛点**：参考图区分 TNC 的 Tone/Color 与 Tone 下的 GTM/BCE；不能把 GTM/BCE 当成新的参数目录，也不能把 ISP7S 的 CAE 亮度统计描述为 GTM 独立采集。
- **闭坑**：子标签不切换 TNC 参数文件、不触发读取或改动草稿，不改变 LTM、TNC 源码映射及持久化契约。旧通用图表占位文案在 BCE 继续共用。
- **验证**：`toolchain:check`、`typecheck`、`version:check`、`docs:index`、`docs:check` 和 `git diff --check` 通过；Tone/LTM/工作区定向测试 24/24，完整 `npm test` 924/927，仍仅三项已知失败（ISP6S AST 预算、NS 声明指纹、ISP7S 文字对比度）。未在 Windows 桌面端实测主题、鼠标或键盘互动；未本地编译 Tauri。

### 2026-12-30：ISP7S Tone LTM 随分割器宽度紧凑换行

- **亮点**：`ToneLtmChartMap.tsx` 和 `isp7s.css` 移除 LTM 三组固定最小宽度表格的横向滚动层，改用 `isp7s-ltm` 命名容器查询。宽栏保留左列参数名，变窄后依次切为参数名上置、14 格 / 7 格 / 自动列数；每格同时携带自己的 LV 标签和同一编辑控件，纯 CSS 重排不新增尺寸观察器、不重挂载输入。两张 LV 表标题在先，Raw Clip 既有提示移到标题栏右端，可跟随窄栏换行。
- **痛点**：原 `minWidth: 1060` 在源码卡片仍有可用空间时就产生三个独立滚动条。极窄自动列数还受垂直滚动条占宽影响：最初 Edge 夹具把 345px 的理想列数写成 6，实际可用宽度只容纳 5，后改为检查可用宽度递减时正确换行，而非写死自动列数。
- **闭坑**：根据分割器后的源码卡片宽度判断，不能用全窗媒体查询；确保 LV 标签和输入用同一个格且按原顺序换行。保持 `useToneLtmSource`、解析、输入 ACK、保存、主题颜色及插值不变；不通过 `overflow-x:hidden` 掩盖布局溢出。
- **验证**：`toolchain:check`、`typecheck`、`version:check`、`docs:index`、`docs:check` 和 `git diff --check` 通过。三套定向 `node --test` **23/23**；全量 `npm test` **923/926**，仅已有 ISP6S AST 预算、NS 声明指纹、ISP7S 文字对比度三项失败。Edge headless 用实际 LTM JSX/CSS 与合成字段逐次调整同一个容器到 1050、980、800、650、405、345、230px，实测 14/14/14/7/7/5/3 列、无水平溢出、已有焦点仍在原输入、标题顺序与 Raw Clip 提示右对齐正确；不是 Tauri 桌面验收，未实拖分割器、未做深浅主题截图或 Rust/Tauri 编译。

### 2026-12-30：ISP7S Tone LTM 可编辑字段与 EXIF 插值

- **亮点**：`ToneLtmChartMap.tsx` 复用数字输入、标准保存图标与当前 `useSourceDraft`。`useToneLtmSource.ts` 只保留当前来源的一份有界字段快照（至多 59 个映射字段），使用原有数字投影／UTF-8 定位校验；Enter/失焦写同一草稿，保存走现有输入 ACK、编码、磁盘冲突和写入队列。已证明只变独立数值时不额外查询，不因临时句柄未就绪卸载输入。
- **亮点**：版本对照和两个 LV 插值复用 `ImagePane` 已接入的选图 TOML，无额外 EXIF 读取。版本不同同时标色和文字提示；各 LV 表按 `SW_LTM_lv/10` 分别插值并标出参与列，整数只取一格，越界钳制，缺节点不补零。保持 Fluent 深浅主题与原布局，未改 TNC。
- **痛点**：图中选择变化期间原 TOML 可能暂留上一张图；必须用 `imageDataPending` 抑制旧版本差异、旧 LV 结果和命中列。重复数值不能靠字符串查找，同一源码行里先提交另一个输入还会移动目标列。右键先走共享屏障，完成 ACK 后以当前文本按字节重新定位并检查导入、会话、组件与跳转代次。真实头只读核对过字段，不写客户文件。
- **闭坑**：快路径必须使用已有 `sameNumericSourceStructure` 全文结构证明；注释/声明或形状变化等要等待当前解析句柄，旧结果不可写入。等宽参数格只接受明确的十进制整数，避免 `08` 等意外 C 八进制拼写；非法编辑不允许跳转或保存。新模块复用 `chartNumberCell` 后，两个独立 CAE 入口测试需补既有 i18n 单例端口 mock；只补端口，未放宽任何 CAE 行为断言。
- **验证**：固定 Node 24.15.0/npm 11.12.1 的 `toolchain:check`、`typecheck`、`version:check`、`docs:index`、`docs:check` 和 `git diff --check`；Tone/LTM、CAE、源码同步五个文件定向 `node --test` **72/72**。全量 `npm test` **922/925**，仅已知 ISP6S AST 预算、NS 声明指纹与 ISP7S 文字对比度三项失败。新增回归执行实际图表/输入/保存图标和 canonical store，覆盖输入未失焦直接保存、非法值阻止跳转、同一行重复数值的 UTF-8 选中、排队跳转换源拒绝、两个插值独立与按已提交编辑重算。未跑 Rust/Tauri 编译，也未在 Windows WebView2 实测鼠标、主题、实际源码选区或真实落盘。

### 2026-12-30：ISP7S Tone LTM 图表映射

- **亮点**：`ToneLtmChartMap.tsx` 只在 Tone/LTM 图表模式挂载，沿用 `ImagePane` 的滚动生命周期和 `useSourceDraft` 已有的磁盘路径／草稿句柄，一次 typed IPC 查询 `[3]`。`ltmParameters.ts` 将返回的字段投影成 3 个标量和 4 行、每行 14 格的固定视图；按实际下标填值，保留 `0` 和缺位，不留全量解析树、不缓存多个文件。参数区采用 Fluent 中性主题令牌及项目等宽字体，LV0–LV13 表头与值共用列宽，窄栏可横向滚动；TNC 与源码编辑不变。
- **痛点**：需求中的三个 `[3][]` 没有子索引。本地真实 LTM20 头文件的字段顺序确认 `use_predicted_ct`、`predicted_wb_gain`、`predicted_wb_gain_lv` 分别对应 `[3][6].0`、`[3][7].0`、`[3][8]`；同一头的较早区块也能出现同名字段，不能全文按名称搜值。截图仅用于布局，版本和数组不作默认值，LV7/8 不写死业务高亮。
- **闭坑**：数组索引不能依赖 IPC 到达顺序或源码是否换行；匹配精确叶子路径。文件、导入、会话、解析版本改变时立刻隐藏旧值，异步 cleanup 拒绝迟到结果，不宣称物理取消 native IPC。未选择、读取失败与无映射值有单独提示，新增文案覆盖五种语言。不增加原生命令、权限、依赖、文件写入或持久化配置。
- **验证**：Node 24.15.0 / npm 11.12.1（显式 `node …/npm-cli.js`，PATH 中原启动器会落到 Node 24.14.1）；`toolchain:check`、`typecheck`、`version:check` 和 `git diff --check` 通过。LTM / Tone 定向 `node --test` 12/12 通过；全量 `npm test` 917/920，通过的用例包含字段顺序、占位、零值、单次 IPC、过期请求、草稿句柄、空和失败状态、页面接线和语言资源，剩余仍为既有 ISP6S AST 预算、NS 声明指纹、ISP7S 文字对比度三项。未运行 Rust/Tauri 编译、未在 Windows WebView2 验收深浅色、窄栏横向滚动或真实导入界面。

### 2026-12-30：非法输入持久提示与导航非模态反馈

- **亮点**：`sourceTransitions.ts` 将输入拒绝从原生message改为统一 `reportSourceBlocked`；新增单槽瞬态 `sourceFeedbackStore` 及App叶子 `SourceInputNotice`，复用原Toast duration=0/可关闭，不抢焦点、不自动一闪消失。composition、invalid_input、settling和changed_during_flush分别五语言呈现；原dirty退出confirm仍保留，关闭提示不修改input epoch/输入/文档或授权跳转。错误notice带ID回执，旧关闭/旧动作不能清新消息；I/O/恢复路径不被普通输入提示覆盖，成功保存只消费自己发布的反馈回执。
- **亮点**：`ParaCheckMode.tsx` 拆分loadError与actionError，参数解析成功不再清保存错误，也不因保存失败触发numericSnapshot失效/重读。pending/error按配置字段登记，多格非法时一格修正不隐藏另一格。非法数字在输入格显示语义红色边框、aria-invalid、完整title和详情字段说明；修正并ACK、返回已接受值后确认或Esc取消才解除。bcompare save有request/文件/import/session隔离、重复点击保护，旧catch/finally不能改新文件状态。CAE格/共享Save、源码Save/SaveAs接同一非模态入口，后两者有自有反馈回执和异步卸载/来源保护。
- **痛点**：截图“保存只闪一下”根因是load成功回调把与Save共用的error清掉；而右键源码调用导航服务的原生message，两条错误呈现链完全不同。全局capture先同步检查会把合法ACK等待也当拒绝，故只给实际自带异步barrier的SideNav/ISP7S导航、模式/详情/编号标签标记barrier；只读复制/区域滚动/提示关闭标记passive，不整体取消保护。背景图片同步仍返回local-selection且零状态变更，但不主动覆盖本地提示。已选标签不重复导航。
- **闭坑**：`inputBuffers` 只增加只读settling分类和完成事件，不改原ACK/epoch/冻结投影/Save接纳；仅全部输入settled才自动清输入类反馈。completion subscriber随App通知和可见详情卸载清理，不用timer/poll；数字格失败时取原i18n单例文案，不给每个格新增语言订阅。Toast默认临时模式补清主timer+fade timer，persistent模式无自动timer。单槽只存一条message，不保留字段值/文档/history或写TOML；新字段提示不能掩掉既有recovery paths。语言契约和五资源已核对，不改语言顺序/schema。
- **验证**：保留起始全部前轮未提交/未跟踪内容，本轮未改Rust/IPC/capability、依赖、客户参数和持久化schema。正确Node24.15.0/npm11.12.1入口typecheck/toolchain、version:check、docs:index/docs:check及git diff --check通过。input/shared-parser、feedback、navigation/lifecycle、bcompare/CAE/NS/Tone/外改、canonical/session/readers/save/exit/budget/recovery/copy及image-sync共22文件 **248/248通过**。新增真实hook/store/parse/save适配回归：合法一格已提交待解析+另一格中文非法→Save零写入/持久字段错误→parser完成仍保留→右键原格及另一格均无native dialog/跳转→修正Enter、恢复原值或Esc后清理→两格非法分别取消不互相隐藏；旧Save失败不能结束新文件Save。非模态UI/Toast全模块覆盖duration=0/关闭/无抢焦点代码、订阅清理/多输入、旧ID、新旧错误及成功重试回执、真实dirty confirm、恢复诊断优先级、五语言实际i18next插值。
- **痛点/测试闭坑**：首次扩大回归中UI依赖新增i18n单例使部分历史端口仅mock react-i18next而模块加载失败；补齐原平台翻译端口、保留真实reporter/store，不mock校验/反馈业务。最终完整 `npm test` **915/918通过**，仍仅既有ISP6S AST预算、NS声明指纹、ISP7S文字对比度三失败。外部联动原“必须弹输入消息”的断言改为明确零native/零notice且仍拒绝变更；不是放宽安全ACK。完整套件中既有ISP6S AST预算、NS声明指纹、ISP7S颜色对比度问题继续单列，不改预算/fixture/CSS消除它们。
- **未验证**：未本地Cargo/Tauri/前端build或CI、真实Windows WebView/原生退出confirm/读屏/输入法/Toast遮挡及截图验收；不把React/native端口适配当桌面已验。本轮无CPU/内存/paint实测，未提交/推送。

### 2026-12-30：参数同步保留界面与数字快路径

- **亮点**：`ImagePane.tsx` 的ISP7S图表key不再包含loadVersion，只绑定file/session；`ParamMapMode.tsx` 将高亮能力刷新和用户navigation分开，范围相同复用原数组，能力换代不增加jumpKey；`SourceCodeView.tsx` 仅在明确跳转或file/session变化时focus/select/scroll，路径元数据仍跟随version。数值更改不会被当作整张图表或源码面板重新打开，不改变不同文件/真实新session的隔离。
- **亮点**：`paraCheckSource.ts` 复用原三文本行索引，扩展跨行/跨注释的token邻接字符，不复制一份mask正文或建新cache；完整结构相同时才允许独立赋值/初始化数字变化，拒绝宏/预处理及续行、尺寸/designator、表达式、注释/字符串、非法数字或结构变化。bcompare的 `projectParaCheckFields` 核对原value并重算当前UTF-8列，CAE八表/两增益列沿原来源/尺寸/字段证明直接更新值、dirty和插值，skip重复字段IPC，仍带新版回调并拒旧。
- **适用边界**：数字投影必须保留原参数解析语义，完整语法/维度/来源变化仍走真实解析，不以value-only名义跨文件沿用字段；不把old snapshot当成当前native能力，也不自动覆盖dirty输入。
- **痛点**：过去external refresh推进loadVersion会改变ChartMap/ToneChartMap key、重置子树；源码的loadVersion effect和每次能力查询自动jumpKey还会重放旧跳转。CAE虽有dirty期数字投影，得到新handle/保存canonical后仍重发42项字段读取，bcompare每版还拉整份ParseResult，导致多轮loading/状态更新。只加忽略callback的memo会让旧revision回调继续存在，因此没有用这种方式伪造“不重绘”；必要React协调/局部paint仍存在。
- **闭坑**：数字快路径必须验证整个源，不只目标字段周围；同时保持计数、shape、无效/空数据、macro失败、快速换源/过期结果测试。生成头常为每行一个数字，邻接token必须跨行并跳过注释，不能只看同一行前字符。首轮完整测试新增7项读取/empty/loading失败，根因是effect新依赖snapshot.error的undefined→null变化触发重复读取；改为依赖实际reuseProjection布尔决策，未提高调用预算、未放宽旧断言。数值fast path仍持每hook原单个来源快照引用，直到结构重解析/换文件/卸载，不积累多版本集合；UI来源与行索引并不都在document store逻辑64MiB计数内，内存限制/未测边界已写入MEMORY_RECOVERY。
- **验证**：保留起始全部既有未提交/未跟踪改动，本轮无Rust/IPC/capability/依赖/TOML/翻译/CSS及客户参数改动。Node24.15.0/npm11.12.1显式入口typecheck/toolchain、version:check、docs:index/docs:check及git diff --check通过；共享parser、bcompare-save、source-sync、bright-tone、cae-editing、max-tone-gain、external-refresh、Tone、详情与document安全链16文件 **183/183通过**。新增完整hook/store/actual probe/native端口适配证明：初始42项字段查询和1次比较解析在本地改格/保存/外部改格后均不增加；所有编辑单元格type/key不变，CAE只有指定一格value变化、bcompare指定值替换、输入焦点state保留。另验证UTF-8扩位、跨行生成式值、保守fallback、图表key、源码textarea文本与scroll/focus调用不重复、显式新跳转仍生效。结构/宏变化不以数字快路径跳过真实解析。最终完整 `npm test` **905/908通过**，剩余仍为原ISP6S AST预算、NS声明指纹及ISP7S文字对比度三失败，未改预算/fixture/CSS来绕过。
- **未验证**：未做Tauri/Rust/前端build或CI、真实Windows WebView绘制trace/DOM节点计数/鼠标光标选区/滚动/字体截图验收；没有宣称零React render、零paint、实测FPS/CPU或heap改进。回归是完整生产模块加窄React/native/DOM端口适配，不等同真实桌面已验；未提交/推送。

### 2026-12-30：bcompare 保存 ACK 与 CAE 共享解析修复

- **亮点**：`ParaCheckMode.tsx` 在同文件/import/session的parser等待期用既有数字token定位派生只读显示，编辑/patch仍要求精确revision；`ParameterCell` 的权威值和已提交输入不被临时不可编辑/破折号覆盖，等待新投影时保留ACK。非法/IME输入仍pending，readOnly变化不能静默授权保存；Esc回到上一权威值，避免把占位值留到下一有效投影。dirty包含整个共享草稿，parser等待期仍可保存已接受编辑。
- **亮点**：新增纯调度 `features/source/sharedSourceParser.ts`，`useSourceDraft.ts` 复用同一canonical path/sessionId/version的immutable handle；一个全局worker进入原Rust单槽admission，最多32个leased/in-flight条目，排队只借用原snapshot reservation保护的文本，不复制正文/dirty/history或添加无reader完成cache。最后owner才释放handle；queued取消不invoke，在途取消等真实settle并停busy retry，同key新挂载不能采用旧结果。普通Save/SaveAs、输入epoch、write fence和磁盘token核心不改。
- **痛点**：前轮独立AE bcompare reader与CAE各自使用 `latestSourceParser`，同一dirty版本会发两次全文parse，竞争Rust原单任务入口，busy重试耗尽可变成CAE sourceLoadError。另一条独立竞态是Save flush先成功patch草稿、React先渲染新revision但parser未回：原比较值变`—`，value effect在Promise ACK结算前改掉inputRef，`createSourceInputBuffer` 因提交值被改判false，Save报input_pending；不是应通过关闭磁盘conflict保护解决的问题。
- **闭坑**：先在旧代码加回归，两文件 **23/25通过**，新两项按预期失败：同版本native调用数2≠1；保存pending帧输入`—`≠已提交数字。共享lease之后纠正canonical测试适配的useCallback：原stub每次返回新函数，不符合React依赖稳定性，会人为cleanup并释放handle；改为真实依赖memo，不放宽任何handle生存断言。copy边界测试仍逐字比对完整canonical加载、patch/Save/SaveAs/history与sourceOperation正文；仅将本轮明确改动的parse owner交给新完整模块测试，不改fixture或保护预算。
- **验证**：Node24.15.0/npm11.12.1显式入口的toolchain:check/typecheck/version:check、docs:index/docs:check及git diff --check通过（仅LF/CRLF提示）；共享parser、完整bcompare-save、外部刷新、Tone、详情连续性及document canonical/session/readers/operation-exit/budget/recovery/copy-boundary共12文件 **113/113通过**。完整 `npm test` **898/901通过**，仍仅既有ISP6S AST预算、NS声明指纹、ISP7S文字对比度三失败，未修改这些受保护实现/fixture/CSS。新合成集成回归执行完整hook/store/bcompare/CAE八表和typed native端口：FLOW/METER连续Enter/Save、输入后直接Save、每dirty版本只一次native调用、每次保存八表仍可读、token顺序及handle精确释放；共享factory另覆盖不同文档串行、queued取消、最后owner/同key remount、失败恢复、32项预算和busy重试取消。非法/IME在pending帧继续阻止保存、Esc后新投影恢复也有回归。
- **未验证**：本轮未改Rust/IPC/capability/schema/依赖/语言资源，保留此前所有未提交/未跟踪改动，未写客户参数；未运行Cargo/Tauri/前端build、CI或真实Windows WebView鼠标/IME/文件落盘/外部编辑器交互验收，未提供修改后桌面截图或实测CPU/内存数字。集成测试的React调度和native端口适配不等于桌面已验，未提交/推送。

### 2026-12-30：bcompare 固定 AE 来源与当前头文件外部刷新

- **亮点**：`MtkView.tsx` 在 AE/Tone 都保持 AE 目录可用；`Isp7sAeVisual.tsx` 为 Tone 中的 bcompare 按当前图片精确 AEDB 匹配 AE 头（含0），AE页保留其手选来源。新增 `ImagePane/AeParameterCompare.tsx` 独立调用原 `useSourceDraft`，同一 canonical 文档仍只在原store持正文/dirty/history，不借用右侧LTM/TNC的binding。切组不改变比较path/revision；无匹配不以Tone或其他ID代替。bcompare右键通过原输入屏障显式回AE源码并携带字段selection，新请求有一次性ACK，旧图片/旧目标回调拒绝。
- **亮点**：新增 `services/headerFileRefresh.ts`，`useSourceDraft.ts` 在成功加载的.h会话上注册去重reader；一个serial loop可见时每轮结束1500ms检查，focus/visibility恢复唤醒，只监测当前打开会话而不全目录预读。新增typed `refresh_document_file(diskToken)` / lib注册，Rust `DocumentFiles::refresh` 用原16MiB bounded_read精确比较baseline字节，未变返回null不生lease，变化才用原解码/预算产生快照。原open的解码/lease正文仅抽为open_bytes，save/copy/recovery核心不变；capability无需扩权。store新增按旧session引用接纳的refresh，保留importRevision、推进version/loadVersion，旧baseline由原回收入口退休。
- **痛点**：原bcompare从ImagePane接收当前文件binding，Tone切组将AE字段路径错误应用于Tone布局；必须分开显示来源及编辑/保存身份。原文档只在importRevision/路径变化时读盘，磁盘parser缓存也可能对相同大小修改保留旧内容；现在仅在确实变化时清parser缓存、再复核资格并发布。后台读取本身不能保证外部工具已完成整次保存，也不能物理取消；缺失/锁定/编码失败保留原文档并允许后续重试，不自动合并dirty草稿。
- **闭坑**：刷新前后同时核对reader集合代次、原session引用、输入epoch/IME/待提交输入和全局write fence，dirty或保存期间不覆盖；新快照未采纳必释放token，snapshot reservation跟随invoke真实生命周期。别名共享探测，不以mtime/文件长度代替字节正确性，canonical目标改变拒绝。新Rust TEMP测试覆盖同大小外改、无变化无额外lease、旧token保存冲突、缺失/非法UTF16/超限/重建；由CI执行。外部刷新只作用于原源码文档入口已打开的.h，不为目录里所有未显示头文件创建常驻文档或后台全文解析。
- **验证**：保留开始时上一轮Tone全部未提交/未跟踪改动，未改客户参数/依赖/持久化schema/翻译。Node24.15.0与npm11.12.1显式入口；`typecheck`、`toolchain:check`、`version:check`、`docs:index`/`docs:check`及 `git diff --check`通过；当前两Rust文件 `rustfmt --check --edition 2021`通过，lib仅加一行注册且原startup/exit静态回归通过。外部刷新、Tone、详情连续性、canonical、文档session/readers/operation-exit/budget/recovery/copy-boundary十文件 `node --test` **102/102通过**；完整npm测试 **887/890通过**，仍仅原ISP6S AST预算、NS声明指纹与ISP7S文字对比度三失败，不提高预算或重生fixture。共享刷新测试覆盖真实hook/typed IPC/store/AE比较reader无切页联动、去重/顺序、pending/dirty/IME/save/迟到/unmount/重新挂载/隐藏恢复、错误恢复和token清理。
- **痛点/测试闭坑**：新增公共hook依赖使历史单文件转译器无法解析@导入，首轮全量出现大量加载失败；将三处测试加载适配改为对useSourceDraft跟随真实模块依赖，保留原native/React/store端口，不mock刷新业务，旧行为回归恢复。原整文件不变断言同步为仅精确剔除本轮新增refresh入口/reader及open_bytes提取壳，再对余下完整save/copy/启动代码与原fixture逐字比较；fixtures不改，新增行为另做真实模块/原生测试，不能把静态相同声称成Rust执行。
- **未验证**：未本地Cargo/Tauri/前端build或CI执行，未用Windows安装包/外部编辑器完成实际刷新、光标/IME、保存落盘与截图验收；无性能实测。LTM/TNC图表仍按前轮要求占位。未提交或推送。

### 2026-12-30：Tone LTM/TNC 与 AE 保持同一图片详情工作区

- **亮点**：`MtkView.tsx` 的 AE/Tone 同用 `Isp7sAeVisual key="ISP7S|0"`、`tabIdx=0` 及同一图片导入回调/索引，新增 `tonePage` 只切右侧源模式，不启用历史 `toneMode` 的表列或布局。图片列表/详情组件、当前行、搜索/详情标签、分栏及 EXIF dataset scope 保留。新增 `ImagePane/ToneGroupTabs.tsx` 仅显示 LTM/TNC，每次进入 Tone 默认 LTM/图表占位，保留原源码模式与 canonical 文档/undo/编码/保存屏障。`useToneParameterDirectory.ts` 复用有界 loader、窄 AEDB 读取及 `useImageAeParamMatch`，只持当前组清单/选择，不覆盖 AE 编号、不增加完成cache或持久schema；项目根复用原 ae_directory 及写入队列。
- **亮点**：`isp7s_ae_directory.rs` 将原 scanner 有限参数化，`scan_isp7s_ae_directory` 新增可选 group=ltm/tnc，缺省仍 AE；lib 注册/capability 不变。分别扫描 tone/cstruct/tone_groupltm_Param、tone_grouptnc_Param，匹配所属组编号头；两组只按metadata确认 tone/ParameterDB_tone.db（根目录同名回退），不读DB正文。共享原文件数/字节预算、严格解码、canonical边界，原生同一semaphore串行，前端每hook仍active+latest。`isp7s_fragment.rs` 只增加两种已知文件名+组标记的裸初始化片段适配，保留真实行/UTF-8列及组名；新增3项Rust测试覆盖两组目录/DB/编号0/重复/缺失/限额和片段坐标，待CI执行。
- **痛点**：真实Tone头与AE一样不是完整C声明；只复用AE页面会匹配到文件却读不到字段，必须同时扩展窄片段适配。直接把toneMode=true会切换旧Tone.cpp/CA-LTM布局及图片列，不满足左侧不变，故保留同一工作区分支。进入Tone从TNC重置LTM时，旧effect可能已通过异步输入屏障；测试发现会启动一次过时TNC扫描，现于真正load前再次验证request/tab/root。原try_acquire会让AE/Tone过渡时的合法扫描互报busy，改为同semaphore await串行；不声称能物理abort已开始IO。
- **闭坑**：Tone中换根必须立即隐藏旧AE清单、拒绝captured旧选择；`useAeParameterDirectory.ts` 按当前持久root过滤可见catalogue并在扫描发布/选择前复核live store。两Tone组不能共享旧headers/猜测最小ID，扫描后先保持空选择再由当前图片AEDB匹配；无匹配显示明确状态，合法0不丢弃。所有模式/组/文件跳转仍经过原source barrier，旧请求/卸载/StrictMode replay不能回填新目录。根栏AE/Tone均启用对齐/选择/拖拽，Pline仍占位。更新历史AE-only根栏断言；CSS隔离回归只精确接受已有 `.fui-Tooltip__content.isp7s-param-path-tooltip` 本地限定选择器，不允许全局Fluent覆盖。
- **验证**：起始 `git status --short` 为空，Node24.15.0；只读核对用户目录下两种401头前14行和DB名称，未复制用户参数到仓库、未写客户文件。`npm run typecheck`通过；三受影响Rust文件 `rustfmt --check --edition 2021`通过。`node --test` 运行 tone-workspace、ae-directory、parameter-files、parameter-path、param-id-page、workspace、image-param-fast、details-continuity 八文件 **52/52通过**，覆盖真实hook/typed IPC/JSX、默认/再次进入LTM、两组匹配及0/无匹配、快速切换/失败/换根/阻止/StrictMode/卸载、左右组件identity/dataset/selection/详情标签和源码模式接线。最终 `npm test` **878/881通过**，仍仅已有ISP6S ChartMapMode AST预算、NsProbabilityCard声明指纹、ISP7S主要文字4.5:1对比度三项失败；未增预算/重生fixture/改主题。中间一次全量另有start-tauri-vite测试文件无细节失败，单独重跑 **4/4通过**，最终全量也通过该文件；不将其推定为已查明根因。
- **闭坑**：末轮工具链核对发现PATH中的npm脚本绑定Node24.14.1，虽然子进程node已为24.15.0，仍不满足锁定约定；直接使用 `node C:/Users/caozhen/AppData/Roaming/npm/node_modules/npm/bin/npm-cli.js` 启动npm11.12.1后，`toolchain:check`、`typecheck`、`docs:check`、`version:check`均通过，并以此入口重跑完整测试仍为 **878/881通过**。未修改全局PATH或安装依赖。`docs:index`/`docs:check`与 `git diff --check`通过（仅LF/CRLF提示），未跟踪项仅本轮两个TS/TSX和一个测试文件，无新增密钥、构建包或本地state。
- **未验证**：未本地Cargo/Tauri/前端build、未执行CI或Windows WebView实际切页/编辑落盘/主题/缩放截图验收；Node平台响应/React调度适配不能替代原生scanner/parser执行或真实DOM。LTM/TNC图表映射按需求仍待实现，未修改ISP6S业务/客户参数，未提交或推送。

### 2026-12-30：Windows canonical 路径前缀仅在展示层转换

- **亮点**：新增 `src/features/mtk/isp7s/ae/parameterPath.ts` 的纯函数 `formatParameterPath`，供 `Isp7sSelectBar.tsx` 顶部目录文字/title及 `ImagePane/ParameterFileBadge.tsx` 的头文件/DB tooltip和通知detail复用。只将已知盘符/UNC verbatim路径转为可读形式，未知设备/Volume命名空间不动；原始canonical身份、扫描/持久化/保存和剪贴板值不变，无新状态、缓存或任务。
- **痛点**：`isp7s_ae_directory.rs` 的 `std::fs::canonicalize` 在Windows返回带 `\\?\` 的路径，直接渲染泄漏系统前缀。不能全局删前缀或替换反斜线，否则UNC、长路径及文档身份可能改变。工作区已有Rust/文案/徽标等未提交改动，本次保留、不回滚。
- **闭坑**：可读值只用于UI，不回传IPC/store或当作document key；网络路径需保留双反斜线，未知namespace原样保留。回归覆盖中文/emoji、超长路径、普通/空路径、根栏原始选择回调、头文件与DB提示、原始路径复制及迟到通知隔离。
- **验证**：Node `v24.15.0`；`npm run typecheck`通过。`node --test tests/integration/isp7s-parameter-path.test.mjs tests/integration/isp7s-parameter-files.test.mjs tests/integration/isp7s-ae-directory.test.mjs` **19/19通过**。此前连同 `isp7s-image-param-match.test.mjs` 合跑 **29/30通过**，唯一失败为 `normal text contrast must remain at least 4.5:1`，涉及本次未改的现有主题CSS，未放宽断言或修改主题。
- **未验证**：未运行完整Node套件、Rust/Tauri构建或CI，未在Windows WebView中验收修改后实际截图；本次无Rust/IPC/翻译/持久化变更。

### 2026-12-30：参数编号与文件名的鲜明主题样式

- **亮点**：`ImagePane/ImagePane.tsx` 保留原Fluent Select、onParamIdChange、无目录禁用和匹配/重试，仅添加root/select/icon三个局部class；`isp7s.css` 给88×24px编号控件品牌实色底、on-brand加粗等宽数字/箭头、hover/pressed/可见键盘焦点与disabled状态。文件名从原弱灰文字改为浅品牌底/品牌描边/加粗等宽字的自适应标签，使用Fluent装饰性文档图标并保留title完整路径；从现有headers/id派生一次selectedHeader，不增加state/effect/cache。第二栏32px和下方标签位置、匹配状态颜色/重试保留。
- **痛点/闭坑**：Fluent 9 Select的className属于root，实际绘制底色的是select槽位、箭头另有icon槽位；只染root或只改变外层文字仍会被原生/Fluent默认背景覆盖。查锁定依赖后显式绑定slot class，以局部双class选择器覆盖原子样式，不用!important或固定截图hex；原生option使用中性主题前景/背景，disabled不沿用白色箭头。文件名标签须min-width:0和内层ellipsis、宽度预算，不能改flex整行高度或撑掉右侧匹配状态；无头文件不伪造文件徽标、0不按falsy丢弃。原生菜单和读屏/焦点实测不能由SSR替代。
- **验证**：开始时git工作区干净。正确Node24.15.0/npm11.12.1入口 `toolchain:check`通过；修改前目录/图片匹配/快速ID/ParamID四文件 **31/31通过**。先加结构/主题断言，目录+匹配两文件 **18/21通过**，3项因缺class/样式失败；实现后四文件 **33/33通过**、`typecheck`通过。扩展真实ImagePane回归覆盖原行序/手选/空目录/合法0/文件名及完整title/装饰性图标/blocked重试，锁定Fluent组件实际SSR确认class落到root/native select/icon及选中/disabled属性；新增CSS紧凑布局/ellipsis/hover/focus/disabled和LUXE两套实际主题令牌的编号/文件名/option/hover/pressed文字至少4.5:1对比度断言，不固定颜色值。与CAE/详情连续更新/NS回归九文件合跑 **110/110通过**；完整Node **859/861通过**，仍仅原ISP6S `ChartMapMode.tsx` AST预算超限和 `NsProbabilityCard` 声明指纹两失败，不修改预算/fixture或保护路径。正确Node24.15.0/npm11.12.1入口的 `toolchain:check`、`typecheck`、`version:check`、`docs:index`/`docs:check`及 `git diff --check`通过（有LF/CRLF提示）；仅本轮7个预期文件修改，无未跟踪文件/密钥/产物/本地状态。
- **未验证**：未本地Cargo/Tauri/前端build、CI或实际Windows WebView深浅主题/原生弹出菜单/键盘焦点/缩放/长文件名截图验收。无Rust/IPC/schema/i18n文案/选择算法/输入保存链路改动，无新增observer/缓存/后台任务，未读改客户参数、未提交/推送；结构与颜色数学断言不等于桌面像素验收。

### 2026-12-30：Middle / Dark MaxGain 插值结果显示

- **亮点**：`CaeToneThdPage.tsx` 的 `renderCard` 保留原 `interpolateMaxToneGain` 返回的value/rows，新增第四栏 `MaxGain: 数值` 与原行高亮共用 `cardGainResult`，不重复计算或创建结果state。Middle严格用本卡BV配306，Dark用本卡BV配305；不依赖B2M/B2D、Face idx或THD值。复用Face现有 `isp7s-max-tone-gain-result` 主题样式和 `formatBrightToneResult` 一位小数，原操作提示保留在下面；五语言同步相同参数名/数值插值模板，无新CSS、IPC/查询/缓存/observer或持久化字段。
- **痛点/闭坑**：上一轮已为MaxGain行高亮计算插值，但只取rows丢掉value，不能另写近似公式、提前舍入、乘入MT_THD/DT_THD或借Face的结果；相同306数组配不同BV表时结果不一定相同。非法/缺失增益、数量不足、重复BV、图片pending和源加载错误显示`—`，合法0仍`0.0`；原reader迟到隔离与canonical数字投影不能因增加显示而绕过。编辑buffer尚未ACK不作为新结果，接受后的增益/BV修改及undo/redo可在parser等待期更新；紧凑列宽和原第二栏阈值保持原状。
- **验证**：正确Node24.15.0/npm11.12.1入口 `toolchain:check`通过，修改前CAE三文件 **59/59通过**；先加入显示/状态/五语言3项回归，旧实现增益文件 **11/14通过**、3项均因缺显示/资源失败。接线后补输入/投影回归，三文件 **63/63通过**、`typecheck`通过：验证第四栏位置/精度/节点夹取/合法0/B2M-B2D缺失仍计算/两卡BV独立/Face切idx不串值、缺失/宏/不足/重复BV/当前源错误/快切迟到/卸载、真实输入Enter-blur一次ACK/增益和BV修改/undo-redo/新session隔离；五语言实际i18next资源插值覆盖数值/0/占位。与原图片匹配/快速ID/NS控件六文件合跑 **86/86通过**；完整Node **857/859通过**，仍仅既有ISP6S的 `ChartMapMode.tsx` AST预算和 `NsProbabilityCard` 声明指纹两项失败，不调整预算/fixture。正确Node24.15.0/npm11.12.1入口的 `toolchain:check`、`typecheck`、`version:check`、`docs:index`/`docs:check`及 `git diff --check`通过（有LF/CRLF提示）；未跟踪仍为前轮模型/hook/测试三个文件，无新增产物/密钥/本地状态。
- **未验证**：未本地Cargo/Tauri/前端build、CI或实际Windows WebView的新增结果布局/字体/深浅主题/缩放和截图验收；测试为合成数据、真实TS/JSX/输入store与窄React/IPC适配，非真实桌面/原生文件落盘。未改客户参数、ISP6S/原HS、Rust/IPC/schema或读取预算，保留前轮未提交与3个未跟踪增益文件，未提交/推送。

### 2026-12-29：Middle / Dark MaxGain 左置与紧凑宽度预算

- **亮点**：`ImagePane/CaeThdTable.tsx` 将全部MaxGain统一置于BV之前，colgroup/thead/tbody同步移动并移除无调用方的尾列position分支；`CaeToneThdPage.tsx` 仅对Middle/Dark传compact，两卡增益60px、BV48px、数值列最低44px，Face单卡和其他表仍使用原76/76/48预算。`COLUMN_WIDTHS` 同时驱动实际colgroup和 `isp7s.css` 的axis/extra/value最小宽度变量，八列最小宽度536→460px，100%铺满时剩余空间仍给数据列，不缩12px字号、不隐藏滚动条或截去末列。
- **痛点/闭坑**：用户截图中的提前横滚来自 `76 + 76 + n×48` 的硬最小宽度，不只是增益放在末尾；只挪表头或只缩colgroup都不能消掉旧536px约束。不得改全局表格密度或把overflow改hidden冒充适配；紧凑规则仅两卡启用，真正窄于460px的八列表或64列仍应横滚。MaxGain移位不能参与矩阵stride/源索引，306/305和共享canonical保存/输入/插值链路本轮未改，保留原42项请求预算、零值/缺值和会话隔离。
- **验证**：修改前正确Node24.15.0/npm11.12.1入口 `toolchain:check`通过，原CAE三文件 **58/58通过**；先更新左列/compact断言并新增真实CSS宽度预算回归，旧实现增益+编辑两文件 **23/27通过**、4项按预期失败。实现后三文件 **59/59通过**、`typecheck`通过；覆盖实际页面仅Middle/Dark启用、colgroup/表头/每行顺序与值/active/source index、2/5/8/64列宽度公式、460–535px预算适配和真窄保留横滚、Face及其他表默认宽度不变，原真实输入/UTF8跳转/dirty/undo-redo/共享306/独立305/全文件保存回归保留。与原图片匹配/快速ID/NS控件六文件合跑 **82/82通过**；完整Node **853/855通过**，仍仅原ISP6S `ChartMapMode.tsx` 运行时AST预算及 `NsProbabilityCard` 声明指纹两项失败，不调整预算/fixture。正确Node24.15.0/npm11.12.1入口的 `toolchain:check`、`typecheck`、`version:check`、`docs:index`/`docs:check`及 `git diff --check`通过（有LF/CRLF提示）；未跟踪仍仅前轮增益模型/hook/测试三个文件，无生成包/密钥/本地状态。
- **未验证**：Orca浏览器运行时不可用（`worktree current`返回缺少orca-runtime.json，随后 `orca status --json`确认app.running=false/not_running），未启动应用打扰用户桌面；未在实际Windows WebView核对滚动条、主题、缩放、字体和修改后截图。新增回归是生产JSX/CSS及输入store适配/预算断言，不是浏览器scrollWidth像素测量。未本地Cargo/Tauri/前端build或CI，未改客户参数、语言key、Rust/IPC/schema/缓存/observer或其他ISP；保留前轮未提交及未跟踪文件，未提交/推送。

### 2026-12-29：MaxGain 等宽与 Middle / Dark 双路径增益列

- **亮点**：`CaeThdTable.tsx` 以同一个 `AXIS_COLUMN_WIDTH = 76` 定义BV斜分角和全部MaxGain列，额外最小宽度同步从128px改成76px；新增局部 `position: "end"` 仅让Middle/Dark的colgroup、thead、tbody在最右侧追加，Face单卡保持最左侧，矩阵源索引不偏移。所有新列直接复用既有角背景/绿色数据格/深浅主题变量，未改Bright/Control或Face田视图布局。
- **亮点**：`maxToneGain.ts` / `useMaxToneGain.ts` 接受严格306/305路径：Middle和Face共用一个306读取/数字投影，Dark独立305，原40项阈值查询加两项共42项；切Face视图/idx不增查询，当前页面仅保留两组各最多64项的增益，不新增cache框架或文档owner。新格仍用原canonical patch、输入屏障、UTF8选择、undo/redo与全文件保存，Middle/Face已接受修改两处同步、Dark隔离。卡busy/dirty及源码按钮纳入本卡增益，错误沿用已有五语言路径文案；MT_THD/DT_THD和Face第四栏原计算不变。
- **痛点/闭坑**：旧hook把306写死且只按source身份复用，扩展305后必须把gainPath同时纳入请求依赖、snapshot资格、pending投影及旧commit/jump回调身份；不能只换IPC参数却显示或编辑上一条路径。单卡先前的懒读已经不适用常显Middle列，不能给Middle/Face各建一份相同306 reader。原异步回归的40/24项门闩范围与offset需明确升级为42/26并逐项核对真实路径，不隐藏新增IO；源错误/宏/缺值不补0、不清掉阈值表，容量尾值不挪动BV行。新增源码按钮测试最初未在适配props提供顶层onSourceJump，补齐与实际入口相同回调后验证真实接线，未为测试放宽生产disabled条件。
- **验证**：修改前CAE三文件 **52/52通过**、`toolchain:check`通过；先加路径/位置/等宽测试，旧实现增益10项中5项失败。实现后同三文件 **58/58通过**，新增6项覆盖306/305严格校验及0、同源path切换与晚到隔离、Middle/Dark尾列/Face复用/缺失与失败、76px的colgroup/表头/每行源下标、真实输入Enter-blur一次ACK/共享306双向投影/305独立/UTF8跳转/undo-redo/全文件保存、旧路径commit/jump拒绝；原有效尺寸/全零/八表编辑/四idx回归保留。`typecheck`通过；与原图片匹配/快速ID/NS控件六文件合跑 **81/81通过**。最终完整Node **852/854通过**，仍仅既有ISP6S的 `ChartMapMode.tsx` AST预算超限及 `NsProbabilityCard` 声明指纹两项失败，不调整预算/fixture或改ISP6S来绕过。正确Node24.15.0/npm11.12.1入口的 `toolchain:check`、`version:check`、`docs:index`/`docs:check`及 `git diff --check`通过（有LF/CRLF提示）；未跟踪项仍仅前轮增益模型/hook/测试三个文件，无生成包/密钥/本地状态。
- **未验证**：未本地Cargo/Tauri/前端build、CI或Windows WebView主题/列宽/横滚/缩放/焦点/实际落盘截图验收，JSX与输入/store适配不等于桌面验收。未改客户参数、ISP6S、原HS、全局store/IPC/Rust/schema，没有新翻译key；保留前轮未提交修改和3个未跟踪增益文件，未提交/推送。

### 2026-12-29：MaxGain 左置与角单元格主题底色

- **亮点**：`ImagePane/CaeThdTable.tsx` 仅调整单卡增益显示，将colgroup宽度、thead标题、tbody每行增益格同步放到BV之前，列标题从MaxToneGain简写为MaxGain；阈值矩阵、增益源索引、输入key/右键源码身份和第四栏结果标签保持原状，继续复用上一轮完整编辑/保存/插值链路。`isp7s.css` 新建表内共享 `--isp7s-thd-corner-background`，BV/M2D斜分角和MaxGain标题均消费原有品牌背景20%+中性背景2的主题表达式；数据格绿色及active文字样式不改。
- **痛点/闭坑**：参考图圈出的是斜分角单元格而非绿色数值头，需只覆盖th名称格，不能把整列也染成浅紫。仅挪表头会造成数据错列、仅挪tbody会破坏128/76列宽对齐；回归明确检查MaxGain→BV→M2D三处顺序、行内值及无增益普通表布局。深色不固定截图hex，源模型/306路径/插值或保存无需因视觉列序变化而更改。补充Fluent实际主题令牌测试时发现该包在Node环境为CommonJS，直接ESM命名导入导致测试模块加载失败；改用Node标准createRequire读取，不修改生产导入或测试期望绕开。
- **验证**：修改前原CAE读/编辑/增益三文件 **51/51通过**，正确Node24.15.0/npm11.12.1入口toolchain:check通过；先更新列序/主题断言，旧实现增益6项中3项失败，修改后CAE集中 **52/52通过**。新增独立colgroup/thead/tbody顺序与原普通表未变回归，原四idx/BV结果/编辑/UTF8精确跳转/undo-redo/保存继续通过；主题测试核对MaxGain标题与corner使用同一变量、只th覆盖，Fluent浅深两套底层令牌实际不同。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`及`git diff --check`通过（有LF/CRLF提示）。最终完整Node **846/848通过**，仍仅原ISP6S AST预算和NS声明指纹两项失败；首次主题导入不兼容使增益测试整文件失败，初轮全量840/843，此次测试加载问题已修，未改历史预算/fixture。3个既有未跟踪文件仍为前轮增益实现和测试，无生成产物/密钥/本地状态。
- **未验证**：未本地Cargo/Tauri/前端build、CI或实际Windows WebView左右布局/浅深主题/缩放/滚动截图验收，语义令牌与JSX顺序断言不等于像素验收。没有新增读取/缓存/任务/observer/IPC/schema，未改客户参数、未提交/推送；保留前轮未提交MaxToneGain实现。

### 2026-12-29：Face 单卡 MaxToneGain 列与 BV 线性插值

- **亮点**：`features/mtk/isp7s/ae/maxToneGain.ts` 固定 `[4][306]`，复用原 `caeThdArrayValues`（由原私有数组校验改为窄导出，无算法变化）和 `boundsForTableAxis`，按当前单卡BV轴做一维线性插值，M2D不参与。`CaeThdTable.tsx` 在同一table/colgroup最右追加128px的MaxToneGain，按索引纵向映射、保留零值和有效BV前缀，列头/数据格共用BV/M2D的主题底色；`CaeToneThdPage`第四栏独立显示一位小数结果，不改FT_THD或Face组合算法。单卡不再标记底边移交父栏，表格自画完整底线，父栏取消重复下边；田模式完全不显示新列/结果且维持原边线。
- **亮点**：新增 `useMaxToneGain.ts` 只在口视图读取单一当前字段组（最多64），已有40阈值查询不增加重复读取，首次口模式共41项；切idx和同源视图往返复用页面当前快照，不新增完成cache框架/EXIF任务/observer或文档owner。`caeThdEditing.ts` 抽出并复用原字段级投影/patch/selection helper，增益继续用相同source session/import/revision/text身份、UTF8 expectedText事务、原输入缓冲/父卡保存/undo-redo；隐藏回田后增益dirty仍保存。所有旧阈值编辑回归保留，不用新列状态独立落盘。
- **痛点/闭坑**：新增列不能作为一张独立表滚动、不能按响应顺序或M2D展开，不应借旧参数文件的gain来配新BV。字段缺失/行数不足/非法宏、非有限坐标或重复BV只显示“—”，不补0、不去重、不做未指定Q格式换算；实际错误有五语言路径提示且不删除原THD网格，合法0仍为0。正有效BV只取对应前缀，尾部容量不参与；换idx使用所选卡BV而父FT_THD仍idx0。源读失败/旧revision与卸载不回填，canonical数字修改在parser pending期间可投影但不调用旧能力；保留原参数写入保护，不新增Rust命令。
- **验证**：修改前正确Node24.15.0/npm11.12.1入口toolchain:check通过，原CAE读/编辑 **44/44**，完整 **838/840**（仅既有ISP6S AST预算/NS声明指纹两失败）。新增MaxToneGain数值/状态/视图/样式回归 **5/5**，覆盖精确数组索引/0/端点/降序/容量尾部、缺值/非法/重复BV、单卡启用及切源/capability/revision/pending/unmount隔离、四idx不同BV与同表列/背景/唯一底线/第四栏；新增CAE编辑2项覆盖实际输入Enter-blur一次ACK、父dirty、UTF8右键精确306.1、pending即时结果/undo-redo/隐藏保存与旧会话拒绝。初轮两项新增数值测试在模块未实现时2/2失败；实现后普通浮点累加1333.3333333333335与解析表达式1333.3333333333333差异采用1e-9误差界，不提前舍入生产结果。最终CAE读/编辑/增益与原匹配/快ID/NS控件六文件合跑 **74/74通过**，完整Node **845/847通过**，仍仅修改前已有的ISP6S AST预算与NS声明指纹两项失败，不提高预算或刷新fixture。正确Node24.15.0/npm11.12.1入口的`typecheck`、`toolchain:check`、`version:check`、`docs:index`/`docs:check`及`git diff --check`通过（有LF/CRLF提示）；3个未跟踪文件为本轮增益纯模型/hook/回归测试，无生成包/密钥/本地状态，ISP6S路径、原HS、全局store/IPC/Rust均无改动。
- **未验证**：未运行本地Cargo/Tauri/前端build、CI或实际Windows WebView新列宽/底线/编辑/主题/滚动截图验收；测试是合成数据、真实TS/JSX/输入与documentStore，原生IO/React调度为窄适配，不冒充实际保存或毫秒性能测量。未读取/修改客户参数，未提交/推送，无Rust/IPC协议/持久化schema变更。

### 2026-12-29：跨 AEDB 切图的详情结构连续更新

- **亮点**：`Isp7sAeVisual.tsx` 只把图片entries身份传给EXIF作用域，不把匹配参数文件当图片详情identity。`TablePane/ExifTable.tsx` 复用原loaded单文档state，在同一entries/revision换图时保留已完成只读展示并用aria-busy/data-exif-stale/可见读取提示和淡显标识，新结果直接更新数值；memo边界隔离只改参数file/binding的父渲染。普通行及AE_Table key移除图片路径/revision，保留模块/搜索和统计块/滚动，不增缓存或额外IPC/JPEG任务。
- **痛点/根因**：原ExifTable每次tomlPath变化先setLoaded(null)，且loadedCurrent按路径立即把document变null，标签和数值视图都会先卸载；就绪后路径/revision key又强制ExifRows/AE统计重挂，连resize/wheel、统计块选择都重置。bcompare同时因currentSnapshot暂不可用插一行“加载中”，grid行数和按行数缩放的字号来回变化，形成不同AEDB切参数时的整页重绘感；WorkspaceColumns左侧/DetailsPanel本身没有图片ID key，不删除源码ImagePane的文件隔离key误修根因。
- **亮点/闭坑**：`ExifRows.tsx` 保留原observer，选中字段改为key身份，长度/视口变化时钳制虚拟首行及scrollTop，防止保留实例后旧偏移越界变空；copy事件读取新值。`ParaCheckMode.tsx` 加载信息移到固定标题状态位，schema表行数固定，参数尚未绑定时只显示不可编辑“—”，仍保持文件级ParameterCell key和patch版本校验；旧右键回调增加file/import/session复验，不能跳到结构相同的新参数文件。换entries/revision、无图片或当前读失败不沿用旧图，旧请求/卸载不回填。数值更新仍需React render/绘制，不能把稳定identity称为零重绘或量化性能提升。
- **验证**：修改前 `toolchain:check`通过，原图片匹配/窄ID/EXIF集中 **68/68通过**，完整 **832/834通过**（原ISP6S AST预算与NS声明指纹两项失败）。新增 `tests/integration/isp7s-details-continuity.test.mjs` 先在旧实现 **0/6**，分别复现模块标签清空、AE统计卸载、无加载作用域标识、选中行号错绑、bcompare行数变化和dataset接线缺失。修复后与原匹配/快ID/EXIF集中 **74/74通过**；实际模块及字段/键/请求/事件测试覆盖跨401→7/快切晚到/失败清空/换dataset-revision/卸载、AE统计块选择和wheel不重挂、短表滚动钳制/新值复制、固定bcompare网格及旧patch/jump拒绝。短表5行×38减152px视口的最大偏移应为38，最初0期望已改为正确钳制上限，不为测试将滚动无故归零。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`及`git diff --check`通过（有LF/CRLF提示）。与原CAE读/编辑一并合跑 **118/118通过**；最终完整Node **838/840通过**，仍仅修改前的ISP6S AST预算与NS声明指纹两项失败，不改预算/fixture。新增未跟踪文件仅本轮6项回归测试，无生成包/密钥/状态文件；ISP6S、全局store/IPC/Rust、WorkspaceColumns及MtkView入口无改动。
- **未验证**：未运行本地Cargo/Tauri/前端build、CI或实际Windows WebView切图/焦点/滚动/闪烁/主题截图验收；测试是实际生产模块与React/DOM/IPC窄适配，不是完整浏览器reconciliation/原生IO。没有改Rust/IPC协议/持久化schema、AEDB选择策略或客户参数；保留前轮Face布局及语言资源未提交修改，未提交/推送。

### 2026-12-29：Face Tuning 贴边十字四卡与田口单卡选择

- **亮点**：`CaeToneThdPage.tsx` 将子卡压成“标题+表格”两栏，移除底部说明；`isp7s.css` 仅为 `isp7s-ft-card` 去外框/圆角/阴影，父第三栏padding=0，独立 `isp7s-face-tuning-grid` 固定两列+12px横纵内沟槽，子表拉伸同高形成连续十字间距，单卡铺满且gap=0。接触父卡底边的表格用data-edge-bottom只保留父栏底线，其他表格网格/主题继续复用，上方Tone卡和父卡圆角不改。
- **亮点**：复用已安装Fluent图标 `TableSimple24Regular`/`Square24Regular` 呈现田/口，组件内faceSingle/faceIndex选择视图；每次进入口模式默认idx0，父标题旁Fluent Dropdown标签可选idx0–idx3，选项带真实卡名，只有所选子卡挂载。四份数据hook、插值及dirty仍由原页面唯一持有，切视图/idx不增查询，隐藏子卡已接受修改仍联动父保存；FT_THD右值继续只取idx0，未改业务算法。
- **痛点/闭坑**：直接隐藏/卸载其他表格会丢未提交输入，因此两个切换入口都走现有 `runSourceNavigation`；合法输入先ACK、非法/IME拒绝、Escape后允许重试，异步动作再用最新请求ticket+挂载/文件/会话/导入身份复验。不能沿用原通用两列网格，否则外部窄屏容器会把“田”隐式变成四张竖排；现网格独立，窄列仍可内部横滚或显式切口。子卡第三栏移除后空数据说明移至结果title，真空格仍为“—”、错误/加载仍在表格区域，不删状态反馈掩盖错误。
- **验证**：修改前正确Node24.15.0/npm11.12.1入口 `toolchain:check`通过；CAE读/编辑 **41/41**、完整Node **829/831**（仅ISP6S历史AST预算/NS声明指纹失败）。修改后 `node --test tests/integration/isp7s-bright-tone-thd.test.mjs tests/integration/isp7s-cae-editing.test.mjs` **44/44通过**，新增实际input barrier的田口/四idx/恢复默认/无额外40查询/隐藏dirty、IME和非法输入拒绝、合法输入flush后切换、切文件/导入及卸载前异步回写拒绝；原样式回归更新为0padding、直角无框、十字gap、单卡0gap及底线归属，不用提高预算或刷新fixture绕过。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`及`git diff --check`通过（有LF/CRLF提示）。与原匹配/快速ID/NS控件五个文件合跑 **67/67通过**。最终全量 **831/834通过**：两项仍为原ISP6S AST预算/NS声明指纹，另一次clean脚本TEMP根目录/工作区顶层身份不一致波动，历史账本已记录同类现象，未定位本轮触发根因；未放宽清理安全断言、未修改clean实现或刷新预算/fixture。无未跟踪文件，数据模型/reader/编辑控件/共享store、ISP6S及Rust路径均无改动。
- **未验证**：未运行本地Cargo/Tauri/前端build、CI或实际Windows WebView主题/缩放/滚动/下拉/焦点/十字像素验收和修改后截图；用户截图仅为需求参考，不是本轮验收证据。没有新缓存、observer/后台任务、IPC协议/Rust/schema/持久化字段或用户参数改动；未提交/推送。

### 2026-12-29：CAE 表格编辑、源码选择与 AEDB 快速匹配

- **亮点**：`ImagePane.tsx` 将原 `useSourceDraft` 的session/revision/text/savedText/onPatch/onSave绑定交给CAE；`useBrightToneThdTable` 在原40项字段读取中保留同源FieldEntry/数字投影来源。新增局部 `caeThdEditing.ts` 复用 `locateParaCheckField` 做UTF-8精确token定位、数字编辑重映射及expectedText事务，accepted edit只进原canonical documentStore，保留undo/redo和原安全保存。`paraCheckSource.ts` 在线性分词时预计算UTF-8列到token索引，维持原3份文本缓存预算，避免4096格长数组逐格findIndex/整前缀编码；最大64×64合成回归验证最后一个重复token仍精确可改。`CaeThdTable.tsx` 抽出原renderer，八表的BV行/列坐标/数值格统一接原 `EditableNumberTableCell`；Enter/blur去重ACK、IME/Esc/无效输入屏障与右键action receipt不另造实现，缺值占位不可编辑。
- **亮点**：输入中通过原控件新增可选pending回调联动保存图标，四张Tone各显本表dirty，四子卡统一联动Face父卡。保存仍调用原 `FaceTableSaveButton → useSourceDraft.onSave`，范围为当前文件全部草稿，失败不清dirty、允许显式重试；子卡继续保持标题无图标。数字提交后的parser等待期可投影同一草稿，不清空刚改值；纯数字配置中出现重复轴时仅计算显示“—”而保留可继续修改的网格，结构/尺寸/文档身份变化立即停止旧投影，真实读取失败不被投影掩盖。
- **亮点**：`ImageParamName.tsx` 为名称列右上角添加精确AE_TAG_AEDB_ID的Fluent Badge，合法0保留，缺失/非法值不猜测。原TablePane字段LRU迁至 `features/mtk/isp7s/imageTable/fieldCache.ts`，可视字段包含AEDB，完整行和最长32字符的单键投影仍共用4096项总预算/entries身份/metadataRevision/LRU淘汰，不增加全EXIF缓存权威。`useSelectedImageParamId` 热命中同步复用，冷路径经typed batch仅读一图一键，`imageParamIdLoader` 限一active+一latest pending；完整EXIF并行但不再是匹配前置条件。
- **痛点/闭坑**：右键不能按数值搜索，否则全零/重复数值选错；字段身份、原快照结构和当前字节列都需校验。不能把表格局部state直接存盘、不能把保存某卡误称只保存此卡；提示已补齐五语言。旧自动匹配依赖整份data对象，会因窄/全EXIF交接重启选择并打败手动操作，现上下文只依赖精确rawId和原图片/目录/revision资格；旧图pending数据不参与、整EXIF失败的{}不擦已确认窄ID、旧cold结果不选新图。初轮新增ID解析器的正则重复转义被原6项匹配测试捕获，恢复十进制uint32验证后全通过；未改测试期望掩盖。
- **验证**：新增 `isp7s-cae-editing.test.mjs` **9/9**（实际ImagePane绑定、八表三类格/24次真实documentStore事务、重复同值/中文emoji/CRLF精确选择、pending图标、Enter-blur去重、IME/Esc/旧会话拒绝、undo-redo、全零配置保留网格、真实共享保存按钮flush/失败/重试）和 `isp7s-image-param-fast.test.mjs` **5/5**（共享LRU预算/失效、100次快切active+latest、热命中0查询/冷一键先于全EXIF、手动选择不被交接覆盖/失败恢复、Badge与实际列表接线）。此前CAE32项、原匹配10项及ISP7S NS控件8项均合跑通过，最终上述五个文件 **64/64通过**；正确Node24.15.0/npm11.12.1入口的`typecheck`、`toolchain:check`、`version:check`、`docs:index`/`docs:check`通过，`git diff --check`通过（有LF/CRLF提示）。
- **验证边界**：测试使用真实生产模块、canonical store、输入buffer和JSX事件，原生IO/React调度为窄适配，未实际写客户参数/运行Windows保存，不冒称全DOM或桌面端到端。只证明不再等待完整EXIF及请求预算，未量化真实毫秒/FPS/工作集收益。修改前完整Node **814/817**，已包含ISP6S AST预算/NS声明指纹及clean TEMP根身份波动；中途全量812/817仅多两个同类clean波动，后续827/830也只有同类clean加两历史门禁，最终完整 **829/831通过**，只剩原两项ISP6S门禁。未修改clean安全断言/预算/fixture，不将波动最后恢复称作根因已修复。8个新源/测试文件均为本任务实现，无生成包/本地状态/密钥；ISP6S受保护路径、ISP7S原HS及Rust源文件无改动。
- **未验证**：未本地Cargo/Tauri/前端build，未启动/重启用户应用，未执行CI或Windows WebView左/右键、保存、焦点/缩放/滚动和角标实际截图验收。无Rust/IPC协议/持久化schema变更；保留前轮未提交修改，未提交或推送。

### 2026-12-29：CAE 有效尺寸与零填充根因修复

- **亮点**：`brightToneThd.ts::THD_SIZE_PLANS/brightToneThdSizePaths` 为八表集中配置有效行列数路径，统一入口 `buildCaeToneThdTable` 按声明尺寸取轴/矩阵前缀，使用有效列数逐行组装，不对数值0做过滤/去重。`useBrightToneThdTable.ts` 每表3数组+2尺寸在同一源能力/revision下整体发布，pathKey纳入计数路径；共40项有界字段查询，无新缓存、文档owner、Rust命令或UI状态副本。五张新增受影响卡无需复制新renderer，现有表格直接显示7×5/8×5有效区域。
- **痛点/根因**：只读检查实际 `ae_group_Param_7.h` 发现原数组8/8/64是容量，BT/DT/Face声明7×5、Middle8×5，合法BV=0与末尾0占位并存；BT的values尾部还有非零旧值，不能靠删0或截零尾推断形状。旧loader只查三数组，既把填充0当重复坐标又按容量列数切行。前轮只修颜色FT全零白名单，Ctrl0/0全零未覆盖，故这五卡仍报错。两项新增根因回归先在旧代码得到31项中2失败，分别为实际形状invalid_table和错误尺寸未被检查，不靠放宽所有重复轴掩盖问题。
- **亮点/闭坑**：八张CAE表统一支持显式全零初始化；0/0尺寸必须配完整原始全零表才展示0.0，不能除零或用大小字段0伪造数据。正尺寸要求各为单个0–64整数、范围不超已提供轴和值，正常有效轴仍唯一；只一项尺寸缺失、负数/小数/越界、有效矩阵不足、有效区重复0均继续拒绝。两尺寸都缺失仅兼容原严格数组形状；三颜色FT的无数据NaN占位语义保留，其他五表真缺数组仍报错，普通严格builder未改变。源码按钮仍定位原三数据路径；计数紧邻其前并记录在工作区说明中。
- **验证**：只读TEMP词法结构探针确认7.h各尺寸实际路径，并以真实TS loader/model验证BT7×5、Ctrl全零8×8、Middle8×5、Dark7×5、Face7×5，原五卡invalid_table均消失；对401.h前后8表形状/结果JSON逐字相等，未把客户数组加入仓库或改写源文件。CAE定向新增3项、当前 **32/32通过**；与目录/图片匹配合跑 `node --test tests/integration/isp7s-bright-tone-thd.test.mjs tests/integration/isp7s-ae-directory.test.mjs tests/integration/isp7s-image-param-match.test.mjs` **51/51通过**，含40实际查询/保持合法零及有效stride/未使用尾值隔离、错误计数拒绝、401→7→401与旧计数迟到/解析pending/EXIF不变。旧隔离测试明确只gate数组、尺寸立即返回缺失，新增切换测试控制并计数全部40项，不隐藏额外生产读取。
- **验证补充**：`typecheck`与正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`通过；修改前完整Node **812/814**，最终 **815/817通过**，仍仅既有ISP6S AST预算与NS声明指纹两项失败，不改预算/fixture。`git diff --check`通过（有LF/CRLF提示），无未跟踪文件；ISP6S路径、ISP7S原HS及Rust源文件无改动。
- **未验证**：未执行本地Cargo/Tauri/前端build或CI，未启动/重启用户应用，未在Windows WebView人工复核7.h下拉选择、滚动、主题/缩放或截图。探针是独立只读初始化结构核对，不冒充Rust parser或真实桌面验收；业务source/canonical保存与手动选择策略无改动。保留前轮未提交内容，未提交/推送，本轮无Rust/IPC协议/持久化变更。

### 2026-12-29：颜色 FT 全零初始化与缺值表格显示

- **亮点**：只在三路径完整匹配Yellow/White/Black计划时，`useBrightToneThdTable.ts` 选择 `brightToneThd.ts::buildOptionalFaceThdTable`；共用原字段下标/数值/预算校验与逐行矩阵构造，完整显式零轴+零矩阵保留原形状并标记zeroInitialized，当前有效BV/M2D下结果0.0且无重复轴区间高亮。常规唯一轴/零values仍走正常插值；Tone四表和Face THD严格builder不放宽。所有行为继续走原24项字段查询，无新增读取、缓存或文档owner。
- **亮点**：缺少整组数组返回当前null结果，原hook仅为有效快照派生empty状态；`CaeToneThdPage.tsx` 给这三张卡保留同款表格，以当前Face THD行列数量生成全NaN/全“—”占位，无参照时8×8。`emptyFaceTuningTable` 只取维度，不借Face轴/格/结果，且占位不进入插值和保存。五语言补参数未配置说明；真实IO/文档失败仍是错误，不伪装0或empty。父卡FT_THD继续只取idx0。
- **痛点**：截图实际是BV/M2D数组重复0及全零矩阵，而非0丢失；原通用唯一轴校验直接丢整张表。修改前先加两项回归，26项中2项稳定以invalid_table失败，原24项通过。不能简单全局放开重复轴或把缺失补0，也不能仅因所有value为0忽略混合/非零重复轴。旧故障测试用[]代表invalid，现在空数组是需求允许的absence，故改用非数值字段继续守住“真正格式错误要报错”，缺值另有真实hook/UI测试覆盖，不删断言避错。
- **闭坑**：完整全零例外仍要求每个元素显式存在、合法下标、维度乘积匹配及64轴/4096格预算；不猜测`{0}`的未提供尾项、不去重、不把宏/截断/超预算转成0。missing display使用NaN而非0，zeroInitialized计算分支重新确认全表零且图片坐标有限；零/empty/占位维度随路径/capability/revision切换和sourcePending立即隔离，卸载无迟到写，source错误不留显示网格。未读取/修改截图中的客户h文件，没有把用户参数加入仓库。
- **验证**：定向 `node --test tests/integration/isp7s-bright-tone-thd.test.mjs` **29/29通过**，新增完整8×8及非方阵零表、缺任一数组/缺全部、非零重复/宏/错下标/截断/预算、严格五表不放宽、占位维度/NaN/无借值/标志不可绕过、三真实hook零与empty代次隔离、真实CAE reader→零格/零轴/0.0→缺值全“—”及Face不可用默认8×8。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`通过。修改前完整Node **806/809**，已有ISP6S AST预算、NS声明指纹及clean TEMP目录身份波动三项失败；最终完整Node **812/814通过**，只剩上述两项ISP6S历史门禁，clean本次恢复但未定位/修改其波动根因。未改预算/fixture/清理安全断言；`git diff --check`通过（有LF/CRLF提示），无未跟踪文件，ISP6S路径、ISP7S原HS及Rust源文件无改动。
- **未验证**：未运行本地Cargo/Tauri/前端build或CI，未启动/重启用户应用，未进行Windows WebView真实主题/缩放/滚动/占位像素验收及截图；用户提供截图用于确认输入形式，不是本轮修改后的桌面验证。未提交/推送，保留前轮未提交改动；无Rust/IPC协议/持久化变化。

### 2026-12-29：Yellow、White、Black FT 独立参数与四子卡紧凑渲染

- **亮点**：`brightToneThd.ts` 新增 `YELLOW_FT_PATHS`（342/343/344）、`WHITE_FT_PATHS`（347/348/349）、`BLACK_FT_PATHS`（352/353/354）；`CaeToneThdPage.tsx` 三个既有reader hook的新实例分别持有当前BV/M2D表，彻底移除Ctrl/Middle/Dark临时借值。四子卡通过同一 `faceCards` map配对paths/state/table/error/result并渲染，统一取消第二栏和全部标题图标，保留名称旁idx标签、右侧一位小数插值及只读说明；没有复制四份卡片UI、插值公式或文档owner。
- **亮点**：父卡源码按钮聚合四表实际12路径，五语言移除旧临时来源键并更新说明；父卡busy只跟踪四张独立FT表，上方Tone加载或失败不再影响。父卡FT_THD右值继续只取idx0结果，新三表单独计算/高亮且不擅自参与组合。`isp7s.css` 将紧凑表格的单分隔线样式推广为共用 `isp7s-ft-card`，保留原主题令牌/表格内部滚动和父卡独立布局控制。
- **痛点**：仅替换表格值或标题会遗留旧B2D/B2M轴、摘要/图标或借用状态，必须同时校对三路径、图片M2D、每表自身形状及错误提示路径。原单表测试需扩为八表真实hook的24查询及四个逐一故障场景，不能简单改计数掩盖互相借值；用三种不同非方阵和定值3350/345/1100/520守住路径与插值独立性。合成White表正负角点在BV0/M2D0相消留下微小负残差，原格式器显示-0.0，初次严格0.0期望失败；回归保留既有精度/格式行为，不为新数据接线改公式或提前取整。全量首轮另有clean测试TEMP根目录身份/工作区顶层不一致的校验波动，独立clean复测36/37（另一个replace-refs用例同类拒绝），随后完整复跑clean全部恢复；根因未定位，未修改clean实现或放宽安全断言。
- **闭坑**：每当前源代次共8张表/24字段查询，每表仍限64轴/4096格，无新完成缓存、EXIF任务、observer或Rust命令。切图pending隐藏四子卡和父卡旧计算值，sourcePending不查询旧能力，切路径/revision/capability及卸载拒迟到结果；单表失败只影响自身，idx1–3错误不清idx0或父卡。FT组合算法、编辑保存与热力图仍待后续，不把“各表独立接入”写成这些功能完成。测试为合成参数和真实模块/JSX调度适配，未读取/修改用户参数文件。
- **验证**：`node --test tests/integration/isp7s-bright-tone-thd.test.mjs` **24/24通过**，新增三表精确IPC/每格源序/非方阵/独立插值及端点/错计划拒绝，更新四子卡无摘要无图标/idx/高亮、父卡12条定位/布局、缺失及零值EXIF、全部24查询/单表缺失失败/同源旧revision/卸载测试。正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`typecheck`、`version:check`、`docs:index`/`docs:check`通过；修改前完整Node **806/808**，最终完整复跑 **807/809通过**，仍仅ISP6S历史AST预算与NS声明指纹两项失败，不改预算/fixture。首轮完整 **806/809** 含上述clean额外失败，独立clean **36/37**，均如实保留诊断，不把最后恢复表述为波动根因已修复。`git diff --check`通过（有LF/CRLF提示），无未跟踪文件；ISP6S路径、ISP7S原HS及共用reader hook无修改。
- **未验证**：未运行本地Cargo/Tauri/前端build或CI，未启动/重启用户应用，未进行Windows WebView实际主题/缩放/滚动/父子布局验收和截图。保留前轮未提交改动，未提交或推送；本轮无Rust/IPC/持久化变更，类型检查与Node测试不代表桌面交互已验收。

### 2026-12-29：Face Tuning 接入 BV/M2D 与 Face THD 独立参数表

- **亮点**：`features/mtk/isp7s/ae/brightToneThd.ts` 集中新增 `FACE_THD_PATHS`（302/303/304）和 `FACE_TUNING_EXIF_KEYS`（精确 `AE_TAG_DRV6_M2D` / `AE_TAG_HSV6_DT_WET`）；共用原逐行矩阵校验、插值和 `useBrightToneThdTable`，只增加独立Face三项字段读取，CAE当前能力共15项，其他三张预览仍引用已有状态。`CaeToneThdPage.tsx` 父卡第二栏改为BV/M2D和FT_THD记录值/结果；父卡右值与Face标题直接消费同一个 `faceResult`，不复制结果状态或把三张尚未适配的表混入计算。
- **亮点**：子卡名称改为Face THD、Yellow FT、White FT、Black FT，idx0–idx3使用标题旁独立Fluent Badge；仅Face THD取消第二栏和全部标题动作图标，右侧显示一位小数插值结果，BV行/M2D列及矩阵独立读取。其余三卡保留临时来源摘要与操作；父卡源码按钮汇总Face新路径和其余三卡真实路径，移除旧Bright占位路径。样式仍沿Fluent令牌/等宽字体，内外布局切换独立。
- **痛点**：FT_THD记录值虽带FT名称，需求指定的实际键是DT_WET，不能自行替换为DT_THD/FT_THD；M2D也不能根据兼容API的b2d属性误读B2D/B2M。独立Face表必须参与父卡busy且不借用已就绪Bright表，任一当前Face错误要同时遮蔽父子结果，不能保留旧值。取消摘要后表格顶线紧贴标题底线，`isp7s.css` 仅在Face有表时去除标题底线，由原表格画分隔；加载/失败分支仍保留标题边界。首轮测试适配缺少Badge替身导致React警告，补齐受影响测试的UI替身后无该警告，不修改生产组件绕过。
- **闭坑**：五语言删除已不用的临时父卡摘要键，说明更新为只有Yellow/White/Black仍暂用Tone；正式FT组合算法尚未提供，右值明确只是Face THD插值。复用hook的路径/capability/revision/卸载隔离与每表64轴/4096格预算，无新缓存、EXIF读取任务、监听器、Rust命令或保存owner；图片pending隐藏BV/M2D/记录值及父子结果，缺失/非法键显示`—`且不从其他字段回退。非方阵合成数据验证原数组顺序，未读取或修改用户参数文件。
- **验证**：`node --test tests/integration/isp7s-bright-tone-thd.test.mjs` **23/23通过**，新增Face精确IPC/逐行非方阵/端点及精度、父子同结果/独立idx标签/无摘要无图标、零值和缺失非法EXIF/pending、15次读取及单表失败/同源旧revision拒收/卸载、父卡实际源码路径与主题分隔线回归。正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`typecheck`、`version:check`、`docs:index`/`docs:check`通过；最终完整Node **806/808通过**，仍仅修改前 **803/805** 已复现的ISP6S历史AST预算/NS声明指纹两项失败，未调整预算或fixture。`git diff --check`通过（有LF/CRLF提示），无未跟踪文件；ISP6S路径、ISP7S原HS实现和共用数据hook均无修改。
- **未验证**：未运行本地Cargo/Tauri/前端build或CI，未启动/重启用户应用，未进行Windows WebView真实主题/缩放/滚动/布局/源码跳转验收及截图；不将Node的JSX/样式与调度适配当作桌面验收。未提交或推送，保留前轮未提交Face Tuning改动；本轮无Rust/IPC/持久化修改。

### 2026-12-29：CAE 新增 Face Tuning 四栏父卡与四张嵌套预览

- **亮点**：`CaeToneThdPage.tsx` 在原四卡后新增跨整行的 Face Tuning，保留标题操作、BV/临时数据状态、嵌套卡片、说明四栏；第三栏两列两排依次为 `Face THD(idx0)`、`Yellow Face THD(idx1)`、`White Face THD(idx2)`、`Black Face THD(idx3)`，一一暂用原 Bright/Bright Ctrl/Middle/Dark 状态。局部 `renderCard` 与 `ThdTable` 共用样式、矩阵引用、插值/高亮，不增 hook、查询、缓存或文档owner，当前能力仍12次字段查询；布局用独立 faceVertical 切换内部卡片，不影响原四卡。
- **痛点**：嵌套后直接遍历全部 section 会把父卡及子卡也算成原四卡，原测试改为按原卡身份限定并另测真实父子层级；不能只让断言忽略新增UI。内层若只看外部宽度会在父卡padding后继续硬挤两列，`isp7s.css` 在第三栏建立自身inline-size容器，复用原窄屏规则和单表滚动。全量修改前已复现ISP6S AST预算/NS声明指纹两项基线失败，不提高预算或刷新fixture。
- **闭坑**：Face尚未提供正式字段/EXIF/算法，五语言 `isp7s.face_tuning.*` 明确临时来源，摘要保留原Tone标签避免伪造Face记录值。源码按钮仅定位实际复用路径，父卡汇总四组；保存/热力图仍禁用。切源/revision、图片pending、加载失败与卸载沿原owner隔离，不克隆完成状态；主题色沿Fluent令牌，无新增observer或后台任务。后续替换Face数据必须补独立映射，不能据idx推测。
- **验证**：`node --test tests/integration/isp7s-bright-tone-thd.test.mjs` **20/20通过**，覆盖父卡四栏/第五卡位置/四子卡名称、矩阵引用相同/来源提示、8张表、独立布局/源码路径/就绪禁用、无目录空态、12次查询及异步失败/旧代次隔离、自适应容器与五语言插值键。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`、`docs:index`/`docs:check`通过；完整Node **803/805通过**，仍仅修改前 **800/802** 已复现的ISP6S AST预算/NS声明指纹两项失败，未调整基线。`git diff --check`通过（有LF/CRLF提示），无未跟踪文件；ISP6S受保护路径、ISP7S原HS及数据hook/公式均无修改。
- **未验证**：未运行本地Cargo/Tauri/前端build或CI，未启动/重启用户应用，未进行Windows WebView真实主题/缩放/滚动/布局/源码跳转验收和截图。本地Orca status确认未运行，ports返回runtime_unavailable，因此未启动浏览器或声称视觉验收；本轮无Rust/IPC/持久化变化。普通npm启动器仍绑定Node24.14.1，工具链检查首次失败后改用`node C:/Users/caozhen/AppData/Roaming/npm/node_modules/npm/bin/npm-cli.js`验证，不修改系统PATH或安装。

### 2026-12-29：CAE 新增 Middle Tone 与 Dark Tone 第二排卡片

- **亮点**：`CaeToneThdPage.tsx` 在Bright Tone/Bright Tone Ctrl后追加Middle Tone和Dark Tone，延续相同主题表格/底框/只读操作；默认两列两排且容器小于892px自动单列，布局按钮可切成单列，不会在宽屏将四卡排成一行。Middle轴计划292/293/294，Dark轴计划297/298/299，均以BV行/自身列轴按原数组连续切片，源码按钮各自定位三路径。
- **亮点**：四卡共用图片BV，Middle只取AE_TAG_DRV6_B2M与AE_TAG_HSV6_MT_THD，显示BV/B2M及MT_THD；Dark沿用图片B2D，只取`AE_TAG_HSV6_DT_THD`，显示DT_THD。两张新增表独立插值/高亮并保留一位小数，缺标签不借用其他卡的数据。沿现有通用表模型和load hook扩展常量，保留兼容API的b2d属性但明确其在Middle中为B2M列轴，没有复制计算/加载状态机或新增文档owner。
- **痛点/闭坑**：仅新增两个标题或复制原卡状态会混用BT/BTC矩阵、EXIF或高亮；四个静态hook各持独立路径身份/加载/错误，当前能力最多12项字段查询。任一卡失败不阻塞其他表，sourcePending不发旧handle/磁盘读取，切源/revision和卸载隔离迟到结果，图片pending同时遮蔽四卡旧坐标/结果；保存和热力图依旧明确未接入。共享模型单轴64/单卡4096项预算不变，新增容器布局只管CSS不创建observer。用户201.h新增六组只读探针为8/8/64、8/8/64，Node真实模型验证矩阵展平等于原文件值顺序，未将客户参数入库。
- **验证**：`isp7s-bright-tone-thd.test.mjs` **17/17通过**，新增Middle/Dark精确IPC、不同形状及插值、四卡独立EXIF/缺失/非法列轴/高亮/跳转、12项查询的异步隔离及pending、两列顺序与窄屏规则断言。完整Node **800/802通过**，仍仅ISP6S历史AST预算/NS声明指纹两项基线失败，不改预算/fixture。正确Node24.15.0/npm11.12.1入口的typecheck/toolchain:check/version:check通过；git diff --check通过（有LF/CRLF提示）；ISP6S受保护路径和ISP7S原HS实现无改动。
- **未验证**：未执行本地Cargo/Tauri/前端build、CI或Windows WebView四卡实际布局/主题/滚动/切图/源码跳转验收；本轮无Rust变更。未修改用户文件、未提交或推送，保留先前未提交CAE实现。

### 2026-12-29：CAE Bright Tone Ctrl 独立表格与BTC插值

- **亮点**：右侧HS Middle Area占位替换为Bright Tone Ctrl，行BV读取[4][318]、列B2D读取[4][319]、矩阵读取[4][320]，按原下标逐行填充；摘要坐标直接共用左卡已就绪的图片BV/B2D，BTC_THD记录值只取`AE_TAG_MTV6_MAINT_THD`，右值用Ctrl自身轴/矩阵双线性插值，显示一位小数，参与行列高亮独立。源码按钮按卡片跳转其各自三路径，主题/底框/布局和只读保存/热力图边界沿用左卡。
- **亮点**：`brightToneThd.ts` 接受明确路径计划，默认仍为原BT路径，Ctrl显式318/319/320；`useBrightToneThdTable.ts` 两实例独立维护当前表/加载/错误，快照身份加计划路径串，既防同源同revision换计划误复用，也避免新建等值对象反复查询。错误提示插值各卡真实路径；一张表缺失不清另一张表，也不从另一张表回退。
- **痛点/闭坑**：右卡不能仅复制标题或沿用左矩阵，EXIF记录值也不能误取旧MT或BT阈值。校验、单轴64/单表4096预算、缺角点拒计算、图片pending遮旧值、文件/capability/revision/计划切换隔离及卸载拒迟到结果继续复用；只有当前选中文件发起六次有界字段查询，不增加完成结果缓存或EXIF任务。用户201.h对应三组8/8/64项经只读探针和真实模型组装核对，64项展平等于源顺序，未将客户参数写入仓库。
- **验证**：`isp7s-bright-tone-thd.test.mjs`最终 **15/15通过**，新增Ctrl精确IPC与非方阵、计划切换/过时回填、真实双卡独立成功失败等回归；原JSX回归更新为独立轴/记录值/结果/源码定位，并验证缺Ctrl标签不借值和pending同时遮蔽。完整Node **798/800通过**，仍是已确认的ISP6S历史AST预算及NS指纹两项失败，未刷新预算/fixture。正确Node24.15.0/npm11.12.1入口的`typecheck`、`toolchain:check`、`version:check`通过；`git diff --check`通过（有LF/CRLF提示）；ISP6S受保护文件及ISP7S原HS实现无改动。
- **未验证**：未启动/重启用户应用、未本地Cargo/Tauri/前端build、未执行CI或WebView真实主题/切图/布局/源码跳转验收；本轮无Rust修改。未实现表格编辑保存或热力图；未提交/推送，保留前轮未提交CAE改动。

### 2026-12-29：Bright Tone LUT 改为原数组逐行排列并补表格底线

- **亮点**：`features/mtk/isp7s/ae/brightToneThd.ts` 取消错误转置，固定 `values[bvIndex][b2dIndex] = flat[bvIndex * b2d.length + b2dIndex]`，BV行/B2D列及数据路径保持原状，显示与插值共享同一校正矩阵。`isp7s.css` 在表格自身绘制与顶线相同的主题底线，保留末行单元格不画底线，避免双线；说明文字位于边框外，不再依靠卡片更下方外框代替表格底线。
- **痛点**：上一版把用户“交换行列”理解为保留旧坐标数值的矩阵转置，但参考图表明[4][289]本身应按当前BV行/B2D列解释，保留转置会让数据横纵串行。原测试只验证了错误存储假设的自洽性；本轮明确源索引映射，用非方阵、64项非对称方阵与独立线性函数补守，不以更新期望值代替格式证据。
- **闭坑**：轴头已正确，不得再交换[4][287]/[4][288]；应先按B2D轴长度连续切片，再由BV/B2D坐标定位参与节点。只读Python tree-sitter提取用户201.h三组8/8/64项，Node执行真实模型，首两行与用户第二张截图吻合且全部64项展平等于源顺序，BV1314/B2D4597结果2667.2；未将客户参数加入仓库。结果与旧转置版不同是修正矩阵后的实际变化，不能只改变表格文字不改计算。
- **验证**：先补/修回归，在旧实现得到12项中6失败（矩阵、插值、源坐标映射、方阵、底框、实际JSX），最小生产修复后 **12/12通过**。`typecheck`、正确Node24.15.0/npm11.12.1入口的`toolchain:check`、`version:check`通过；完整Node **795/797通过**，仍是ISP6S历史AST预算及NS声明指纹两项失败，不修改预算/fixture；`git diff --check`通过（有LF/CRLF提示）。维护说明同步更正旧的转置假设，历史记录保留。
- **未验证**：未运行Rust/Tauri/前端打包、CI或Windows WebView底线像素/主题/缩放验收；本轮无Rust修改，ISP6S和HS原有实现未改。未修改用户参数、未提交或推送，保留先前CAE双卡片未提交代码。

### 2026-12-28：Bright Tone 双卡片迁入 CAE 并交换表格方向

- **亮点**：双卡片 owner 从未提交的 `HsToneThdPage.tsx` 调整为 `CaeToneThdPage.tsx`，ImagePane 只在 CAE 图表模式挂载该组件，HS 恢复既有 ChartMapMode 的完整 HS 分支（该实现文件未修改）。左卡改为 Bright Tone，右侧 HS Middle Area 继续UI占位；源码定位名称改为 CAE.Bright Tone，并更新五语言动作提示。
- **亮点**：`brightToneThd.ts` 的矩阵统一为 values[BV][B2D]，行标题BV仍取[4][287]、列标题B2D仍取[4][288]；在加载边界将[4][289]原 B2D行/BV列的flat顺序转置，显示、双线性插值和参与行列高亮同时交换方向，每个原BV/B2D坐标的参数含义不变。表格renderer改为通用columns/columnLabel，避免将BV写死为横轴；中间卡占位布局不擅自换数据。
- **痛点**：只交换表头会让64项方阵看似正确但值落入错误坐标；新增非方阵每格坐标和独立 value=BV/10+B2D 的非节点插值测试。迁到默认CAE后，旧ImagePane目录测试仍假设默认会挂载通用Chart，首轮全量多一项失败；修测试显式选择MainT以保留原目录接线覆盖，CAE/HS路由另由新增断言核实，不改生产逻辑绕测试。
- **闭坑**：仅恢复ISP7S自身既有HS，不宣称其旧字段路径已完成新的ISP7S适配；CAE保留EXIF精确键、当前源capability/revision隔离、pending/加载错误防旧表，以及一位小数显示。未新增保存/热力图/第二卡片数据逻辑，未改用户参数文件和ISP6S路径。
- **验证**：`typecheck`通过；Bright Tone定向10/10、与目录测试集中19/19通过。完整Node最终 **793/795通过**，仍仅ISP6S历史AST预算及NS声明指纹两项失败；不调整预算/fixture。前一轮全量为792/795，多出的旧目录测试失败已按真实路由修正。未运行本地Rust/Tauri/前端build、CI或Windows桌面主题/切图/源码跳转视觉验收；本轮无Rust修改、未提交或推送。

### 2026-12-28：ISP7S Bright Tone THD 表格与插值首片

- **亮点**：HS 图表入口改由独立 `ImagePane/HsToneThdPage.tsx` 显示两卡：按用户标题 `Bringht Tone THD` 读取当前编号头的 `[4][287]` 横向BV、`[4][288]` 纵向B2D、`[4][289]` 行优先矩阵，右侧 HS Middle Area 仅UI空值。`features/mtk/isp7s/ae/brightToneThd.ts` 封装纯校验和双线性插值，EXIF只取 `AE_TAG_FACE_20_REAL_BV_X1000`、`AE_TAG_DRV6_B2D`、`AE_TAG_HSV6_BT_THD`；计算保持完整精度，最终一位小数。端点夹取、参与行列高亮、源码定位及双卡横/纵切换接通；保存/热力图明确禁用，暂不增加编辑协议。
- **痛点**：旧 HS Area 用纵BV/横EVD，直接换标题/字段会把方阵转置还不易看出；新模型明确 values[B2D][BV]，用非方阵测试守住轴方向。用户201.h只读语法检查三个路径各为8/8/64项，未把客户数据写入仓库。旧HS克隆页还会查询ISP6S路径，因此新的HS入口不挂载旧Target/Y/Weight/Area计算器，其他页面代码保留。
- **闭坑**：字段按精确数组下标组装，不按返回顺序、不丢弃无效项后移位；要求形状完整、有限且轴无重复，单轴64/矩阵4096预算，缺EXIF或参与角点返回无效，不补0、不重归一化。`useBrightToneThdTable.ts` 只请求当前parser能力的三个数组，路径/capability/revision切换及卸载拒迟到结果；dirty pending不读旧handle/盘，图片pending不使用暂存的前图EXIF，文档加载失败不显示旧表结果。数据为只读，不新建图片/文档缓存或第二保存owner。
- **验证**：新增 `tests/integration/isp7s-bright-tone-thd.test.mjs` 9/9通过，覆盖IPC精确路径、非方阵/预算/缺值、双线性/端点/降序/精度、旧请求/解析pending/卸载、实际HS JSX汇总/占位/布局/源码定位、ImagePane独立路由和五语言。正确Node24.15.0/npm11.12.1入口的 `typecheck`、`toolchain:check`、`version:check` 通过；最终完整Node **792/794通过**，仍是ISP6S历史AST预算/NS声明指纹两项，不改fixture或预算。一轮完整测试另出现clean的TEMP目录身份拒绝与预期错误文本不符，独立clean 37/37和再次完整回归均恢复，未改清理实现，未确定该次不稳定根因。`git diff --check`通过；ISP6S受保护页面/feature/store/schema及原选择栏无改动。
- **未验证**：未运行本地Cargo/Tauri/前端打包、未启动/重启用户应用、未执行CI或Windows WebView实际主题/缩放/切图视觉验收；本轮无Rust修改。未提交或推送。表格编辑保存、热力图及第二卡片参数/EXIF/算法等待后续需求，不声称已完成。

### 2026-12-28：ISP7S 标题栏主题背景与悬浮提示精简

- **亮点**：新增 `ImagePane/chartSurfaceStyles.ts`，复用 Normal Target 原有“品牌浅背景18% + 主背景”的语义混合色，统一 `ParaCheckMode` 文件名栏和 `AeChartTabs` 第三栏；当前浅色Fluent令牌计算为 #FCF4FB，深色仍为暗背景，不在页面固定浅色。Face 指标标题保留同一表达式，统一颜色入口；已选标签和保存按钮动作不改。
- **痛点**：仅删可见文字不能移除悬浮路径，需同时去掉详情文件名 strong 的 title 和参数数值列 td 的 title；移除ABL按钮若不处理旧保存值，会出现“CAE标签但正文仍ABL”。独立 chartTabs 删ABL，store 将旧ABL回退CAE，并取消ChartMap内部coerce列表中的ABL，避免恢复隐藏页面。
- **闭坑**：源码第二栏的文件名路径提示不在本次删除范围；详情参数编辑、来源版本校验、右键跳转及保存屏障保持原状，保存按钮仍保留独立动作提示。主题色验证为令牌代数/真实JSX样式断言，不是桌面像素验收；ISP6S受保护页面/业务/主题资源未修改。
- **验证**：`npm run typecheck`通过（实际用Node24.15.0显式执行全局npm入口）；新增主题/标签测试2项、原bcompare真实组件补充title断言，与图片匹配和ParamID相关集中19/19通过。完整Node **783/785通过**，仍仅ISP6S历史AST预算与NS声明指纹两项基线失败，不修改预算或fixture；`git diff --check`通过（有LF/CRLF提示）。
- **未验证**：未启动用户应用，未运行前端/Rust/Tauri打包、CI或实际WebView深浅主题/悬浮验收；未提交或推送本轮改动，保留前轮未提交的根目录/ParamID实现。

### 2026-12-28：ISP7S 根目录栏对齐与 ParamID 清单卡片

- **亮点**：`Isp7sSelectBar.tsx` / `useRootPickerAlignment.ts` 复用 MtkView 已有分隔线注册与回报通道，以 CSS 像素和 12px 间距计算根目录组件左右边缘，使其与源码卡片同宽；根栏 grid 只受测量结果影响、不反向调整工作区，ResizeObserver 在卸载/切占位标签时解绑，0.5px 阈值抑制重复发布。文案改为“设置项目参数根目录(支持拖拽)”，scanner 独立返回 project_directory 并保留原 directory 兼容字段，新保存显示 GL 根而非 ae 子目录。
- **亮点**：源卡第二栏移除可见 ae_group_ParamID 前缀并保留 aria-label；`workspaceLayout.ts` 提供 36px 统一常量供第三栏与图片表头使用。独立 chartTabs 将 Touch 标签改成 ParamID 并迁移旧保存值；`ParamIdPage.tsx` 用 ABL 风格的主题标题/分隔行/数值块只读显示本次目录清单，第一列为源文件每条数据行 // 后文字、第二列为逗号前数字，文件顺序与行号保持，按40行分卡，窄屏单列。
- **痛点**：ae_group_ParamID.h 是纯值/注释清单，不是旧 C 声明解析树；若从当前编号文件的图表 sections 推测会显示错误内容。新增 `config/isp7s_param_ids.rs` 在既有 scanner 顺序解码时解析该独立文件，不新增IO/命令/全目录解析缓存；清单与目录代次一起发布，缺失/空文件明确显示状态。只接受十进制uint32，不执行宏/表达式，忽略注释头/块注释，限制4096行及名称1024字节。用户真实清单只读核对为79行、ID 1–800、无空名称，没有把用户参数入库。
- **闭坑**：旧配置 ae_directory 指向 ae 仍可恢复，成功重扫后规范成项目根；ParamID 页面与当前编号选择分离，不新增保存/隐式跳转操作或第二文档 owner。ParamID 在无编号文件及源码映射模式也能显示，旧 Touch 图表不再通过标签挂载；根目录缺少清单不能借用上一项目内容。拖动/折叠/缩放的真实像素对齐和多卡可读性仍待桌面检查。
- **验证**：`isp7s-param-id-page.test.mjs` 新增7项，覆盖对齐几何、真实alignment hook测量/注册/清理、旧Touch迁移、真实ParamID JSX两列/换目录/空状态、ImagePane路由、项目根保存、样式与五语言入口；本地7/7通过。完整Node **781/783通过**，仍仅ISP6S历史AST预算及NS指纹两项失败，未刷新基准。`typecheck`通过；两个新增/修改的目录清单Rust文件 `rustfmt --check --edition 2021 --config skip_children=true` 通过。
- **未验证**：清单parser两项及scanner新增一项Rust单测未本地编译执行，待CI；未运行Cargo/Tauri/前端build，未访问新CI/远程、不提交或推送。未启动/重启用户应用、未实测Windows WebView深浅主题、拖拽/窗口移动/分栏及ParamID滚动；ISP6S页面/feature/store/资源和原IspSelectBar保持不变。

### 2026-12-28：ISP7S 选择器对齐、bcompare 路径与图片 AEDB 自动匹配

- **亮点**：新增独立 `Isp7sIspSelect.tsx`，以 140×32 主题化按钮/弹出列表替换默认 Select，保持与 ISP6S 选择器的背景、边框、圆角、悬浮及焦点风格一致；源参数第二栏改为与图片搜索栏一致的 32px，使用 small 下拉框和可访问的匹配状态。`ParaCheckMode.tsx` 的标题/跳转改用当前 `.h` 文件名；Isp7s.toml 的 HW/STAT/FLOW/METER/FACE/SMOOTH/SYNC/HDR/BV_OFFSET 九条路径按用户指定更新，且移除前缀猜测读取。
- **亮点**：`imageParamMatch.ts` 只读取精确 AE_TAG_AEDB_ID，`useImageAeParamMatch.ts` 复用已读取的选中图片数据，不新增 EXIF 请求。合法 ID 命中时经过原输入屏障和目录选择入口切换，实际 selectedId 一致才显示成功；未命中/缺失/非法值保持当前参数并提示。同一上下文手动选择不会被每次 render 覆盖，新图片/目录/revision 重新优先匹配；输入阻塞时提供重试。
- **痛点**：`useSelectedImageToml` 为防闪烁保留前一张图片的已完成数据，忽略 pending 会错用旧 AEDB ID；自动切换依赖不稳定的 headers/onSelect 又会与手动选择争抢。目录 hook 改为 memo 清单和稳定 Promise<boolean> 选择回执；匹配上下文/代次、卸载及手动动作撤销旧任务，并复查真实 mtkStore 选择/内容 revision，覆盖 store 已切图但 React 尚未提交新 render 的窗口。
- **闭坑**：不复制图片索引、文档草稿或保存队列；旧文件的比较提交继续校验 session/revision/path。新目录只是数值 ID 查找，不按相邻 ID 或其他 EXIF 字段猜测；重进工作区会恢复 EXIF 优先，没有额外持久化手动覆盖开关。用户提供的 401.h 九条路径通过只读 Python tree-sitter 探针均可找到，BV_OFFSET 为 -24；版本号与图片 EXIF 不一致仍应真实标红，不伪造相同值。ISP6S 页面、feature、视觉 store、原 schema 和 IspSelectBar 未修改。
- **验证**：新增匹配/异步资格/手动/重试/StrictMode、实际 bcompare 编辑跳转与过期拒绝、选择器交互及样式/i18n 测试 10/10，通过；与前轮目录测试集中 19/19。正确 Node 24.15.0/npm 11.12.1 的 `typecheck`、`toolchain:check`、`version:check` 通过；完整 Node **774/776 通过**，仍仅 ISP6S 历史 AST 预算和 NS 声明指纹两项基线失败，未刷新预算/fixture。`rustfmt --check --edition 2021 --config skip_children=true src-tauri/src/config/isp7s_schema.rs` 通过；新路径同步更新该 Rust 资源单测断言。
- **未验证**：Rust 编译/资源单测、真实 WebView 深浅主题/缩放及切图/保存交互未执行；未本地 Cargo/Tauri/前端打包、未启动/重启用户应用，未执行 CI。本轮保留前轮尚未提交改动，未修改 Tuning 文件，未提交或推送。

### 2026-12-28：ISP7S AE 目录导入、ParamID 选择与源码片段适配

- **亮点**：只读检查用户 `GL/ae/cstruct/ae_group_Param`，实际 81 个头文件（79 个编号片段、汇总头和 ID 清单），约 8.17 MB、ID 1–800。新增 `isp7s_ae_directory.rs` 顺序严格解码全部头并只返回轻量清单，接受 GL/ae/cstruct/目标目录四种入口，数值排序且拒重复 ID。独立 `Isp7sSelectBar` 取代 ISP7S 原 AE.cpp/DP 栏；目录与选中 ID 写入自己的 visual 字段，旧 ISP7S 单文件恢复跳过且成功导入时解除旧绑定。
- **亮点**：`ImagePane.tsx` 第二栏增加 `ae_group_ParamID` 下拉框，独立 `AeChartTabs` 移至第三栏并在图表/源码模式及空目录时保持可用；选择当前编号 `.h` 后进入原 canonical 文档/编辑保存链，不复制或拼接参数文件。ISP7S 删除 DP 属性、解析调用及覆盖确认组件，图片刷新改为原生重读；ISP6S 页面、feature、store、schema 和原 IspSelectBar 保持不变。
- **痛点**：用户头文件并非完整 C 声明，而是带标记的裸 `{...},` 片段；直接走旧 parser 无字段。新增 `cpp_parser/isp7s_fragment.rs` 窄适配，只对编号文件名、特定标记和首代码 token 为 `{` 的文件在内存补声明/替换末逗号，再恢复行号，列坐标与磁盘文本保持原样，dirty snapshot 同样经过该适配；普通 AE.cpp 仍调用原声明解析函数。Python 现成 tree-sitter 对 79 个用户编号文件独立只读语法探针均无 error，但它不是 Rust 应用执行证明。
- **闭坑**：原生扫描限制单进程一项、最多 4096 目录项/1024 头、单头 16 MiB/总 64 MiB，拒绝头文件符号链接和目录外目标；前端 loader 仅 active+latest，取消/过时错误不发布、卸载清理；StrictMode 重放时必须允许被取消的恢复再次启动。选择/导入走输入屏障，旧选择 callback 不能改变新目录；只解析当前文件，未提供的 CAE/ISP7S 数值映射不猜测。旧 host 缺少扫描命令，需要新 Tauri 产物验收。
- **验证**：新增目录/loader/hook/StrictMode/非活动页面隔离/实际工具栏与 ImagePane JSX 的 Node 回归 9/9 通过；完整 Node 测试最终为 764/766（此前两轮 762/764、763/765），仍是基线已确认的 ISP6S AST 预算和 NS Card 指纹两项失败，未调整基准。`typecheck`、正确 Node/npm 入口的 `toolchain:check`、`version:check` 通过；新增与修改的 ISP7S Rust 及 cpp_parser/mod 格式检查通过。lib/config/mod/parser 整文件格式仍有历史差异，HEAD 基线同样失败，不扩散格式化。
- **未验证**：Rust 新目录/片段四项单测及更新配置 round-trip 未本地编译运行；未本地 Cargo/Tauri/前端打包、未启动/重启用户应用，未执行 CI 或真实目录拖拽/保存/深浅主题桌面验收。未修改用户 Tuning 参数、未提交或推送本轮代码。

### 2026-12-28：ISP7S AE 独立业务复制与配置隔离

- **亮点**：新增 `views/mtk/isp7s/` 和 `features/mtk/isp7s/` 独立业务副本，图片列表、源码/图表卡片及 EXIF/bcompare 详情接入 `MtkView`；CAE 位于 MainT 之前且无猜测计算。独立 visual store、`isp7s_ae_visual`、`isp7s_image_table_columns`、Isp7s.toml/schema、列设置窗口/事件/历史键、自动布局 ID 及 CSS（含组件内样式）隔离，原 83 个 ISP6S 页面/feature/store/resource 文件逐字节摘要不变。
- **亮点**：底层图片服务、mtkStore 工作区索引、canonical documentStore、输入/保存/退出屏障、stateIo 写入队列及 StateRuntime 单一 writer 保持复用。新增列保存命令在独立 config 模块扩展原 StateStore，只在锁内修改 ISP7S 字段，不改原 ISP6S 列保存实现。顶部路径栏比例也独立，Tone/Pline 仍占位，未完成对端的选择同步开关隐藏。
- **痛点**：只换目录会漏掉列模式、跨窗事件、窗口 label、bootstrap、历史输入键以及组件注入 CSS。最初新增 Vite HTML 入口使固定构建契约测试失败，已改为沿原 HTML 的 ISP 路由转入独立装配，恢复原 Vite/HTML 字节且不改信任契约；原有闭环测试还需补真实新 store 接线，以及仅允许新增两条命令注册的旧快照比较。
- **闭坑**：公式与字段是当前 ISP6S 的初始副本，不冒称真实 ISP7S 数据已适配；同一实际源码或图片目录仍是同一磁盘资源。独立视觉 store 不是第二套文档权威；不要把公共保存保护也复制。后续业务改动仅在 ISP7S owner 及资源中维护；专题说明为 `docs/features/ISP7S_WORKSPACE.md`。
- **验证**：Node 24.15.0/npm 11.12.1 下（显式 `node <全局 npm-cli.js>`）`typecheck`、`toolchain:check`、`version:check` 通过。完整 `npm test` **755/757 通过**；2 项为 ISP6S 既有 ChartMap 96393>96142 AST 预算和 NS Card 声明指纹失败，独立 TEMP 导出基线 `9af86e100cf37def91d35e2d385d57d484c3a7ca` 用原两项测试同样复现，不提升预算、不刷新 fixture、不动 ISP6S。独立 ISP7S UI/列设置及持久化定向最终 30/30 通过；原持久化/入口/runtime 定向 37/37 通过。五份新增 Rust 文件及改动 state.rs 的 rustfmt 检查通过；lib/state_schema/mod 等整文件检查仍有历史差异，基线同样失败，不扩散格式化。
- **未验证**：3 项新 Rust 测试未本地编译执行，待 Windows CI；未运行前端/Rust/Tauri build、CI 或桌面视觉/文件交互验收。用户现有 npm 启动器绑定旧 Node 24.14.1，普通 toolchain:check 会失败，本轮用正确 Node 执行全局 npm CLI 验证，未修改系统 PATH/安装。新命令需新 Tauri 产物，旧 host 仅前端热更新不足以验收。

### 2026-12-25：ISP7S 工作区隔离基础核对（未完成）

- **亮点**：`scripts/workspace-persistence.test.mjs` 对真实 `mtkStore` 补充 ISP6S / ISP7S 的目录、源码路径及选择键隔离回归，确认不同 key 的基础状态互不覆盖。
- **痛点**：页面、列设置、视觉状态及 schema 仍绑定 ISP6S；基础 key 隔离不代表业务页面或持久化已隔离。用户要求的独立 ISP7S 页面尚未实现。
- **闭坑**：继续实施前需隔离视觉状态、列设置事件与持久化、schema 和 ISP7S 页面依赖，并验证同物理文件仍走现有安全写入链；不能把此测试当作桌面或完整功能验收。
- **验证**：`node --test scripts/workspace-persistence.test.mjs` 14/14 和 `npm run typecheck` 通过；未运行 Rust 编译、CI 或桌面验收。

### 2026-12-25：ISP7S 标签名称调整（功能尚未完成）

- **亮点**：`src/features/mtk/config/ispTabs.ts` 将 ISP7S 三个标签改为 AE、Tone、Pline，保留现有标签索引及待开发状态。
- **痛点**：ISP6S 页面除了组件外还绑定独立视觉状态、持久化、图片选择与源码解析；直接复制组件并复用 `isp6s_ae_visual` 会影响 ISP6S，不满足独立维护要求。
- **闭坑**：ISP7S 工作区、图片列表、EXIF/bcompare、CAE 及数据状态隔离均尚未实现；不得将标签改名描述为功能复制完成。
- **验证**：`npm run typecheck`、`git diff --check` 通过（有 LF/CRLF 提示）；桌面标签显示未实测。

### 2026-12-25：Face 底部贴边表格去除重复网格线

- **亮点**：`ChartMapMode.tsx` 根据实际行列标记 FaceProb、FDSZ_RA、FDDR_RA 的末行和末列；`globals.css` 仅在底部贴边表格移除相应底线和右线，由现有外层圆角卡片承担外框。
- **痛点**：编辑单元格和热力图命中数使用不同渲染分支，必须将标记传递给两者；独立 FDDR 表格不能受贴边规则影响。
- **闭坑**：仅通过 `.face-bottom-table-frame` 直接子元素生效，保留网格内部线、焦点 outline 和原有事件；真实深浅主题、缩放、折叠及末行交互需桌面验证。
- **验证**：`npm run typecheck` 通过；`node --test scripts/face-link-target.test.mjs` 102/102 通过，含边缘标记/样式静态断言和原热力图事件测试；`git diff --check` 通过（有 LF/CRLF 提示）。实际 WebView 视觉未实测。

### 2026-12-25：Face 表格与卡片改用单一外框

- **亮点**：`ChartMapMode.tsx` 中卡片底部嵌入表格只保留顶部分隔线，`globals.css` 让存在表格时的外层圆角卡片使用表格主题边框色，边界由同一外框负责；其他独立表格保留原框线。
- **痛点**：上一版在已有外框内额外内缩 1px 绘制第二条圆角线，用户截图明确显示两条边框分离；此前只检查样式声明而未实测视觉，不能证明效果正确。
- **闭坑**：移除内描边伪元素和额外末尾子元素圆角，避免嵌套双框；表格展开时 `:has()` 才切换边框色，须在 WebView 核对展开/折叠、深浅主题、缩放和表格最后一行网格线。
- **验证**：`npm run typecheck`、`node --test scripts/face-link-target.test.mjs`（101/101）及 `git diff --check` 通过（有 LF/CRLF 提示）；测试验证边框归属，未验证 WebView 像素效果。

### 2026-12-25：Face 底部表格内描边补强

- **亮点**：`ChartMapMode.tsx` 为 FDSZ_RA、FaceProb 和嵌入 FDDR_RA 表格接入 `face-bottom-table-frame`；`globals.css` 在表格内部用主题线色绘制不拦截指针的底部圆角描边。
- **痛点**：上次仅给嵌入 FDDR_RA 的表格本身加圆角，遗漏 Face Link Target 的 FDSZ_RA；新的截图表明 FLT_TH 仍有边框缺口。多层圆角裁剪及单元格背景叠加可能影响边框呈现，未实测渲染管线，不能声称已确认唯一根因。
- **闭坑**：描边内缩并保留 `pointer-events: none`，不改编辑/热力图事件；FaceProb 同处目标卡片底部也需覆盖。需在 WebView 中检查深浅主题、不同缩放下边线连续性及最下行交互。
- **验证**：`npm run typecheck`、`node --test scripts/face-link-target.test.mjs`（101/101）和 `git diff --check` 通过（有 LF/CRLF 提示）；新增静态测试检查三处接线、主题令牌和鼠标穿透，桌面视觉未实测。

### 2026-12-25：FBT_TH 内嵌表格底角边框

- **亮点**：`ChartMapMode.tsx` 对嵌入 FBT_TH / FLT_TH 的 FDDR_RA 表格单独设置底部 10px 圆角，沿用现有 `HS_WEIGHT_FRAME_BORDER` 主题边框，其他表格保持直角。
- **痛点**：外层卡片的圆角裁剪会截断内层直角表格框线，外壳边框与表格线颜色及位置也不相同；仅给外层圆角不能保证表格线沿圆弧延续。
- **闭坑**：只在 `embedded` 状态启用底角，保持表头直角和独立表格原状；卡片及表格嵌套裁剪的抗锯齿、深浅主题和窄宽度仍需桌面视觉复核。
- **验证**：`npm run typecheck` 通过；`node --test scripts/face-link-target.test.mjs` 100/100 通过，新增测试检查实际样式函数和嵌入调用；`git diff --check` 通过（有 LF/CRLF 提示）。实际 WebView 边框效果未实测。

### 2026-12-25：Face 卡片底角裁剪补强

- **亮点**：`ChartMapMode.tsx` 为 Face / Face_FLT 的目标、阈值和 FDTH/FDMINTH/OETH 外层卡片明确标记 `face-rounded-card`；`globals.css` 为外壳及末尾内容分别设置对称圆角，并保持外层裁剪，覆盖折叠时标题和展开时内容两种末尾结构。
- **痛点**：上次只调整外层半径，未单独处理末尾子元素的背景和边界；截图仍显示直角，但未取得运行窗口的计算样式，无法断定截图是否加载了最新代码或具体渲染原因。
- **闭坑**：不改内部嵌入卡片的拼接规则；圆角裁剪可能影响贴近边缘的内容或焦点，须在实际桌面以深浅主题、展开与折叠状态检查。
- **验证**：`npm run typecheck`、`node --test scripts/face-link-target.test.mjs`（99/99）和 `git diff --check` 通过（有 LF/CRLF 提示）；未在运行窗口确认截图问题已消失。

### 2026-12-25：Face 卡片四角圆角统一

- **亮点**：`ChartMapMode.tsx` 的 `faceTargetCardStyle` 将 Face 和 Face_FLT 外层目标卡片及阈值分组统一为 12px 四角，独立 FDDR 卡片继承同一半径。
- **痛点**：嵌入式公式和 FDDR 区块依赖自身零圆角拼接，不能直接删除其局部覆盖，否则会影响卡片内部连接。
- **闭坑**：保留 `faceDerivedTargetCardStyle` 和 `faceFddrEmbeddedCardStyle` 的零圆角，只调整外层卡片；展开、折叠及深浅主题的实际裁剪仍需桌面复核。
- **验证**：`npm run typecheck`、`node --test scripts/face-link-target.test.mjs`（99/99）、`git diff --check` 通过（有 LF/CRLF 提示）；桌面视觉未实测。

### 2026-12-25：MainT 三张卡片四角圆角统一

- **亮点**：`ChartMapMode.tsx` 的 Main Target、Main Target Threshold、MTWV 共享 `mainTCardStyle`，四角均使用原顶部的 12px 半径，并保留原有裁剪和主题背景。
- **痛点**：通用 `thresholdCardStyle` 也被其他页面使用，直接修改会扩大视觉影响范围。
- **闭坑**：仅覆盖 MainT 三个外层卡片，保留共享基础样式及其他页面；展开、折叠及深浅主题外观需桌面复核。
- **验证**：`npm run typecheck` 和 `git diff --check` 通过（有 LF/CRLF 提示）；桌面视觉未实测。

### 2026-12-25：未修改的保存图标使用主题色

- **亮点**：`chart/SourceTableSaveButton.tsx` 的未修改状态复用源码按钮的品牌前景色及背景，不再降低图标透明度；仍保持原生禁用，不响应保存或悬浮背景变化。
- **痛点**：仅移除图标透明度不够，原禁用样式仍会将前景设为禁用色；因此干净状态需复用启用样式的颜色，同时保留默认光标和 disabled 属性。
- **闭坑**：已修改状态、无保存回调和保存中禁用逻辑不变；未修改时原有 `hideWhenClean` 仍生效。
- **验证**：`npm run typecheck` 通过；`node --test tests/integration/ns-probability.test.mjs` 8/8 通过；`git diff --check` 通过（有 LF/CRLF 提示）。桌面深浅主题和悬浮效果未实测。

### 2026-12-25：未修改的保存按钮保留主题背景

- **亮点**：`chart/SourceTableSaveButton.tsx` 的共享保存按钮在未修改时保留与折叠按钮一致的 Background1，仅对保存图标降低透明度；已修改状态及保存事件保持原样。
- **痛点**：原先降低整颗按钮透明度使背景和边框一起变灰；Face 标题的禁用按钮规则还会覆盖内联背景。
- **闭坑**：`globals.css` 只对未修改保存按钮排除 Face 的禁用背景覆盖，其他禁用按钮不变；继续保留 `hideWhenClean` 既有隐藏行为。Touch 当前没有调用此保存按钮。
- **验证**：`npm run typecheck` 通过；`node --test tests/integration/ns-probability.test.mjs` 8/8 通过，含共享按钮干净、修改及隐藏状态；`git diff --check` 通过（有 LF/CRLF 提示）。深浅主题桌面视觉未实测。

### 2026-12-25：Face 与 Face_FLT 卡片图标按钮主题统一

- **亮点**：`ChartMapMode.tsx` 将两种 Face 页面表格、公式及指标卡片标题操作统一接入 `face-target-header-actions`；`globals.css` 使用主题背景、边框及悬浮令牌，并保留焦点提示。
- **痛点**：原标题按钮使用透明背景且强制移除边框，导致与其他图表卡片不同；热力图、散点及同步按钮的按下状态需要单独保留品牌色，不能统一覆盖为普通背景。
- **闭坑**：通过 `aria-pressed` 区分选中及悬浮状态，禁用按钮维持禁用背景；仅针对卡片标题中的直接按钮，不改表格轴操作与数据行为。
- **验证**：`npm run typecheck` 通过；`node --test scripts/face-link-target.test.mjs` 99/99 通过；`git diff --check` 通过（有 LF/CRLF 提示）。深浅主题、悬浮、焦点及桌面交互未实测。

### 2026-12-25：NS 卡片图标按钮主题统一

- **亮点**：`ChartMapMode.tsx` 和 `NsProbabilityCard.tsx` 的 NS 卡片折叠按钮复用 HS 同款主题背景，源码与保存按钮复用 `chart-card-action` 悬浮样式；NorT、BT、DT、Probability 与 Night Scene Target 标题操作保持一致。
- **痛点**：NS Probability 是独立组件，若只修改主图表文件会遗漏其折叠和源码按钮；保存按钮禁用状态须继续保留。
- **闭坑**：主题颜色沿用 Fluent 语义令牌，保留现有展开、跳转和保存事件；公式说明等非标题操作不改动。
- **验证**：`npm run typecheck` 通过；`node --test tests/integration/ns-probability.test.mjs` 7/7 通过；`git diff --check` 通过（有 LF/CRLF 提示）。深浅主题、悬浮和桌面交互未实测。

### 2026-12-25：MainT 卡片图标按钮主题统一

- **亮点**：`ChartMapMode.tsx` 将 MainT 折叠、源码、绑定与热力图按钮统一到 Touch 使用的主题背景样式；`SourceTableSaveButton.tsx` 允许 MainT 保存按钮接入同一悬浮样式，其他调用方保持原状。
- **痛点**：热力图按钮原先的 `undefined` 背景覆盖了默认值，启用状态仍需保留品牌色，不能让普通悬浮色遮蔽选中状态。
- **闭坑**：`globals.css` 对选中热力图单独使用品牌悬浮令牌，禁用按钮不触发悬浮；后续须核对选中、禁用和深浅主题。
- **验证**：`npm run typecheck` 和 `git diff --check` 通过（存在 LF/CRLF 提示）；桌面主题、悬浮及按钮交互未实测。

### 2026-12-25：Touch 卡片操作按钮背景统一

- **亮点**：`ChartMapMode.tsx` 的 Final Target 与 Touch Stable 折叠按钮复用源码按钮的 `groupSourceButtonStyle`，深浅主题均使用相同语义背景；`globals.css` 为两类按钮提供一致的主题悬浮反馈。
- **痛点**：原折叠按钮使用 Background3，源码按钮使用 Background1；内联背景需由悬浮规则显式覆盖。
- **闭坑**：保留禁用源码按钮的既有样式和状态，悬浮只作用于可用按钮；勿将浅色固定色写入深色主题。
- **验证**：`npm run typecheck` 通过；`git diff --check` 通过（存在 LF/CRLF 提示）。深浅主题和鼠标悬浮的桌面视觉效果未实测。

### 2026-12-25：P3 有限整理——测试归属、生成文件例外与长账本导航

- **亮点**：两份小型业务测试从 scripts 归位：更新元数据进入 `tests/integration/update-check.test.mjs`，图片列映射随 `TablePane/imageTableMapping.test.mjs` 维护；只改源码 URL，原断言与 harness 用固定 7f18155 文本摘要校验。旧路径不留重复发现的转发壳，大型 AST/跨模块历史测试按维护说明暂留。
- **亮点**：`scripts/test-suites.mjs` 统一 release/sync/plugin 原快速清单，三个 npm 命令均复用原自动发现器与 process.execPath 执行链；完整 npm test 不改成手工清单；插件 push/PR 过滤器同步补入 runner/catalog 与 runner 测试，防止清单迁出 package.json 后漏触发原验证链，执行步骤/权限/发布合同不改。新增 `test:suites`、`test:list -- --suite` 可核精确目标，未知名字、缺失/空/重复/发现范围外目标明确失败；TEMP 真子进程验证选择、失败传播与不运行无关测试。
- **亮点**：插件四份 gen/schemas 历史快照保持原字节和跟踪，`.gitignore` 仅放行这四份并忽略其他插件 gen 输出；主应用 gen 策略不变。核对插件 capability 的 editor schema 引用、build.rs、锁定 tauri-build 2.7.3 本地 ACL 生成源码及打包器排除 native；独立 TEMP Git 仓验证 ignore/例外/源码/密钥策略，不删除实际文件、扩权或改 clean。生成链路仅静态核对，不冒称新 CI 已验。
- **亮点**：新增 `MAINTENANCE.md` 统一测试 owner、快速子集、生成文件权威与后续删除门槛；ARCHITECTURE/账本增加导航，`index-lessons.mjs` 生成按月经验索引，不搬动/改写历史正文。新增 `docs:index`/`docs:check`，覆盖围栏模板、中文/行内代码/重复标题、无记录错误和真实 CLI 陈旧拒绝/定点生成/不改账本。完整测试检查索引同步和维护导航目标。
- **痛点/闭坑**：目录归位需同时维护 release 快速入口，否则全量绿也可能让子集失效；保留的是 npm 命令兼容，不是旧直接文件路径。四份 schema 仍是有意保留的历史例外，不是已经完成全生成目录取消跟踪；后续移除须另证干净检出生成/编辑器引用/插件打包。导航生成器只面向当前纯文本/行内代码标题，计算型 Markdown/HTML 渲染不在验证范围；每次新增账本记录须重新 docs:index，不能手改生成索引绕过检查。
- **验证**：P3 定向 29/29 通过，含测试迁移原文摘要、发现/子集/CLI、TEMP ignore、文档生成及链接/锚点。Node 24.15.0/npm 11.12.1 下完整 `npm test` **680/680 通过**；原命令 `release:test` **24/24**、`sync:test` **217/217**、`plugin:test` **9/9** 均通过。`toolchain:check`、`typecheck`、`version:check`、`docs:check`、`test:suites` 和 release 精确清单通过（实际继续用正确 Node 显式执行全局 npm CLI）；`git diff --check` 通过，仅已有 LF/CRLF 提示。统一发现 59→62 份 Node 文件（迁移两份净零、新增三份），无跳过；插件过滤器补齐后再次完整回归仍 680/680，通过 Python/PyYAML 解析四份工作流。未运行 Rust/Tauri/前端打包、CI、桌面验收。
- **边界**：不改应用生产 TS/Rust、依赖/锁文件、capability 或生成 schema 内容；plugin workflow 仅补上述路径过滤器，不改构建/发布步骤或权限。未结束用户进程、改全局环境、提交或推送。历史账本的候选与未验条目保持原样，不将旧 P2 的 Rust 待 CI 状态写成已关闭。

### 2026-12-25：P2 有限拆分——图表局部共享、运行时依赖图与缩略图解码叶子

- **亮点**：`ImagePane/chart/` 接管原 NS Card 的曲线/覆盖编辑网格、概率表单元格、共享保存按钮和样式；ChartMapMode 与 NS Card 直接消费这些模块，不再把 Card 当共享 barrel。`NsProbabilityCard.tsx` 约 1098→222 行，保留两项布局/组合职责，64 个原声明各有唯一 owner；从固定 69f03bd 原模块生成发射代码指纹，完整回归确认实现未变。保留原导出名称、数值精度、屏幕裁剪、dirty/save/输入 ACK/IME 与 observer 生命周期；新增缩小后 Card 的 1257 节点预算，不提高 P1 两项预算。
- **亮点**：`architecture-boundaries.mjs` 扩展静态重导出、inline type export、类型查询与字面量 import() 识别；本地运行时图先按真实 TS/TSX 文件名擦除类型，复用 tsconfig 的官方解析，再做强连通分量检查（含自环）。有类型擦除、generic TS、barrel/self cycle、共享叶子及坏语法负例，计算型动态路径/第三方内部图不冒称覆盖。共享 chart runtime 不能读 Card/controller、service/store/IPC，样式模块无运行时依赖。
- **亮点**：`image_scan/thumbnail_decode.rs` 原样迁出约 429 行解码/方向/EXIF/TIFF/COM/PNG 流程，仅暴露三个 pub(super) parent ports，`mod.rs` 约 2158→1733 行。原公共 API、EncodedThumbnail、预算、缓存与清理代次/锁/线程池/文件发布和 prepared metadata owner 保留；不新增依赖、权限、cache 或 executor。新叶子单独格式化，Node 对整个迁出块及未迁移 parent 做静态原文/字符串对照；新增 PNG、TurboJPEG 方向、大小端 EXIF/截断/越界三项 Rust 单测等待 CI。
- **痛点**：首次使用真实文件名做 TS 擦除时，`.d.ts` 无可发射输出导致 transpile Debug Failure，已将声明文件明确视为无运行时模块，并补回归，未将错误静默当成无环。Rust 静态等价首次被 rustfmt 的 use 成员排序触发；现仅独立规范化导入成员顺序/末尾分隔符并继续逐字比较所有字符串，不能顺手改算法、错误文本或 fallback。原 parent 的格式检查不通过，TEMP 中修改前同文件也 exit 1、有 98 处格式差异，未扩散整文件格式重写；stdin 方式只输出 diff 却返回 0，最终以真实 TEMP 文件复核基线，不拿错误退出码当通过。
- **闭坑**：局部共享模块不能重新依赖卡片实现或引入平行状态；指纹 fixture 不得为消除失败直接刷新，合法行为修改需明确审查。解码叶子不得访问缓存、代次、任务或文件发布；扫描/prepared/缓存其余拆分仍应沿实际 owner。Node 静态对照不是 Rust 执行，窄 React/测量适配不是 DOM/WebView2 验收；不将缩行数描述为已测 CPU/FPS/内存改善。
- **验证**：Node 24.15.0/npm 11.12.1 的完整 `npm test` **668/668 通过**（实际仍用正确 Node 显式运行全局 npm CLI）；`toolchain:check`、`typecheck`、`version:check` 通过。首轮前端定向 123/123、修正格式对照后的 Rust 边界静态 6/6 通过；新 `thumbnail_decode.rs` 的 `rustfmt --check --edition 2021 --config skip_children=true` 通过。`mod.rs` 相同检查未通过，历史基线差异如上；`git diff --check` 通过，仅既有 LF/CRLF 提示。
- **未验证**：未运行本地 Cargo/Tauri/前端打包，未执行新 SHA 的 CI、真实 COM/平台缩略图、窗口/托盘/安装包和桌面视觉验收；三项新增 Rust 单测尚未编译执行。未提交或推送本轮修改，未结束用户进程、修改全局 Node/PATH、安装新依赖或新增生成产物。

### 2026-12-25：P1 有限重构与 Node 24.15.0 基线

- **亮点**：新增 `src/services/appLifecycle.ts`，将隐藏/退出/重启的原输入 epoch、flush 与退出屏障编排从 `src/ipc/shell.ts` 原样迁出；原生命令改为明确的 `*Command` 传输入口，实际 UI 调用方只读 service。`ImagePane/contracts.ts` 统一五个原有编辑/导航类型，删除组件间类型绕行，不新增 store、任务队列、缓存或编辑协议。架构测试覆盖静态重导出、IPC→service 禁止、无保护命令的调用方、合同唯一归属，以及两个存量大文件/协调函数的运行时 AST 预算；预算不受类型、注释和压缩行数影响，但不是职责正确性的证明。
- **亮点**：`.node-version`、manifest/lock engines、四条工作流、当前 README/CONTRIBUTING/本地规则统一为 Node 24.15.0；保留 npm 11.12.1，升级 Node 类型到锁定的 24.19.5（仅另带 undici-types 变化）。新增 `toolchain:check` 检查脚本 Node、npm 启动器 Node 和 npm 版本；双源码审计使用 `workflow-tool/.node-version`，不改固定历史 L 的源/锁身份。npm/pnpm/Yarn 的取舍与后续迁移条件进入 `TOOLCHAIN.md` 及文档索引，没有进行未测的速度/内存收益宣称。
- **痛点**：本机 PATH 的 Node 为 24.15.0，npm 启动器却绑定 24.14.1；相邻安装目录自带 npm CLI 还为 11.11.0，与全局 prefix 的 11.12.1 不同。仅检查两个 `--version` 不足，因此最终用 24.15.0 显式执行全局 npm 11.12.1 CLI 验证，未改全局安装或 PATH。工作区 `npm ci` 因占用的 esbuild/native 模块 EPERM 失败；未终止进程，用正确 CLI 的 `install --ignore-scripts` 恢复依赖（仍有旧占用文件清理警告），不是把它冒称为成功 ci。
- **痛点/闭坑**：首轮全量 659 项中 658 过、1 失败，原因是 copy 边界测试逐字比较整个 ParamMapMode，误将纯类型迁出认作运行时变化。保留原 fixture，将该项改为完整 TypeScript 发射运行时代码比较，仍单独移除唯一既有 hover 差异；其他 hook/IPC/Rust 原文约束继续保留，类型归属由架构测试补守。新增实际 service+transport 的隐藏等待/IME/迟到 epoch/错误重试回归，原 quit/restart/operation 测试只换接线，不复制业务状态机。
- **闭坑**：以后 UI 隐藏/退出/重启必须从 appLifecycle 进入，不从 IPC 兼容重导出 service；共享合同直接从 contracts 导入。存量 AST 预算只在明确审查后调整，真实提取后下调，不能常规刷新掩盖新增职责。当前 Node 配置升级不等于已修正用户系统的 npm 启动器；正常 `npm run toolchain:check` 在旧启动器下应明确失败。历史账本中的 Node22 验证记录不改写为 Node24。
- **验证**：Node 24.15.0/npm 11.12.1 下完整 `npm test` 最终 **659/659 通过**；`npm run typecheck`、`npm run version:check`、`npm run toolchain:check` 通过（实际使用 `node <全局 npm-cli.js>` 入口）。P1 首次定向 56/56、修正后的 copy 定向 4/4 通过；Python/PyYAML 解析四份 workflow 通过；静态 TS import/re-export 图含类型的强连通分量检查无环。独立 TEMP 中正确工具链执行 `npm ci --ignore-scripts --no-audit --no-fund` 成功（247 包，锁文件逐字节未变，TEMP 已清理）；安装生命周期脚本有意未执行。`git diff --check` 通过；仅既有 LF/CRLF 提示。
- **未验证**：未运行本地前端打包、Rust/Tauri 编译、CI 或桌面 UI/托盘/安装包验收；不把 Node 测试、静态预算或类型迁移称为完整 ChartMap/TablePane 拆分。固定源审计在新 Node 下需重新运行，旧结果不代替新环境验收；系统启动器与被占用的旧依赖文件仍由用户在适当时机统一/关闭后清理。

### 2026-12-25：T本地候选——卡片参数绑定的迟到结果不能重置当前投影局部字段
**S残留P2/红证据**：正式独审执行MainT `applyBvBindings`旧handle读挂起→关闭panel→canonical peer在value前插other9→新line2投影已发布采用且合法value77→旧绑定回包又setEditableRows成line1→当前合法投影token接受88误改other。自有回归用真实hook/store/ImagePane、生产字段effect/绑定apply与实际替换helper复现ACK true/other88,value77；不是passive采用顺序问题，不以S335或用户视觉通过抵消。
**最小闭环**：只MainT BV/MID与Mtwv三个局部loader加窄请求receipt，捕获实际filePath/正文/字段props、S已发布代次所绑定的commit函数identity及panel实例状态，render即更新来源对象、effect撤旧请求；自身递增序号只许最新请求采用。成功、catch与finally所有结果路径均核同origin/序号/mounted，旧闭包连新请求也不能启动；空当前capability不读源。关闭按钮仍隐藏panel，但同时撤销未完成请求的局部采用资格（不宣称中止底层IPC/回滚已应用绑定）；卸载/切源/undo/新投影也撤销，原已完成匹配绑定正常。不恢复remount/清图/旧盘handle，不扩全局async框架。
**验证**：精确坏例修后旧回包不再把line2退成line1，之后合法88仅改value、other9保持，chart仍1mount/0unmount。新增三实际loader受控Promise矩阵核当前成功、同源两请求逆序、BV/MID共享最新序号、旧source/projection/字段/undo/handle、关闭重开、错误/finally不污染新loading/message、当前失败后恢复、卸载零setter及旧apply closure/无handle零读；真实局部state/effect/callback从生产AST执行，不复制正确算法。原19相关335保留，加新20文件集中388/388、tsc/version/diff过；真实DOM/Canvas/原生dev未验，不停重启用户进程，不本地Cargo/frontend/Tauri build。
**交付**：普通中文新T parentS本地冻结，四W2 WIP raw hash原样不stage，W非执行工具历史准保不重排。先T定向复审再准确push/CI，owner合main及本次既有plugin自动发布已准但不跳安全门禁，不改plugin YAML/manual补发布或主app发版；包额度未用、后续literal应用源显式更新，M3/物理alias/hardlink门禁保持。

### 2026-12-25：S本地候选——图表写资格必须等实际字段投影发布，不是只有parse handle就绪
**P2/修前红**：正式R独审发现`ImagePane`在hook tempReady后恢复当前onTextChange，但AE字段loader尚在途、保留MainT旧line/ordinal；同canonical peer在旧value前插`int other = 9;`后，旧value写77可true ACK并误改other。自有回归执行真实hook/store/完整ImagePane与ChartMap effect、实际MainT callback/替换helper，AE和完整Tone父组件均准确重现`other9/value1→other77/value1`；R319和用户视觉通过不能抵消此反例，不把Tone另报第二个新增缺陷。
**最小修**：窄`sourceProjection.ts`只描述session/revision/text/readPath/作用域/context及发布对象代次；AE所有11条通用文本替换路由、Tone commit统一捕获实际发布凭据，loader开始/失败撤销、成功与真实字段/result同时记录。当前handle/源正文/修订/作用域不匹配、旧对象代次或组件卸载都false ACK；回调固定旧凭据/旧commit，不借最新ref升级旧动作。AE再等发布render的passive采用边界才授可写，防保留卡的本地editable rows尚未采用新props时借新资格；Tone结果与字段在同组件发布。补Face/HS/Tone no-op路径也验资格，不因“值相同”绕过。NS既有origin、Para snapshot与六共享核心原样，R的同文档1mount/0unmount不回退。
**修后证据**：两个准确窗口均false ACK且文档仍other9/value1、保未接受77输入；新匹配投影发布后true ACK仅改value77且只增一次undo。补loader reject、旧load迟到、旧callback延后/同正文新代次、会话/修订/文本/handle/scope/context/pending各拒绝、全11通用路由实绑guard。连续三次编辑AE/Tone仍各1mount/0unmount、hook调用11/selector通知3，不吞peer通知或伪称DOM/FPS。集中19份相关335/335、tsc/version/diff过；独审TEMP只读不执行/改动，本地无Cargo/frontend/Tauri build、用户dev不重启/抢输入。
**交付门槛**：普通中文本地commit固定新S，parentR；四W2工具WIP raw hash不变且不stage，W已获准仅作为不执行历史随后续正常push保留。本轮仍不push/CI/ready/merge，先新固定S独审。owner已准本次合main触发现有plugin自动发布，不改YAML/停workflow或manual补发布；该授权不豁免本P2或准确新CI，不含主app签名/tag/release。原包literalL将来必须按已接受新应用源另更新，包额度/M3/物理alias等边界保持。

### 2026-12-25：R本地候选——单元格提交触发图表整棵卸载/重挂，不是应抑制所有render
**根因/历史**：`6cb21037a3c4640907f4b2143c02ba0e818dfad2`把`useSourceDraft.chartPath`在dirty且内存parse未ready时改为null（安全意图是不读旧盘/旧handle）；`ImagePane.tsx`却仍以Boolean(chartPath)决定整个ChartMap/Tone子树存在，导致每次接受patch→共享draft revision变化→120ms debounce/parse窗口卸载图表→新handle后重挂。main固定b934同处保留展示路径，没有这个空值窗口；不能将用户看到的整片闪烁打发为React普通render或猜StrictMode/HMR，也不把该局部证据冒充App根全树profiler结论。
**最小修**：不改store/parse/patch/IME/保存或回退旧handle；ImagePane将同文档chart挂载与当前parse能力分离，明确pending且旧通用投影写入返回false，chart仍收到空能力而非旧盘路径；ChartMap/Tone pending effect不发源IPC/不清卡数据，原cleanup继续拒旧异步，新handle就绪仍加载；presentation identity用原文档/session/tab，不用每个parse handle作lifetime，真正document loadVersion变化则按sessionId+loadVersion重建，避免reimport携旧投影。不是全树memo或私有草稿。
**真实定向证据**：新增测试执行真实useSourceDraft/共享store/patch/input buffer与完整ImagePane JSX，现有hook调度/平台/子图表是受控stub，没有新DOM依赖。AE和Tone各3次接受编辑，修前pane-hook render调用11、selector通知3、chart分支mount4/unmount3；修后render仍11/通知仍3、mount1/unmount0，证明消除卸载而非压掉正确通知。其余覆盖同canonical peer更新/异文档不通知、parse失败只读保持、旧async拒、实际loader新handle发布、IME/Enter-blur、undo/redo与R保存后R+1仍dirty、真正reload重置。原仅sessionId key的中途负例暴露loadVersion重载需重建，已补；初版pending callback可undefined被tsc拒后改显式false ACK，不弱原必需接口。
**验证/边界**：集中19份相关测试319/319、tsc --noEmit/version --check/diff通过，未重跑无关522全集，用户已有dev未停止/重启/抢输入；未用DOM/真实Canvas/WebView profiler，所以实际用户画面仍待其现dev手动复验，不捏造帧率/内存或根App重绘次数。四份未审W2工具WIP原始hash完全保留不stage；新应用R祖先含本地未push工具W024e17c，先只本地固定交监督决定远端对象范围，禁止顺带push/CI/包run。后续包literalL必须另按新应用候选更新，M3/物理alias/main合入/ready/发布门禁不变，无本地Cargo/frontend/Tauri build/app/客户文件或系统操作。

### 2026-12-25：L本地候选——clean安全Git查询强制真实对象，关闭replace refs误删反例
**主因/P1**：正式K独审证实I→J过滤`GIT_NO_REPLACE_OBJECTS=1`后反而重新启用本地replace refs；已提交`dist/keep-source`被仅暂存删除、HEAD被替换为空tree时，即使root/index正确，J/K的`ls-tree HEAD`仍漏掉真实已提交文件并exit0误删。不是CI路径映射漏洞，也不能由原clean23/独立12绿抵消；扩展亲验I在父变量未设时也可删，故不能只把该变量保留给调用方决定。
**最小关闭**：仅统一Git helper每次安全查询显式加Git全局`--no-replace-objects`，强制top/index/HEAD verify/HEAD tree四调用使用真实对象，不依赖父变量1/未设/0；保留J的仓库/index/object/命令配置子env隔离、普通配置文件和父env，K非零BigInt dev/ino同目录守卫及全部allowlist/track/protected/link/全预检/删除core原文不变，不扩展CLI入口或权限/依赖。
**真实红绿/oracle**：自有TEMP由固定I/J/K Git对象和本L源码复制实际CLI，提交source→replace为空tree→仅暂存删除，父变量1/未设/0共12次；I未设误删、1/0拒绝保留，J/K各三次全误删，L三次全拒绝且七候选内八哨兵逐字节保持、refs与index字节不变。仓内新增12项真实CLI矩阵覆盖普通HEAD、replace HEAD、replace index、replace叠加全Git污染及三种父值，另正例在replace存在时仍实际预览/清理仅未跟踪产物、refs/index/source不变；观察真实子Git而不模拟Git结果的测试核四查询强制选项/隔离及父环境不变。先于实现的K红为六项真实哨兵丢失，另强制query断言红；最初query探针曾因Windows裸路径`--import`失败，改为file URL后重新得到缺强制选项的真实红，不把首轮harness错误算产品缺陷。
**alias证据纠偏**：K账本原“实际CLI沿junction可预览”过强，原argv/模块realpath入口可导致alias CLI exit0且无输出，不能证明执行过rootguard；本轮只修测试oracle为实际`cleanProject(alias)`返回候选/日志/字节以及删除动作，真实路径CLI另核实际删除输出，不新增alias CLI执行功能。正式独审的真实导出函数alias补测同层级支持rootguard，不证明旧runner两profile为同目录。
**验证/门槛**：本地clean37/37（保原23项的有效防线并纠正alias证据、加14项）、tsc --noEmit、version --check、diff及相对K的完整生产源码最小差异检查通过，未重跑无关全量；固定本地L/证据见交棒，不push/dispatch/rerun或第三CI，先由小白对新固定SHA定向复核再决定一次准确WindowsCI。I/J Validate失败、原build/Cargo skipped及当前无runner物理identity仍未关闭，主app notice/已知工具/M3/hardlink门槛不减，不ready/合main/release/tag。12树清理已依owner另授权完成，本记录不重开/恢复/删除旧树或M1工具，不改审查TEMP/父env/global配置/凭据，不本地Cargo/frontend/Tauri build/app/客户系统操作。

### 2026-12-25：J准确CI再次失败——根目录身份不能靠两次realpath拼写相等
**新事实**：Validate51701752470/head61eb6f15已FAILURE，Node505中486过/19失败；新诊断显示root与Git top有不同profile路径拼写，ignoredGitContext=[]。因此上批Git上下文隔离虽有本地红绿，未关闭本Windows现象，不能再报running或把污染认作CI根因。该日志没有两个目录的物理ID，已结束runner的映射本机不能凭用户名/basename证明，未访问转述中的其他用户路径。
**本地证据/最小候选**：自有TEMP真实junction与目标的Node OS-backed BigInt dev+ino相同且非零，另两个同basename有效repo的ino不同；真实junction的rootguard行为以导出`cleanProject(alias)`补测为证；原alias argv CLI仅exit0且无输出、不证明执行过预览（L阶段证据纠偏），真实路径CLI另证可清理，真异root的本地core.worktree重定向被拒，实际嵌套repo/protected/tracked/link及原GIT污染负例保留。根安全检查改为清理前两边均为目录且非零device+inode精确相同，不对用户名/内容/大小/时间猜同根，不一律lowercase放宽；元数据缺失/异常/零值拒绝，并输出root/top各identity诊断，不读异根目录内容。既有候选link拒绝/白名单/track/预检/删除逻辑不变，J的子进程环境隔离也保留。
**未验/门槛**：本地clean23/23（保原J20项断言、加3项真实alias/异根/嵌套repo）、tsc/version/diff和原删除core/环境隔离原文检查通过，未重跑无关全集。这仅是安全的本地物理身份核证候选，不声称已证明原CI两条路径相同，更不是J失败已关闭；无法取有效身份就fail-closed。按监督先本地定向/静态审查，不push或第三次盲CI，原I/J失败历史保留，原I build/Cargo skipped不改写。Node stat device+inode不是新产品canonical/file-ID合并策略，不扩大app/系统/权限或清理范围。

### 2026-12-25：综合I准确CI失败——clean的Git仓库上下文隔离
**准确失败**：PR11 head `d9a938dd` / runner synthetic `1afd31b9`（tree等I）的Validate51699407289在Node499中486过/13失败，13项均main clean fixture被“脚本根目录不是Git工作区根目录”提前遮蔽；不是13个应用业务缺陷。精确jobs API显示npm build与cargo test均skipped，不能说该I已跑Rust。旧日志没有root/top或GIT环境实际值，不能把本地可复现污染写成CI已证唯一根因。
**已证机制/最小修复**：自有TEMP中原实际CLI继承GIT_WORK_TREE或GIT_DIR/WORK_TREE会让`git -C root`报告另一个root，继承GIT_INDEX_FILE可隐去本仓保护索引；新真实CLI反例在原I四项失败。仅Git元数据子进程剔除仓库/worktree/index/object/ref选择及命令注入GIT_CONFIG_COUNT/KEY/VALUE/PARAMETERS等上下文，不改process.env/HOME/PATH、正常Git配置文件/凭据或系统safe.directory。仍严格realpath后根相等/项目名/索引+HEAD/受保护名/link/全预检，绝不放宽路径字符串；错误补root/reportedTop/top和被忽略键名，不输出环境值。
**测试**：原14项所有安全断言保留，仅fixture自身Git setup用隔离子环境防外部index写入；新增6项含真实复制CLI从外cwd运行的污染repo/inline-config、alternate-index保护、nested/wrong-project、protected/junction、正常config文件保留及坏配置failclosed、父环境不变。原未修复I在TEMP对新4项CLI回归0过/4失败，新clean定向20/20；这证明具体防线改进，不虚称已取得原runner环境值或已闭CI。
**关闭门槛**：本批集中全Node505/505（51文件、concurrency=1）、tsc/version/diff与原14测试/完整保护core原文逆校验通过；固定新J/准确新CI另见交接，准确J WindowsCI才确定原现象是否关闭，若仍失败按新增实际路径诊断再定因，不盲rerun/继续猜。不动YAML/依赖/app/Rust/清理白名单，不在真实项目执行clean、旧树清理或M1工具/notice操作。

### 2026-12-24：方案A唯一隔离集成（非合入main）
**双基线**：累计已验S=`10e91391a23e1e757f690748170ace6d088780e5`，协调者本次实时GitHub refs API核定M=`b9341091a023ed663c1df1bd29417be25f20085f`，merge-base=`00d3627fdd643d8803414dd332e8cb63c6e89ad0`；只在Orca新integration分支一次merge固定M，不逐PR重复merge/cherry-pick，也不改main/旧树。开工Git连接reset与API TLS timeout由协调者正常连接补证M，未迁凭据或改网络。
**实际冲突**：仅本账本顶部并行新增记录冲突；完整保留S全部M1/A3/A4/C1/A5/copy记录与M两条v0.2.20/清理脚本记录，不选ours/theirs丢历史。代码/布局/公式无冲突；main独有三提交实际仅版本/更新说明、发布文档与clean工具/README，保版本0.2.20和原锁，不运行version:sync或升级依赖。只执行clean的合成TEMP测试，不运行项目clean/删除任何旧树或材料。
**验证/边界**：一次集中完整Node499/499（51文件、concurrency=1）、tsc/version/diff通过；237份TS/TSX/Rust源码及原50份Node测试逐字等S，main九份新增/版本/说明文件逐字等M，JS/Cargo依赖条目不变；双方账本新增块和共同后缀完整保留。无生产源码格式变化，不重跑/扩散原Rust历史格式差异，不本地Cargo/frontend/Tauri build/app；固定I准确SHA/独审/CI由报告记录，旧分片绿不替I，主app制品notice/M3门禁未满足前不ready、不合main/发布。条件清理旧树须在本I独审/CI接受后另核活跃任务、dirty/独有材料/可恢复引用，只准Orca正规安全删除；M1工具独有提交不可冒认已集成，当前不清理。

### 2026-12-24：Copy自身partial闭环与precommit清理诊断
**亮点**：不是只沿原save/helper绿；私有具体operation seam让新/已有target真实穿copy编码/verify/token到原safe_replace，TEMP实际改变删/改/replace/hardlink/cleanup后置条件，原helper/wire/权限不重做。成功commit后的清理warning仍成功，失败finally释放不删恢复材料，主operation native_code和辅助cleanup码明确分开。
**痛点**：原copy precommit失败后let_=remove忽略了清理失败，实际temp仍存但response.recovery空。目标recovery pin原本仅lease级，finally release后新prepare是新snapshot，不能修一点就宣称跨按钮永久禁用；另UI路径虽完整进Error.message，但truncate span无全文hover。
**闭坑**：只对真正created+仍存file的清理失败转已有recovery_required/自有temp路径，同token拒重放；primary native没有就仍None、cleanup码仅辅助message。服务测试锁release后材料保留/旧token无效/fresh prepare重新冲突-no-clobber-budget、partial缺target不自动恢复source/旧target，实际typed模板→SaveAs catch→span/title不丢主码路径；title只鼠标全文，不冒复制或键盘/原生已验；prior lookup err与后发恢复actionMessage并存时，title合并两个已有全文而不改可视优先级，完整组件红绿验证主码/路径不被旧err遮蔽。无持久索引/新状态或权限改造。
**验证**：原相关Node40/40；新增Rust13服务TEMP测试本地未编译运行，Node真实hook/UI和静态只补链，最终集中与准确新SHA CI另见报告；无本地Cargo/build/app/客户system操作。监督原A3单卡纠偏同本片必要账本更新，不另派全卡/新writer，copy/hardlink/集成/制品notice/M3真欠项不减。

### 2026-12-24：A5 StateStore runtime六文件有限闭环
**亮点**：先列真实caller：三command写/flush及lib退出，其他只读snapshot/path不动；AppState唯一StateRuntime与读者共享同Arc<StateStore>，服务只同步mutation/write与writer，host仅一个cancel槽、原200ms/abort/flush锁序照搬，没有通用executor或第二debouncer。实际快捷键/窗口命令其他顺序原文不变。
**痛点**：只搬spawn到host但保服务另一个cancel槽会产生双owner；反过来全command重构会扩散风险。本片选择六必要文件，保持mutation发生在schedule等待之前、flush持cancel锁同步等writer，不能承诺已进入同步write可物理abort。并发测试用真实Mutex排队/同步门和有限timeout，不用JS模拟或时间猜测谁先排队。
**闭坑**：原完整源码快照静态比较同步service core与搬出方法，三command/lib逆路由全文相同；原workspace/state断言仅调用API改接host，bootstrap6后缀原文不变。新Rust6项实际Tauri任务/Tokio Mutex/原writer/TEMP覆盖排程/取消/200ms/失败恢复与clone共享；Node静态不冒认Rust运行。退出具名类型与import一起回归，保原19aa失败历史教训。
**验证**：改前相关Node36/36，最终集中/准确SHA/CI见交棒；state.rs可格式化检查，其他历史格式基线不扩散。无本地Cargo/build/app/客户系统/新依赖权限，完整canonical/hardlink/copy/M3余项保留，不称完整A5或A验收。

### 2026-12-24：A5 metadata_source叶子错误三文件有限边界
**亮点**：先核全部直接caller与callee签名，JPEG reader仅std I/O、decoder仅String错误，所以leaf可真实移除平台AppError依赖而不改解码器。host在error.rs显式一对一映回原Io/Invalid/NotFound/Other；完整mod只重导出类型、EXIF caller完全不改，原问号和内部and_then链沿原位置转换。
**痛点**：叶子不需要承担host错误Display/Serialize，若再实现一套格式就会变成重复权威；原native decode失败与JPEG文件I/O/UTF8 invalid前缀不同，不能统一成“metadata error”。首次静态snapshot经读取预览截断导致完整mod对照失败，随即改从精确父Git对象完整捕获并核字节，不把预览当完整oracle。
**闭坑**：完整父leaf主体除错误类型名/已明确rustfmt闭包块逐token原样且所有字符串保持，原host enum/Serialize逐字不变，mod/exif全文对照锁cache/batch/progress/owner。Rust10项新回归测host Display/JSON原变体/native code、实际TEMP错误/成功/native decoder进度与真实batch空map容错；Node只静态不冒认Rust运行。
**验证**：原相关Node57/57；最终集中定向/type/version/rustfmt/diff及固定SHA/准确CI见报告，本地无Cargo/真实app/客户系统权限。leaf仍复用父reader/progress/decoder，不谎称独立crate纯化或A5全部完成，runtime/fullcase/hardlink/copy/M3余项保留。

### 2026-12-24：19aa bootstrap P1编译回归——退出flush类型仍需StateStore导入
**根因**：实施方把启动改成AppState::load_store后误删lib的StateStore import，但完整lib的ExitRequested仍用 `Arc<StateStore>`。准确19aa Windows CI51557383077报E0425、lib/lib-test未编译，六项新Rust未执行；这是本批代码P1构建阻断，不是网络/fixture，也不以旧Node468或fmt抵消。
**修复**：只恢复原 `use crate::config::{LocaleCatalog, StateStore};`，不删类型注解或退出flush、不改bootstrap/runtime/错误。原静态逆替换曾把import删除列为允许差异，导致即使退出源码原文不变也漏名字作用域；新检查只允许bootstrap call变化并要求完整lib等父，另锁ExitRequested注解/import/flush先于exit授权，删除import的变异必须被该静态检查拒绝。
**验证**：先新增断言在19aa得到3过/2失败红证据，再恢复import做相关Node、tsc/version/diff定向收敛；具体新SHA/命令及准确新CI回执见报告。静态scope不是通用Rust解析/编译，修复后仍需准确新SHA真实编译及六bootstrap/旧workspace-state测试逐项确认；保19aa失败历史，不rerun旧run。
**边界**：仅lib一行、必要静态回归及本账本；未本地Cargo/build/app/真实配置或系统操作，不动error叶子/runtime/A5余项、原PR6/main/M1/tool，无依赖/YAML/权限变化。

### 2026-12-24：A5 StateStore bootstrap三文件有限边界
**亮点**：AppHandle只留既有AppState host wrapper，lib实际调用 `AppState::load_store`，再按原snapshot shortcuts→new/manage顺序初始化唯一store。路径服务已有load_development/load_paths不重做；具体build-mode/manifest/executable/fallback参数让debug/release可用TEMP同一实现验证，不引全局AppPaths或执行器。
**痛点**：只搬函数若顺手把AppState构造提前到shortcuts snapshot前，会造成不必要启动顺序差异；本片最终保留原顺序。只测试纯路径字符串又覆盖不到真实fallback/migration，所以Rust用实际StateStore TEMP，但不谎称Node静态已运行Rust。baseline state_file/lib本身不满足整文件rustfmt，不能为一小切扩散历史格式化。
**闭坑**：完整原state_file恢复仅三处允许差异后逐字相同（含debounce/flush/writer/原测试），原路径装配分派只参数化与rustfmt闭包括号差异，lib其余内容不变。新6项Rust覆盖debug/release、preferred/legacy/user、阻塞parent、坏TOML失败/保文件、defaults与共享store；原workspace并发/flush fixtures不改、无cwd/ACL/真用户配置操作。
**验证**：原相关Node31/31、收敛35/35（新增4项静态不是Rust），集中最终/固定SHA/CI见交棒；新state.rs rustfmt通过，state_file/lib baseline和改后均有原整文件格式差异且不扩散。无本地Cargo/build/app，JoinHandle/200ms runtime及error/metadata等余界明确未完，不称A5全hostfree。

### 2026-12-24：A5首有限片——HiViewer只读source/sequence接纳规则
**亮点**：只提真正混合的两分支到同目录 `admission.rs`，原connection保Map、原hub保pending，规则只借 `&HashMap`、无平台依赖或新权威。protocol校验已无Tauri、command已薄，不为迁移再拆一层；纯规则通过不伪装业务accepted ACK。
**痛点**：原sequence是在reserve/emit之前推进；busy/发送失败/timeout以后同sequence仍旧，这是原可观察重试语义，提取时不能“修好”成失败回滚。只测纯返回值也不能证明host真实调用或原owner/timing未变。
**闭坑**：提取前保存完整原host/协议和原hub tests；源边界回归把新call/import逆替换后与整段原生产host逐字比较，规则仅参数名/格式变化、只读依赖与原两hub断言不变也锁定。Rust新增定值golden及实际hub/oneshot的容量/取消/应用正负ACK/timeout late-completion，不抄第二状态机；post-admission snapshot测试不冒充真实Tauri emit。
**验证**：原相关Node37/37，收敛Node40/40；它们含前端与静态边界而非Rust运行。最终集中检查/准确SHA和新CI见交棒报告，本地仅rustfmt，不Cargo/build/app/客户文件；Rust7项新回归待精确CI。A5 error/paths/metadata、完整canonical/hardlink、copy及M3余项不删、不称全A完成。

### 2026-12-24：C1-P2 fresh remount误判旧canonical记录（有限修复候选）
**根因**：原guard把 `key === requested` 一律视为legacy raw split；当显示字符串本来恰等旧可信canonical A、fresh resolve已变B时，保留的A dirty会阻止B加载，而显示为A/./的同过程可通过。这是P2活性/声明路径不对称，不是已发生dirty丢失或误写的P1。
**修复**：只在旧baseline仍精确绑定其自身key时，把它识别为保留的旧canonical文档而非新target的split证据；baseline指向当前target的任何异key记录照旧拒绝，requested同key但baseline缺失/不匹配自身key仍保守拒绝。mounted reimport拒retarget、open绑定比较、generation/previous与所有历史/lease/预算逻辑均不改，不引入新identity抽象或历史自动合并。
**验证**：真实store/hook/typed API新增canonical-equal和dot alias两正例、旧A dirty/undo/token完整保留、多reader共享B且mounted A仍拒重定向、legacy/未知/不一致baseline两dirty负例、read期间新增split及resolve/open mismatch拒adopt/释放。改前实测canonical-equal read仍1次，修后恢复2次；相关128/128，原审查者TEMP补充仅替换运行时import指向当前模块重放7/7（不是独审接受），集中全量/类型/版本与固定SHA见交棒报告。
**边界**：只修C1-P2，不修改Rust/保存语义/权限/依赖或fullcase/hardlink/A5；392原准确CI成功不作为新SHA通过，symlink/case/跨卷UNVERIFIED保持，无本地Cargo或原生操作。

### 2026-12-24：C1 host可证同canonical路径共享首有限片
**亮点**：现文件服务窄resolve不读正文/占baseline，typed IPC返回真实OS路径；原documentStore在同generation和captured previous session下共享一个在途read，正文/历史/dirty/reader/reservation仍同权威。每reader只持display/canonical轻量绑定，ImagePane真实binding也分离展示与disk/parse身份；同alias保存R时peer接受R+1不误清dirty。
**痛点**：只在open返回后再rekey不能保证并发alias一次load；仅按path/generation复用Promise又会把peer已替换session后的新请求错误join到旧previous，定向旧finally测试实际发现后补previous identity守卫。旧测试“两个reader必有两次read”已不是新合同，必须改平台门控/异步推进而不能删存活、取消、budget和lease断言。解析虽无正文也须有限接纳，取消不等于native invoke终止。
**闭坑**：resolve→retain canonical reader→原共享load ticket，open返回canonical不符拒adopt并只释放自己lease；最后reader离开撤票、旧finally不能删除新ticket，原dirty与history不丢。已知raw/canonical分裂记录拒冲突不选winner。旧read/ACK/parse handle、R/R+1、alias reimport/重定向/删源、容量/64 resolution限额与实际ImagePane binding以完整hook/store/typed服务链覆盖；源path写入目标仍由baseline确认，不跟随最后展示alias。
**验证**：改前Node22相关110/110；最终定向/全量/tsc/version/rustfmt/diff与固定SHA见交棒。新增Rust TEMP只待精确CI，现权限symlink/跨卷relative/case-sensitive分支不可用时明确未验，不修改系统权限或cwd；无本地Cargo/build/app/客户文件。
**边界**：精确OS canonical路径共享不等于Windows全大小写或hardlink/file-ID统一；不lowercase、不按内容猜、不因atomic replace换file-ID重置逻辑session、不做全链接原位保存。完整别名/host/copy/M3原范围保留，无第二Rust草稿/store/cache框架或新依赖。

### 2026-12-24：A4 后继有限片——保 source index 的排序规则 / loader 边界
**亮点**：实际 TablePane 直接导入 feature `sortRules.ts` / `sortLoader.ts`，旧 `imageTableSort.ts` 仅 facade；纯 parser/comparator 无 import，loader 只注入现 readBatch、runtime 只依赖 parser。没有全局任务/cache/第二状态权威，原 loader 状态机和页面展示 gate 均原样。
**痛点**：稳定排序的身份是当前 dataset 原 `i`，不是筛选后位置或路径；同路径新 entries/revision 和同显示列新公式不能借旧 snapshot 背书。方向属于显示，不是字段载入版本；把整个 sortState 放进读取 effect 会重新全表 IPC。仅测迁出函数不能证明页面仍注入同模块或保留门禁。
**闭坑**：先加载完整原模块捕获 parser/排序 golden；可控 Promise 测完整 loader 的 1024 边界、active+latest、旧结果/旧错误、dataset/revision/source 更替、方向复用及8N预算。页面 scoped 测试由真实 import 解析绑定，执行原 initializer、effect及依赖数组、sortedRows callback/gate；不抄一份“正确版”effect，也不把 scoped 测试声称为整页 DOM/StrictMode 覆盖。编译前后 AST 自审只允许 import/type文档边界变化。
**验证**：现成绝对路径 Node22、隔离区锁定 npm ci ignore-scripts，改前相关49/49；集中最终结果及固定SHA/远端CI见交棒报告。未本地 Cargo/frontend/Tauri build、未测原生性能/内存下降，未改公式/排序语义/Rust或复查旧42d6 run；新候选不能借旧绿，完整M2/A余项仍在。

### 2026-12-24：A4 首子切片——有界 AST 与旧列设置 adapter
**亮点**：实际 TablePane / 独立列配置窗口直接接 `features/mtk/isp6s/imageTable/`；tokenizer、编译的 AST、依赖键和 lookup 求值分离，没有页面/store/IPC/localStorage runtime import 或第二缓存/持久化权威。legacy storage 只读 adapter 保留旧 key/schema/异常容错；真正保存继续走原 stateIo queue/host 迁移。旧模块仅薄重导出。
**痛点**：旧 recognition/显示不是完全同一文法合同：abs/log2 的多参数 recognition 拒绝但历史渲染取首参；算术 dependency 在语法非法时仍词法收集，AEGain 特判与 raw key 又不受公式预算限制。不能为了统一 parser 顺手收紧旧数据。原长度为 trim/去等号后 256 UTF-16 单元、64 token，并非字节或新深度限额。
**闭坑**：改前实际加载完整模块捕获 golden，覆盖舍入/负零/非有限中间值、缺失、join/list/alias/首次去重及 legacy 异常/失败恢复；固定 seed 的 12,000 输入完整 base 模块差分，未复制公式当 oracle。AST 编译语法失败不调用原无意义的部分 lookup，显示仍 `-`；合法 AST 的 lookup 顺序/重复/缺失短路保持。完整列配置窗口真实 edit/recognition → 原 stateIo save/flush、TablePane 原 renderer 与 import 边界均有测试；不把所选 renderer 声称为整页 DOM 覆盖。
**验证**：显式现成 Node v22.24.0，隔离区按锁 npm ci --ignore-scripts --no-audit --no-fund；原定向 40/40。集中全量/类型/版本与准确 SHA/CI 见交接报告；无本地 Cargo/frontend/Tauri build、新依赖/锁变更、客户文件或系统操作。排序规则/调度、canonical/A5 与原生桌面仍未交付，不称 A4 全完。

### 2026-12-24：A3 NS Probability 单卡纵切（代码候选，未独审/原生）
**亮点**：生产 `ChartMapMode` 的 `nsProb` 已调用独立 `NsProbabilityCard.tsx` / `useNsProbabilityController.ts`；`nsProbabilityProjection.ts` 复用既有 AE 纯计算，输出数值概率/轴，不把 SVG/命中/视口塞入领域数据。共享数值格与样式只移出一份继续复用，未建第二 store/trait/依赖框架。
**痛点**：旧卡以 `sourceDraftTextRef.current` 和局部 ordinal 替换全文，字段投影本身缺少 session/revision 来源；重复 token、旧异步结果与新 render 之间必须显式区分。原数值算法的 `100 * .14` 实为 `14.000000000000002`，一位显示可为 `-0.0`；等价提取不能按“更好看”改 golden 或舍入。
**闭坑**：查询前捕获并保留原正文/版本，只有路径/版本对齐的来源可编辑；`nsProbabilityPatch` 验证 UTF-8 范围与 expectedText 后把完整事务交原 onPatch/store，全批拒旧、一次 undo，不把旧投影按最新正文重定位。输入格原严格 ACK/冻结 callback/IME/Enter-blur/Escape/action receipt 状态机未改，完整模块测试从真实 View 逐层取实际事件到同一 store；未复制一个“正确版” controller。CRLF 测试分别验证原始 patch 不变换行与既有 DocumentSession 的 LF 草稿/CRLF 序列化，不能错误要求 draft 直接存 CRLF。
**验证**：eab52895ff91bac863208669ed530621c13f9dac 隔离区先跑相关现存 150/150；新增 golden/patch/真实控件链与集中全量、类型、版本结果及固定 SHA 见交接报告。AST 对照有 98 个移出声明忽略 export/空白后完全相同；六个变化声明为卡装配/回调类型、数值 chart-data 调用、来源类型和查询 origin，非算法重写。远端 gh 首次 DNS 失败，token 真伪未定；协调者接手精确候选 CI，未 push/dispatch/改 YAML/登录或系统配置。Windows CI、实际 React DOM/StrictMode/WebView2 IME、视觉/退出/安装原生均未执行；本地未 Cargo/frontend/Tauri build，客户文件/主线/M1/工具分支未触碰。

### 2026-12-24：独立审查 R4——SaveAs 完整 operation 纳入退出所有权
**亮点**：Save/SaveAs在第一个await前同步登记operation，覆盖flush/capture、prepare、内部队列、ACK/cache及目标lease收尾，32项/估算载荷64MiB有界；drain等待operation和底层queue，operation内部只等自己的工作、不调用drain等自身。最终fence后原子封存operation及queue接纳，host失败才恢复，已发起prepare不可能在授权后新启动copy。
**痛点**：c14原383通过与Windows编译绿不覆盖prepare之前没有queue计数的窗口；小白同registry完整hook与quit/restart/install的clean/dirty六组合证实host可先获准，root.inert/epoch单点并非后台Promise取消。
**闭坑**：真实三入口六组合等待prepare、copy、finally lease收尾；新增普通Save等待post-ACK清理、prepare/copy失败与重试、取消/host失败恢复、新operation在settings期间完成或仍pending均撤销旧fence、嵌套path队列无自等、接纳容量/最终封存拒新。R2 capture前复验及在途R+1不变；SaveAs文件选择dialog尚未调用hook时不算磁盘operation，但迟到返回调用hook也会在封存接纳处拒绝，不能启动prepare。
**验证**：同一registry/store/queue生产模块定向及固定SHA CI由阶段报告记录，预算WIP不混入本修复；无原生退出/安装或客户文件损坏复现，不自行关闭R4。

### 2026-12-24：编辑闭环总逻辑文本预算（独立小切片，canonical未动）
**亮点**：唯一生产documentStore对open/edit/patch/travel/save发布统一接64MiB逻辑UTF16去重载荷与32MiB单文本上限，覆盖current/saved/initial/past/future及在途load/parse/save快照引用；同值primitive字符串只计一次，不将持有者数量当重复正文。拒绝不发布候选状态，仅成功接纳时淘汰clean未挂载且无lease的会话，并由统一baseline回收适配释放token。
**痛点**：只限制每会话history不能限制16个会话的总保留文本；只看当前store又会漏算取消后仍在途的解析/读请求、已清redo但仍保存的snapshot。异步owner lease须等真正settle，而不是卸载就提前清账；保存R的text已预留，ACK不会为新增savedText突然超额拒绝或误清R+1。
**闭坑**：字段patch拼接前核结果长度，过大全文在差分adapter前拒绝；所有预算拒绝返回实际capacity而非ACK或伪装stale，保原dirty/history及控件未接受文本。临时reservation最多64，加载ticket、parse timer/active/latest、save/SaveAs成功失败与取消各有释放路径；测试通过小限额的同一store工厂避免制造大内存压力，生产仍只有一个默认store。
**边界**：这是按内容去重的逻辑载荷，不是JS/WebView硬heap上限；JS无法证明相等字符串物理共享，rope/编码副本、React旧闭包、控件未接受大输入及Rust独立cache/磁盘baseline另有生命周期，不能声称都被64MiB物理限额覆盖。canonical/大小写/链接身份本轮完全未改，按协调收敛指令留原范围待后续，不暗称别名统一。
**验证**：真实预算store及hook/load/parse/save定向43/43；最终一次生产全量/类型/版本及准确SHA CI由阶段报告记录，无本地Cargo/frontend/Tauri build、客户文件或原生验收。

### 2026-12-24：独立审查 R3——ACK 与迟到 UI 动作的权限分离
**亮点**：input buffer增加动作凭据，捕获输入generation与渲染source/field/callback投影；四类右键在真正jump/preview前复验，卸载、Escape/新输入、props或callback换代均撤销，即使flush是clean/no-op已resolved true。Tone在preview后、jump前再验，不给旧submitted换最新callback背书。
**痛点**：原R1/R2已由小白固定独审关闭，但ba20引入的异步then未覆盖clean快路径；仅提交ACK的generation检查不能撤销已resolved true后的迟到jump，不能用400绿CI抵消该新P2。
**闭坑**：四类各测clean右键后立即unmount/value换代/callback换代，旧jump与Tone preview均0；有效双右键正常各jump且无虚构commit。新增纯动作票据回归，保原R1/R2、IME/Escape/void与真实hook/patch/save回归；本修复独立于预算WIP。
**验证**：定向实际控件/旧Tone harness36/36；完整生产树、类型/版本及固定SHA CI另报，原生DOM/IME未验证。

### 2026-12-24：真实导航与受控退出入口屏障（待独审/原生验收）
**亮点**：沿现MemoryRouter实际useNavigate调用方及SideNav链接守卫，不引入不支持的useBlocker或更换router；MTK ISP/tab/file、AE/Tone tab、source模式/跳转走同一输入屏障。external sync同步ACK入口在任何路由/选择mutation前拒绝未接受输入。Shell click capture保护非法输入不被折叠卸载，明确标识的实际Save按钮仍交各自hook flush，不能把按钮屏障变成无法保存。
**痛点**：只在quit helper加检查覆盖不了Rust tray直接exit/restart；现tray只restore+emit，主WebView确认后才调用受控quit_app/restart_app。关闭、快捷键、tray、更新install接实际入口；下载完成不代表仍可安装，install前重新核屏障。
**闭坑**：退出先flush、drain所有观察到的文档写，再核input epoch/pending、不可变draft身份和write epoch；异步dirty放弃确认/settings flush后再核，任何新输入（即使恢复clean）、新save或revision变更均拒绝。SaveAs副本不清原dirty。最终host动作开始令主root inert，成功后保持到退出，IPC失败恢复交互；不自动保存/丢历史或删除恢复副本。写drain失败先等待其他队列settle，再保留原恢复诊断拒绝退出。
**验证**：新增真实入口矩阵覆盖MemoryRouter调用/SideNav、ISP/tab/file、mode/source/card tab、external sync、close/shortcut/tray quit/restart、真实updater、异步确认/settings/写等待窗口及最终host失败恢复；Rust tray无直接exit/restart静态断言、close_cmds rustfmt通过。固定SHA WindowsCI、原生窗口/IME/updater与独立审查另报，不能从Node绿推断完整A完成。

### 2026-12-24：独立审查 R2——flush 凭据在 snapshot/IPC 前同步复验
**亮点**：保存flush记录input epoch；await返回后立即同步检查epoch与全体settled，再捕获snapshot。原文件/副本实际IPC开始前再次检查；SaveAs准备目标期间新输入阻止copy且finally释放目标lease。
**痛点**：2e37160只在flush函数内部检查，返回到hook snapshot之间可由queueMicrotask注册新IME，已接受正文仍可送入save/prepare。多加await不能消除TOCTOU，必须在真正使用凭据处同步核验。
**闭坑**：真实hook/registry回归覆盖Save与SaveAs在微任务中新增IME、变化后又恢复settled、SaveAs prepare期间输入；均无越权服务调用/保原历史dirty。已经开始IPC的R不再复验旧epoch：其后真实注册控件接受R+1，R的ACK仍成功且只推进R的savedText，R+1保持dirty。
**验证**：本地显式Node22真实hook专项和完整生产树结果由阶段报告记录；不做原生微任务时序外推，不将本修复称完整导航/退出或A验收。

### 2026-12-24：独立审查 R1——右键不能给旧输入重新授权
**亮点**：四类数值控件的右键提交与Enter/blur统一调用冻结来源的buffer.flush，并等待严格ACK后才源码跳转；拒绝时不回退、不跳转、不改peer正文。Para保存去掉pendingCommitRef直接commit旁路，始终调用实际hook保存，非法输入走既有五语言错误。
**痛点**：2e37160原360通过仍遗漏四个右键旁路；独审实际复现保留旧3、peer改4后新render的commit让4变3，甚至真实patch/save IPC后clean。保留input不等于保留来源，必须覆盖所有提交入口。
**闭坑**：新增四类peer更新后右键拒绝/保输入/不跳转、Escape后可恢复跳转；完整Para模块+真实useSourceDraft/store/patch/save链确认拒绝保存旧3，显式取消后只保存peer4。R2保存flush→snapshot微任务窗口另修，不用本修复覆盖其未关闭状态。
**验证**：显式Node22生产树定向及完整结果在阶段报告；原生焦点/IME未验证，导航/退出WIP不混入本修复。

### 2026-12-24：真实控件 ACK 与保存快照前输入屏障
**亮点**：Mtwv、通用数值、ParaCheck、Tone独立数值格和SourceCodeView接入真实输入hook；onCommit/onTextChange必须返回实际boolean接受，void不再视为ACK。首个未接受输入固定其来源commit回调，新投影不能给旧输入重新背书；拒绝保留input，Escape显式取消，Enter/blur共享ACK。Source compositionEnd只有实际接受后才清本地文本。
**痛点**：原Mtwv未编辑值不能跟随props，Tone旧effect会覆盖焦点中输入；旧Chart/Tone父回调在失败时仍更新局部投影并返回成功。现previous-value guard与接受后才更新局部投影同时修正，不能只换一个底层helper。
**闭坑**：保存/另存先flush再取snapshot，undo/redo/restore对未接受输入或IME安全拒绝并提示Enter/Escape；保存失败历史/dirty合同保持。旧AST测试注入真实hook/状态机，新增五类控件实际事件、stale rejection、IME与清理测试及真实useSourceDraft保存/历史回归，不用空mock或archive绿覆盖生产树失败。
**验证**：Node22定向结果与完整生产树结果由阶段报告记录；导航/退出/更新入口仍另一个切片，原生React/IME/桌面未验，不称完整A已完成。

### 2026-12-24：Windows TEMP fixture 同时钟刻度碰撞
**亮点**：`image_prepared_reads.rs` 使用进程内原子序号加时间命名，并以 `create_dir` 实际保留命名；只有 AlreadyExists 有界换名，不删除已有目录或重试业务测试。
**痛点**：98479d2 精确 Validate 51481640664 在 fixture 创建行出现 Os183；并行测试同 PID，仅使用 SystemTime 纳秒显示值并不保证 Windows 时钟分辨率或唯一性，尚未开始图片业务就发生碰撞。
**闭坑**：新增同 nonce 的16线程 fixture 测试，预建首候选并重置计数器，确认所有新目录唯一且原 sentinel 保留；原业务断言不删改。该行为待新 SHA Windows CI，未本地 Cargo。
**验证**：受影响文件 `rustfmt --check --edition 2021` 通过；无新增依赖、生产算法或客户数据改动。

### 2026-12-22：输入屏障第一小切片——瞬态注册与异步ACK状态机
**亮点**：`inputBuffers.ts`仅注册控件flush回调，不创建第二文档store；全局预检任何IME composition即拒绝整道屏障。单控件Enter/blur/屏障复用一个in-flight ACK，输入代次变化、Escape或卸载使迟到ACK失效；同步调用commit，避免微任务前正文被新输入替换。
**痛点**：仅检查session clean无法发现未提交控件文本；仅按字符串去重不能隔离异步ACK。必须同时保留输入、等待ACK、检测注册/输入代次变化，不能导航后才发现未提交。
**闭坑**：纯状态机8项行为测试覆盖clean会话未提交输入、全局IME预检、双触发、Escape、修改/卸载期间ACK、非法/抛错/拒绝、异步期间新注册、undo后再次编辑；真实控件/保存/路由/关闭/更新接线仍为下一独立切片，不能称输入屏障已交付。
**验证**：现成Node22.24.0定向8/8通过；不运行本地Cargo或前端打包。原控件接入WIP保留未混入本提交，原生IME/桌面未验收。

### 2026-12-22：F10 CI闭坑——异步State命令的Result与结构化DTO分层
**亮点**：`parse_source_snapshot`返回`AppResult<SourceSnapshotResponse>`满足Tauri异步State借用合同；busy/capacity/parse/task仍放在`Ok`内解析后的DTO，前端既有status解包和有限重试保持不变。
**痛点**：876f369的Windows Validate 51051144956真实失败为E0277/E0597，Node340/340与build成功不能证明Rust命令宏可编译；不是环境故障，不直接rerun旧提交。
**闭坑**：新增Rust resolved DTO序列化回归覆盖busy/capacity/ok身份，保留前端真实IPC适配测试；修复独立提交，不混入输入屏障WIP。准确新SHA的Rust编译及快照行为测试仍须CI。
**验证**：显式现成Node22.24.0定向4/4、typecheck/version、受影响Rust rustfmt与diff-check通过；保留输入屏障WIP的完整工作树338/340，失败两项均为旧AST提取控件测试未注入WIP新增的useSourceInputBuffer，不能声称完整工作树全绿。独立修复SHA由CI验证，无本地Cargo、前端打包、原生桌面或客户参数验证。

### 2026-12-22：F10——服务端写前有界解析接纳与有限重试
**亮点**：完整String到达command后、任何await前先验证16MiB上限并try_admit，无全正文Semaphore等待队列；全局仅一个accepted任务，permit移动到blocking worker，IPC future取消不提前释放。响应明确ok/busy/error，busy携120ms建议；前端每owner仍一active一latest pending，busy最多两次有界延迟重试，过期任务不重试/不覆盖新结果。
**痛点**：原缓存32项/估算32MiB只限制已解析驻留，per-view限流不能防反复挂卸跨owner排队；在await acquire之前已接收正文需独立接纳治理。不能声称Tauri反序列化前就没有瞬时分配，本实现保证服务端不保留无限待处理正文。
**闭坑**：Rust单测超限先拒、128跨owner拥塞快速busy且bytes不增、worker持permit直到完成、drop后容量恢复；Node测结构化busy/capacity/身份DTO、最多两次重试与最新pending、取消释放。非实际MB压力测量；输入屏障WIP不混入固定修复提交。
**验证**：显式Node22固定树完整回归/typecheck与Rust静态结果由阶段报告记录；Windows新SHA CI另报，未本地Cargo/Tauri构建。F9精确93d99b6 CI51049384640已success且pin测试ok，不重跑旧CI。

### 2026-12-22：F9——原子pin内存source/AST pair
**亮点**：parser cache提供一次锁内pin，返回source与parsed的Arc不可变pair；card_source命令在同一个blocking任务内pin后resolve，owner release只撤销新lookup，不让正在定位的pair失效。
**痛点**：先await get(parsed)、再await source(handle)之间可被view cleanup释放handle，导致同一请求读到一半过期。必须固定一对同snapshot对象，而不是延后释放或建立第二草稿权威。
**闭坑**：Rust回归pin后release，确认新lookup失败但已pin pair仍可完成关键词定位；Node/静态不代替对应SHA Windows行为测试。输入屏障WIP独立不混入修复。
**验证**：相关Rust静态及固定CI结果另报；未本地Cargo/Tauri构建、未做原生所有时序证明。

### 2026-12-22：F8——UTF-8范围转换保留FEFF字符语义
**亮点**：事务patch的fatal UTF8解码使用ignoreBOM=true，保留源文本前导/中段FEFF，不让prefix/token/suffix解码各自把FEFF当传输BOM吞掉。完整文本adapter保证apply结果与调用者after逐字符相等，不仅给prefix长度补1。
**痛点**：独立审查用真实hook复现前导FEFF后数字编辑位置偏移，错误内容仍可走保存ACK；这属于已确认编辑正确性P1，不是用绿CI即可抵消。BOM文件层编码与文档内FEFF字符必须分开。
**闭坑**：新增前导/中段/恰含FEFF范围、中文emoji/CRLF、插入删除FEFF的纯模块回归，以及真实hook编辑/保存内容/ACK clean回归。固定提交独立于输入屏障WIP；不将修复称为完整A1/全Unicode证明。
**验证**：显式Node22定向21/21通过，固定SHA完整回归及CI另报；不对客户参数试验，不本地Cargo/Tauri构建。

### 2026-12-22：A1——内存源码快照与来源版本事务patch
**亮点**：实际useSourceDraft不再写明文临时解析文件，parse_source_snapshot复用parser::parse_source返回document/session/revision+不可变handle，所有既有cpp查询与card_source可读内存快照；前端120ms合并、每owner一active一latest pending，Rust单任务和32项/估算32MiB预算，取消/旧结果明确release。sourcePatches纯模块先验证整批UTF8 range/expectedText/来源session+revision后事务提交，通用输入/字段adapter与ParaCheckMode显式来源投影均接真实store，不新建第二草稿权威。
**痛点**：仅将临时文件改成String仍会让card_source继续磁盘read，故将解析与source读取一致适配；只debounce不能阻止慢invoke积压，增加latest-only调度并回收迟到句柄。DOM UTF16差分不能切断代理对，patch必须校验UTF8字符边界且stale时整批拒绝。原cpp adapter受影响文件rustfmt仅格式化、不变算法。
**闭坑**：真实hook+fake timer测试合并/取消/失败恢复/旧handle释放，纯patch测试批量全成全拒/范围重叠/expectedText/emoji；其他卡片内部字段来源仍需A3逐卡审计，通用差分adapter不等于全部业务位置已证明。旧write_temp_text_file兼容API未删但src生产调用已无；不触历史临时文件。IME/输入关闭屏障/总草稿预算/canonical alias及copy自身partial故障矩阵仍未完成。
**验证**：显式Node22.24.0 typecheck/version与336/336通过，相关Rust rustfmt静态通过；新增Rust snapshot测试由对应SHA WindowsCI执行，本地无Cargo/Tauri构建。已核d7d9caf两个CI success：Validate51042444297（lib126passed/2ignored，lease/SaveAs各命名用例ok）、插件51042444323；它们不代本内存解析新代码CI或原生StrictMode/IME/桌面验收。

### 2026-12-22：CI闭坑——结构化错误DTO的所有构造分支必须同步
**亮点**：Windows CI在271afd3发现text_cmds.rs两个task错误构造缺native_code/recovery，按CI精确行号补齐，不运行本地Cargo或改依赖绕过。
**痛点**：F4曾在独立暂存内容补字段，但lease/SaveAs工作树仍保留两处旧构造；随后独立提交时重新带回，Node与rustfmt均不能检查Rust类型完整性。后续不得将部分暂存后的工作树误认成完全承接已提交更改。
**闭坑**：新增结构化错误后审计所有DocumentResponse::Error构造；完整Rust编译与测试以修复SHA对应Windows CI为准，不能用旧F4绿灯。271afd3 CI失败链接51040783752保留，不隐瞒失败或声称环境问题。
**验证**：相关Rust静态通过，修复后CI另报；没有本地Cargo/Tauri构建、系统修复或新增依赖。

### 2026-12-22：SaveAs不得绕过另一个已打开文档的基线
**亮点**：文件服务在SaveAs实际提交前拒绝具有活动磁盘baseline的目标（same-source另有明确错误），避免把另一文档已打开/已编辑的文件当普通覆盖目标。用户切到该文档保存或选新名字；不暗中retarget当前session，原undo/dirty不变。
**痛点**：仅校验SaveAs目标磁盘快照仍可能绕过应用内另一session的保存基线。当前canonical路径可识别的活动目标保守拒绝，尚未把hardlink别名认作同身份；该剩余边界不冒称已解决。
**闭坑**：Windows TEMP测试打开源和另一目标，SaveAs拒绝且目标字节不变，目标原token仍能正常保存。错误补齐既有五语言；禁止以“副本”名义写入同路径或已打开目标。完整canonical alias/输入屏障/内存parse仍后续A1工作。
**验证**：本地Node22完整回归与Rust静态检查见阶段报告；Rust新增行为等后续Windows CI，不运行本地Cargo/Tauri。

### 2026-12-22：A2——独立文件lease与安全SaveAs副本
**亮点**：每个open独立磁盘token，取消/输家/容量拒绝回包在finally释放自己未采用lease，重载淘汰只释放旧token，旧release不伤新保存ACK。`prepare_document_copy/save_document_copy`接入真实另存入口，不再直接write_text_file；已有目标按快照复核+安全替换，新目标同目录hard-link no-clobber，目标token始终finally释放。沿用“另存副本”语义：原session路径、ID、undo、dirty不变，非暗中rename。
**痛点**：按路径共享单token会让取消读取伤到另一个reader的有效基线；另存提示不能继续绕回旧直写API。新目标发布必须防检查后出现的覆盖竞态，不支持hard-link的文件系统只能failclosed。已有目标security descriptor不同于源则保守拒绝，不能为成功而扩大权限；新目标默认UTF8，已有目标保持其编码，混合换行复制策略见进度文档。
**闭坑**：Node新增lease取消/输家/淘汰与容量拒绝释放、SaveAs成功/冲突均不清dirty/retarget；Rust TEMP新增独立lease/旧release、64次取消释放、已有目标冲突/新目标出现/same-source/UTF16目标/混合换行副本。真实IPC响应遗失仍可能留下有界lease，完整断线回收未做；内存parse/patch、输入屏障、总草稿预算/canonical alias与A3-A6仍待完成，客户参数禁用不因本切片解除。
**验证**：显式Node v22.24.0类型/版本与328/328测试通过、受影响Rust rustfmt通过；本地未执行Cargo/Tauri构建。F4固定fba4f91 Windows CI 51033414854通过；F5固定430889a CI 51037215097通过DACL/保护位/普通native错误及EFS属性策略，但未测非owner/NULL空DACL/真实EFS。最新lease/SaveAs的固定SHA CI结果在阶段报告单列，不用旧绿灯代替。

### 2026-12-22：F6补充——恢复token身份绑定与写前总artifact预算
**亮点**：恢复查询先绑定token到已知canonical身份；目标消失仍可用其已知路径重试获取诊断，不同文件/任意缺失路径/unknown token均conflict且不泄露其他文件恢复路径。保存写replacement前按new temp+old backup预检，统计同目录全部`.luxe-*.tmp/.bak`的16项/64MiB上限，commit前再核预算，不自动删唯一副本。
**痛点**：先前仅按token找recovery而没核请求path；备份预算不含replacement且在写后执行，显式reload后重复失败可累积temp。预算须在任何新敏感字节写入前保留本次空间，而不是仅限制cache或bak。
**闭坑**：TEMP正负例覆盖A缺失重试保原码/资料、B-tokenA、A-tokenB、unknown无资料；16个bak满额后20次open/save不新增文件，64MiB tmp满额拒写，旧副本不删。当前全服务锁只给同进程串行预留，跨进程目录竞争不构成原子全局quota，明确残余限制；半写/sync失败未覆盖不称已测。
**验证**：固定提交Rust格式与Windows CI结果由阶段报告记录，未运行本地Cargo/Tauri构建，不扩展客户数据使用许可。

### 2026-12-22：F5——敏感临时文件写入前复制源安全描述符
**亮点**：`protected_file.rs` 在Windows用源owner/group/DACL构造SECURITY_ATTRIBUTES，内存中设置DACL_PROTECTED后CREATE_NEW，任何字节写入前阻止父目录追加宽松继承；恢复备份与原文件替换temp共用入口。不改源文件ACL或系统策略、不新增依赖；EFS属性明确拒绝，不将加密源透明解密到普通明文副本。保存失败副本仍保留，不因权限修复破坏F4。
**痛点**：普通OpenOptions创建相邻文件继承目录ACL，可能宽于被保护源DACL；写完再收权限存在暴露窗口，不能接受。原恢复测试collision命名实际只测missing-parent，现纠正名称；恢复是可定位副本/人工no-clobber操作，不冒称已有生产自动恢复API。
**闭坑**：Windows TEMP fixture在创建时设置受保护DACL，检查派生文件尚为0字节时DACL相同且保护位已设；重复CREATE_NEW验证真实普通Win32错误码。EFS拒绝策略以属性单测验证，未启用EFS/生成证书/改系统策略，实际EFS文件来源验收仍未完成。目录保留恢复备份有16项/64MiB阻断预算，绝不LRU删除唯一副本；用户须核对恢复后手工确认清理。旧临时解析路径尚待A1内存解析替换，不称整条A安全验收完成，禁止客户参数使用。
**验证**：固定F5提交的Rust静态/Windows CI与Node结果由阶段报告记录；没有本地Cargo/Tauri构建，没有读取其他用户或客户受限文件。

### 2026-12-22：F6——目标消失后仍返回已有恢复诊断
**亮点**：文件保存先按已知 disk token 查询 recovery 状态，再尝试 canonicalize 目标；部分替换已删除目标时，再点保存仍保留 recovery_required/native_code/旧新副本路径，不降级为普通找不到文件，也不创建或覆盖目标。
**痛点**：F4 的恢复状态检查位于 canonicalize 之后，1176/1177 模拟移走目标后会提前返回 I/O 错误，掩盖恢复入口。恢复状态是 token 已知事实，不应依赖目标仍存在。
**闭坑**：新增真实 TEMP 后置条件测试：commit 删除目标再返回1176，第二次 save 仍返回同码和相同恢复路径，原/新副本可读，目标仍不存在。仅模拟该错误后置条件，不宣称已诱发原生1176；权限与EFS是F5独立整改，不能混称完成。
**验证**：F6固定提交静态与Windows CI结果在阶段报告回传；没有本地Cargo/Tauri构建或客户文件使用。

### 2026-12-22：F4——Windows 部分替换失败保留恢复副本
**亮点**：`safe_replace.rs` 在调用 native replace 前用唯一 create_new 文件独立写入并 sync 旧字节，失败保留旧备份和仍可定位的新临时文件，结构化返回 native_code/recovery；不把 ReplaceFileW 错误假定成“目标未变”。1175/1176/1177 和权限/共享冲突保留 Win32 码，同基线失败后阻止盲重试，前端不推进 savedText/dirty。备份清理失败仅日志保留，不把已提交的新文件谎报成未保存。
**痛点**：独立审查依据微软 API 合同指出 ReplaceFileW 在1176/1177时可能已移走目标；原无条件清理 temp 会删除重要恢复副本。修复不能仅将 backup=NULL 改固定名，也不能把错误吞成成功。本方案提供可定位副本和人工恢复入口，不自动覆盖外部新写者；sync/replace仍不是对不合作写者的OS CAS或断电持久证明。
**闭坑**：TEMP故障模拟真实删除/改名目标再返回1176/1177，核对旧/新字节保留；覆盖恢复准备失败、人工no-clobber恢复失败、成功后备份清理失败，区分模拟后置条件与真正原生错误触发。恢复副本不得自动清理或部署到客户数据目录试验；Draft PR未ready，完整A1/A2及A3-A6仍未完成。
**验证**：F4固定提交的Node/Rust静态与Windows CI结果见阶段报告；没有本地Cargo/Tauri构建，没有真实客户文件或原生1176触发验收。原b3f21fb的Windows绿CI只证明原测试范围，不抵消本缺陷。

### 2026-12-22：A2 首切片——磁盘基线与安全覆盖服务
**亮点**：`document_files.rs` 保留有界原磁盘字节而非草稿，新增 open/save/release DTO 与类型化 IPC，复用原 source_text 编解码；严格预编码、同目录 create_new/temp/sync、二次原字节冲突复核与 Windows ReplaceFileW，错误前端映射现五语言。`documentWrites.ts` 按 canonical 路径串行，限制队列条目与估算文本载荷；sessionId/loadVersion 阻止淘汰重开旧 ACK，回调按渲染 revision 拒绝旧全文覆盖。
**痛点**：保存队列必须在执行时读取最新已确认 disk token，而非入队时捕获旧 token；保存 R 不能把 R+1 标 clean。混合换行无法凭单一 lineEnding 无损增删行，本切片逐行保留且增删行拒绝，不能静默规范化。Rust token 只是原字节 lease，不新造密码摘要或第二会话权威；检查/replace 仍非对外部写者的 OS CAS。
**闭坑**：新增 Node IPC/队列预算/连续保存/旧 session incarnation/旧渲染回调测试；Rust TEMP fixtures 覆盖字节冲突、编码/BOM、失败 replace 清理重试，Windows 实际语义交 CI。磁盘基线 32 项/64 MiB、单图文档16 MiB上限；取消读取的基线清理仅有容量上限，完整 lease 生命周期后续完善。SaveAs 旧服务、内存 parse/patch、IME/关闭/更新屏障、全局草稿预算和路径别名统一未完成，不宣称完整 A1/A2 或 A。
**验证**：显式 Node v22.24.0 下类型/版本检查与完整 322/322 Node 测试通过，`rustfmt --check --edition 2021` 对 document_files.rs/source_text.rs/text_cmds.rs 通过；lib.rs 基线本就未满足整体 rustfmt，本轮仅注册模块/命令不扩散格式化。未运行本地 Cargo/Tauri 编译/测试；Rust TEMP行为、原生桌面与截图未验证，CI/PR结果另报。未增加或升级依赖、未改 manifest/lock、语言列表、算法/UI布局或发行机制。

### 2026-12-22：独立审查修复——加载 lease 的路径级回收
**亮点**：最后 reader 的幂等 release 按路径撤销当前 lease，不依赖该 reader 是否持有当前 ticket；请求的 settle 与 reader 离开分离，只有同代最后请求结束才回收 lease，旧 finally 不能清掉新代次。只读计数仅暴露 readers/loads 数量，不泄露正文。
**痛点**：F2 修复只让持 ticket 的 reader 取消；无读取的最后 reader 或旧基线 reader 退出时无法清除新 ticket，`loads.previous` 长期引用已淘汰会话。安全、活性和回收必须分别建状态转换测试，不能只补某个竞态。
**闭坑**：真实 hook 模拟覆盖无请求幸存者、不同基线最后退出、旧 finally 后 fresh 请求、64 路径后 readers/loads 均为 0 且 clean sessions 为 16；保留 F1/F2、no-op edit 和 session 替换测试。模拟不是原生 React StrictMode/IME 验收；并行 reader 的本地旧 error 恢复仍是 A1 后续，不宣称已修。
**验证**：F3 固定提交的专项与生命周期矩阵由阶段报告记录；未执行本地 Cargo/Tauri 编译或原生内存 MB 测量，不把 lease 引用问题夸大为已发生磁盘损坏。

### 2026-12-22：独立审查修复——共享 reader 的加载活性
**亮点**：同一路径且同一不可变 session 基线的 reader 共享 publication ticket；只有最后一个 reader 离开才可取消其 ticket，挂载/卸载不再把稳定 reader 的待处理读取作废。真实读取仍可分别进行，先成功发布者推进 session 后，其他旧结果仍因身份不匹配被拒绝。
**痛点**：F1 的“每次 beginLoad 覆盖最新 generation”防回滚但损害活性：短命 reader 卸载后，稳定 reader 的旧 ticket 无法发布，且同参数 effect 不自动重跑。不能通过无条件恢复旧 ticket 重新引入 F1。
**闭坑**：新增双 hook 取消、三个短命 reader、重挂 fresh 读取、no-op edit 可重载与 session 替换拒旧结果测试；继续保留 revision 900/1 和 edit/undo/save clean 后旧结果拒绝。useCallback 的模拟不能替代真实 React StrictMode/空闲收敛和原生输入验收。
**验证**：显式 Node 22.24.0 下新 reader 测试 3/3，通过真实 hook 模拟与当前会话专项回归；类型检查通过。F2 独立提交不包含正在开发的 A2 文件服务/DTO；完整方案 A、Windows 保存与原生验收仍未完成。

### 2026-12-22：独立审查修复——多 reader 旧读取不能回滚 clean 会话
**亮点**：`documentStore.ts` 分配共享加载 generation 并捕获发起时不可变 session 身份；`useSourceDraft.ts` 只通过该 ticket 发布读取结果，结束/卸载只清理自己的 ticket。不同 consumer 的 importRevision 不再被当作全局时间；期间 edit/undo/save 即使回到 clean，也会使旧读取失效。
**痛点**：首切片只防 dirty 或相同 importRevision；独立审查给出两个 hook 同路径乱序读取，新 reader 保存 clean 后旧 reader 回包可回滚文本/基线/历史。importRevision 属各 consumer，比较数值大小不是修复。
**闭坑**：真实 hook 代码的双实例模拟测试用旧 consumer revision 900、新 consumer 1，验证新 reader 编辑保存后旧回包不能改同一 session；另测 read 期间 edit/undo 回 clean 仍拒绝旧结果。模拟 useCallback 不等于真实 React memo/StrictMode 或原生 IME 验收；stale field 投影、session incarnation、同文件保存队列、磁盘安全与关闭输入屏障仍在后续 A1/A2 范围。
**验证**：显式 Node v22.24.0 下当前 integration 7/7、类型检查通过；完整 Node 回归结果在阶段报告记录。本修复不涉及磁盘写故障，不将 UI 会话回滚夸大为已发生磁盘丢失。未执行本地 Rust/Tauri 编译、CI 或原生桌面验收。

### 2026-12-22：方案 A 首切片——主 WebView 文档会话
**亮点**：`features/source/documentSession.ts` 提供纯状态变换，`stores/documentStore.ts` 唯一持有已接受的源码草稿；`hooks/useSourceDraft.ts` 接入原 `ImagePane` 源码与字段编辑绑定，路由卸载保留 dirty 草稿和历史，undo/redo 单调递增 revision、undo 回保存内容可 clean，保存回执仅推进实际写入 snapshot 的基线。最多 16 个会话，未挂载 clean 会话可淘汰，dirty/reader 受保护；每个 undo/redo 历史最多 100 步和 8 MiB 估算载荷。完整 A0–A6 与缺口见 `PLAN_A_PROGRESS.md`。
**痛点**：原草稿和 undo 归组件实例，不能通过仅保留初次读取文本恢复编辑历史；store 不能反向导入视图内 `SourceCodeDraft`，所以把类型与原规范化函数迁入 feature，并由原视图重导出保持调用兼容。隔离工作区无依赖，获准按原锁安装；Node 22 虽已在 npm 缓存，Git Bash PATH 调整未生效，早期命令仍是 Node 24，发现后显式调用 Node 22 重跑，不将早期结果冒充规范基线。新 hook 从 CRLF 视图提取时混入 LF/CRLF，暂存区检查将 CR 识别为尾随空白；统一该新文件为 LF 后重新暂存检查。
**闭坑**：集成测试加载真实 hook/store 并用既有字段替换器验证跨页/文件/重导入、保存期间编辑、失败 dirty、旧读取丢弃、reader/容量保护和中文/emoji UTF-8 列。当前历史仍是有界全文 snapshot，不是增量 patch 引擎；安全磁盘 token/原子保存、内存 parse、完整 stale patch、未提交 IME/控件关闭屏障、全局文本字节预算和退出确认均未完成，不能把本切片称为完整 A1/A2 或完整方案 A。
**验证**：`npm ci --ignore-scripts --no-audit --no-fund` 安装既有 247 包，未改 manifest/lock、未运行安装脚本；该安装进程为 Node 24。随后显式以现成 `node.exe` v22.24.0 运行 `scripts/run-tests.mjs --list`、`node_modules/typescript/bin/tsc --noEmit`、`scripts/sync-version.mjs --check`、`scripts/run-tests.mjs`：原基线 297/297，修改后 306/306 通过，类型/版本检查通过；新增定向 9/9 通过；`git diff --check` 通过。未改 Rust，未本地运行 Cargo/Tauri 构建或测试；未推送/开 PR/触发 CI，未进行真实桌面、截图或磁盘故障验收。

### 2026-12-24：白名单统一清理与删除前安全检查
**亮点**：`scripts/clean.mjs` 提供集中 `BUILD_DIRS`、默认构建产物清理、`--all` 根目录临时材料清理与 `--dry-run`；`package.json` 注册 `npm run clean`，README 替换原分散手工删除命令。项目根由脚本位置定位并验证 Git 顶层和项目名称，所有候选先统一预检查，再逐项复查删除；Git 索引与 HEAD 两端保护已跟踪文件，包括已暂存删除但磁盘仍保留的副本。路径自身、父级和内部链接/Windows junction、受保护密钥/状态/配置/依赖/清单名称均会阻止清理。
**痛点**：`.gitignore` 同时忽略产物与密钥、状态等不可丢弃内容，不能当作删除清单；根目录 `.tmp-*` 中含无法从 Git 恢复的验证证据，故必须显式 `--all`。Node 文件系统检查与递归删除不是原子操作，不能保证并发替换路径时的安全，也不回滚已删除内容；必须先停止相关进程。权限、占用等删除错误返回失败，不增加强制绕过开关。系统临时目录无法可靠区分其他工作区活跃测试，故不纳入清理；自定义外部 target 及 `src-tauri/gen` 也不自动处理。
**闭坑**：扩展清理范围只修改显式白名单并补测试，不接受用户路径或以 cwd/环境变量扩展目标，不执行 Cargo、构建或 `git clean`。任何候选预检查不通过均不能先删其他目录；路径缺失跳过、非目录拒绝、未知参数失败。`scripts/clean.test.mjs` 使用系统临时区内隔离 Git 仓库验证实际删除与保留，禁止把真实项目清理作为自动测试。
**验证**：Node22.24.0 下 `npm run typecheck`、`npm run version:check`、`npm test` 通过，311/311项成功（新增14项清理测试，包含Windows junction、悬空链接、受保护文件、Git跟踪与暂存删除、预览不删除、白名单及重复执行）。真实项目只执行 `npm run clean -- --all --dry-run`，列出插件 target 和10个根目录临时材料目录，未删除任何真实产物；`git diff --check` 通过。未执行真实目录删除、外部进程占用/权限失败实测或本地 Rust/Tauri 编译；尚未远端 CI 验证。

### 2026-12-24：v0.2.20 主分支发布准备
**亮点**：按 `v0.2.19..main` 的33条提交整理 `src/data/changelog.json` 中文更新说明，覆盖字体设置、HS/NS 计算与展示、切图与排序、恢复行为及业务模块化；从 `src-tauri/tauri.conf.json` 更新0.2.20，复用 `scripts/sync-version.mjs` 同步 npm/Cargo 清单和锁文件。发布继续使用现有工作流生成中文说明、NSIS/MSI、更新签名、代理清单和校验文件。
**痛点**：默认本地 Node 为24，与 CI 的22不同，验证通过 `npx --yes --package=node@22` 固定到22.24.0；主分支之外另有开发中的文档会话分支，本次不合并。HS GreenS Delta-Y 参数暂复用 EXIF，配套插件0.1.9为独立发布，均在更新说明明确边界。
**闭坑**：版本变更必须同时提交五份版本文件与唯一对应的 changelog；签名密钥、状态文件、构建产物和本地智能体配置不入库。不预先创建正式 Release，待标签工作流构建、测试、上传校验后发布；构建成功不等于桌面交互已验收。
**验证**：Node22.24.0 下 `npm run version:sync`、`npm run version:check`、`npm run typecheck` 和 `npm test` 通过，297/297测试成功；`git diff --check` 通过（仅 LF/CRLF 提示）。中文提交 `25a803a` 与注释标签 `v0.2.20` 已通过 `git push --atomic` 推送；发布工作流 [51497604740](https://github.com/diamond-cz/luxe-tauri/actions/runs/51497604740) 成功完成前端/Rust构建、Rust测试、NSIS/MSI打包、签名和上传校验，正式 Release 已发布且 latest 指向 v0.2.20。使用 `gh release download v0.2.20` 下载全部五个附件，`sha256sum -c SHA256SUMS.txt` 四项校验全部通过。主CI [51497604764](https://github.com/diamond-cz/luxe-tauri/actions/runs/51497604764) 首次因 `image_exif_details.rs:19` 创建临时目录报 `AlreadyExists` 失败，`gh run rerun 51497604764 --failed` 重跑通过；独立插件流程 [51497604774](https://github.com/diamond-cz/luxe-tauri/actions/runs/51497604774) 在发布阶段被0.1.9包不可变保护拒绝（重建字节不同），未覆盖已发布插件，不影响应用发布。安装启动、桌面交互和实际客户端升级尚未验收；未执行本地 Rust/Tauri 编译。

### 2026-12-21：业务模块化第一批与统一回归入口
**亮点**：新增 `src/features/mtk/model/isp.ts`、`config/ispTabs.ts`，迁移全部页面、store、服务及测试引用，消除服务读取页面配置的反向依赖；`isp6s/ae/model.ts` 与 `targetCalculations.ts` 从 `ChartMapMode.tsx` 原样提取 91 个声明（23 个类型、68 个函数/常量），页面由 19,055 行降至 18,287 行。新计算测试转译并导入完整模块，现有 UI/加载/编辑回归继续使用真实模块导出。`scripts/run-tests.mjs` 与主 CI 共用自动发现入口，覆盖 `scripts/`、`src/`、`tests/`；保留旧测试子集命令。7 份 HiViewer 通用文档迁入 `docs/integrations/hiviewer/reference/`，`plugins/README.md` 改为 LUXE 实际插件入口；公共约定进入 `CONTRIBUTING.md`，架构与未完成范围见 `docs/engineering/ARCHITECTURE.md`。
**痛点**：实际 `imageSyncService.ts` 不只导入 `IspId`，还读取 `ISP_LIST/ISP_TABS`，只迁类型不能纠正依赖方向，因此同步迁移无 React 依赖的配置。历史公式测试通过 AST 进入组件内部，提取后需让旧 UI 测试消费完整计算模块，而不是保留两份公式。新执行器的失败传播测试首次失败：从 `node:test` 内启动子执行器时，继承 `NODE_TEST_CONTEXT` 会干扰新测试进程并导致错误的成功状态；删除该内部环境标记后，真实失败子进程返回 1。外部参考的原始上游提交/采集时间没有记录，不能虚构版本，现明确标注未知；未随附宿主文件不再伪装为本地有效链接。
**闭坑**：`tests/integration/architecture.test.mjs` 检查 feature/service/store/IPC/common 不导入 views、AE 计算仅类型导入及维护文档链接目标存在；执行器测试覆盖新增嵌套测试、空集合、缺失根目录和失败退出。迁移不改 IPC/TOML、公式精度、缺值及不同插值函数的既有策略，不新建 store/缓存。`ChartMapMode.tsx` 仍很大，卡片 UI、源码加载/映射、TablePane、图片工作区及 Rust `image_scan` 的剩余拆分未完成；插件 Schema 跟踪策略未改变。新文件必须正常提交，不能只提交旧路径删除。
**验证**：初始统一发现基线 285/285 通过；在 `npx --yes --package=node@22 -c 'node --version && npm run typecheck && npm run version:check && npm test'` 下使用 Node v22.24.0，类型与版本检查通过、297/297 Node 测试通过；Node/TypeScript AST 对比确认迁出的 91 个声明除 `export` 外与 HEAD 原定义逐字一致。`git diff --check` 通过（仅 LF/CRLF 提示）。未执行前端/Rust/Tauri 构建、Rust 测试、CI 远程任务、安装包或桌面交互验收；本轮没有 Rust 和视觉布局改动。

### 2026-12-21：智能体与技能文件仅保留本地
**亮点**：`.gitignore` 统一忽略 `.agents/`、`.archify/`、`.claude/`、`.codex/`、`.skills/`、根目录 `skills/` 及 `AGENTS.md`、`CLAUDE.md`、`SKILL.md`；对已经跟踪的智能体文件使用 `git rm --cached`，不删除本地副本。
**痛点**：`.archify/` 和 `.claude/` 虽已有忽略规则，其历史跟踪文件仍会进入提交；忽略规则不会自动取消跟踪，也不会清除远端历史。
**闭坑**：新增智能体目录时同步检查忽略规则与索引；保留 `.github/` 工作流和业务源码的正常跟踪，不使用强制添加绕过这些规则。
**验证**：`git check-ignore --no-index` 的十个智能体/技能路径检查全部命中；`git ls-files -- .agents .archify .claude .codex AGENTS.md` 无输出；`.github/workflows/ci.yml` 与 `src/main.tsx` 未被忽略；`git diff --check` 和 `git diff --cached --check` 通过（仅 LF/CRLF 提示）。未执行提交、推送或历史清理；仅 Git 配置与文档改动，未运行应用构建或桌面验收。

### 2026-12-12：HS 顶层卡片四角对称圆角
**亮点**：`ChartMapMode.tsx` 新增 `hsMetricCardStyle`，仅覆盖 HS Target、HS Y、HS Weight 和三个 HS Area 顶层卡片，将顶部12px圆角扩展为四角一致12px；卡片现有 `overflow: hidden` 会同步裁切底部内容背景。
**痛点**：HS 卡片复用全局 `thresholdCardStyle` 的顶部圆角，底角为0，与用户要求的卡片内外圆角对称不符。
**闭坑**：只在 HS 页面卡片入口使用 `hsMetricCardStyle`，不要改变 MainT/NS/ABL/Face 的共享阈值卡片样式；区域卡片的网格项 wrapper、section 和 body 均须允许纵向拉伸（`height:100%`、flex column、`flex:1`、`min-height:0`），否则不同表格行数会令卡片底边不齐。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-12：HS Y 子表圆角与卡片内边距
**亮点**：`ChartMapMode.tsx` 的 BT Final 与动态插值组合表横向铺满卡片，顶角保持直角贴合标题栏，组合内容只在底部使用6px圆角并由容器裁切。动态插值卡在Grid等高布局下用纵向Flex填满右列，并以 `margin-top: auto` 将 Pseudo 表推至卡片底边。
**痛点**：前版给整张表增加6px内缩和四角圆角，造成表格悬空；移除内缩后，左右卡片等高拉伸又令右侧内容按自然高度停在卡片底边上方。
**闭坑**：只有组合表块最底部使用圆角；Final表使用 `width: 100%`、`margin: 0` 和 `border-radius: 0 0 6px 6px`。动态右卡需设置 `display:flex; flex-direction:column`，内容层 `flex:1`，Metering 网格不伸缩、Pseudo 表以 `margin-top:auto` 对齐底边。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-12：HS Y Final 参数值叠加 GreenS Delta-Y
**亮点**：`ChartMapMode.tsx` 以 EXIF `BT_FINAL_Y - BT_OECORR_Y` 填充 GreenS Delta-Y 的 EXIF 和暂用参数值；HSV6_BT_Final_Y 参数结果改为 `parameterCorrected + greenSuppressDelta`，缺少任一差值输入时保持 `-`。
**痛点**：GreenS Delta-Y 参数格原为空，Final_Y 又直接复用 OECORR_Y，遗漏 Green Suppress 增量。
**闭坑**：GreenS 参数暂时复用EXIF值是明确过渡逻辑；后续如接入真正参数插值，Final_Y必须消费参数列 GreenS Delta-Y，不能继续使用 EXIF 值或退化为OECORR_Y。
**验证**：`npm run typecheck` 通过；`node --test scripts/face-link-target.test.mjs` 87项通过（含GreenS Delta-Y与Final_Y参数公式）；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-12：HS Y 图表标题显示三段动态范围
**亮点**：`ChartMapMode.tsx` 在 Y 图标题中并列显示 DT 参数值、MT 低/高边界和 BT 当前BV插值值；DT/MT 直接读取 `displaySource`，与编辑预览共享同一数据源，缺字段时使用既有默认值。
**痛点**：标题此前只展示 BT 插值结果，无法直接比较动态范围三段参数。
**闭坑**：MT 标题须同时展示 Mid%_L 与 Mid%_H；BT 仍使用 `hsYBrightInterpolation` 结果，不能改成静态字段或把 DT/MT 参数预览之外的已提交源当作唯一显示源。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-12：HS Y 色区数值格贴近横轴
**亮点**：`ChartMapMode.tsx` 将图内数值覆盖层的底部偏移从9px收至3px，使色区数值格贴近横轴，同时保留少量间距避免边框覆盖轴线。
**痛点**：数值格与横轴之间仍有明显空隙，图内底部空间未充分利用。
**闭坑**：后续调整覆盖层垂直位置时，以 SVG 底部轴线为基准，保留约3px净距，避免覆盖横轴或箭头。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-12：HS Y 图表独立折叠与标签遮线
**亮点**：`ChartMapMode.tsx` 为 Y 值直方图标题栏增加独立 `expanded` 状态和折叠按钮；折叠仅卸载图表区域，不改变相邻 BT 插值表。SVG 文字通过背景色描边覆盖穿过文字的虚线，维持主题色字并保证可读性。
**痛点**：图表卡片此前不可单独折叠；区域中心虚线穿过 Tone 标题，令文字在数据线上不清晰。
**闭坑**：折叠按钮必须只包住本图 SVG 与数值层；同 SVG 中需遮挡线条的文字放在线条之后绘制并加背景描边，避免改成不透明底板遮掉整片色区。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面按钮与视觉行为未验收。

### 2026-12-12：HS Y 插值结果与响应式色区读数
**亮点**：`ChartMapMode.tsx` 将纵横坐标箭头端点统一留在 SVG 左右各24单位，图表按卡片宽度保持 viewBox 比例自适应；Bright 色区数值复用父级 `brightInterpolation.value` 的格式化结果，与 Bright-Tone Y Metering range 插值一致。
**痛点**：SVG 原左右坐标边距相对卡片过大，Bright 区曾显示固定 100，与当前 BV 插值表结果脱节。
**闭坑**：叠放值格的横向 inset 与 SVG plot left/right 坐标同步维护；Bright 读数从唯一 `hsYBrightInterpolation` 结果派生，非有限值显示 `-`，不可再设置静态占位值。检查缩窄卡片时三分区与值格仍按1:3:1对齐。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过；Tauri 桌面视觉验收未执行。

### 2026-12-11：HS Y 图表固定色调分区与横轴参数格
**亮点**：`ChartMapMode.tsx` 将示意区固定为 Dark/Middle/Bright 的 20%/60%/20%，以横轴括号和分布式参数格呈现 Dark%、Mid%_L、Mid%_H；括号使用响应式 SVG 曲线与中心下凹造型，贴近横轴并覆盖对应色调区域。DT/MT 线分别固定于 Dark/Middle Tone 中心，BT 线按 EXIF 值定位；Y 轴箭头扩展到共线的三个读数上方。Mid%_L/H 合并为居中的 2×2 参数表，其他参数仍可编辑及源码跳转，DR's BT% 插值读数保留在图表标题提示中。
**痛点**：原动态范围整表挤占图表左侧，色调区域还跟随 EXIF DT/BT 数值变化；DT/MT 接近时标记拥挤、标签高低错落，括号与横轴间距过大且参数格分散。
**闭坑**：分区边界与数值标记使用独立坐标；DT/MT 线表示固定区域位置、标签仍显示真实 EXIF 数值；SVG 括号随区域宽度伸缩，两端与区域边界对齐并紧贴横轴；缩短 viewBox 高度时仅保留 1px 底边距，避免横轴笔画被 SVG 边界裁切，也不让括号和参数表与坐标轴脱节。更新动态范围表布局时必须继续呈现 BT 插值结果，并检查参数默认值及跳转绑定仍由原字段提供。Bright% 100 是图示值，不应解释成统计结果。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅提示 LF 将被 Git 转为 CRLF）；Tauri 桌面视觉验收未执行。

### 2026-12-10：Clip 换算区默认背景、左对齐与 EXIF 差值迁移
**亮点**：`src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx` 的换算区使用主题 `colorNeutralBackground1`，取消表头/数据行独立底色，全部列左对齐；EXIF Pseudo Delta-Y 改为 OECORR_Y − ORIG_Y，沿用整数显示与缺失值 `-`，移除左侧 BT Y Final 对照表的重复 Pseudo Delta-Y 行。
**痛点**：旧右表 EXIF 结果由 EXIF Clip 再插值得到，与左表记录的 EXIF 差值来源不一致；此前的背景色与居中列也不符合本轮展示要求。
**闭坑**：右侧 EXIF 差值读取真实 EXIF 字段，参数侧继续以参数 Clip 插值并驱动 ORIG_Y + pseudoDelta；移除左表行不能删除参数结果计算。问号说明同步五种语言，分别说明 EXIF 差值和参数插值来源。
**验证**：`npm run typecheck` 通过；Node 五语言 JSON 解析和 Clip 文案键一致性检查通过；`git diff --check` 通过（仅 LF/CRLF 提示）。未进行 Tauri 桌面视觉验收。

### 2026-12-10：HS Y Clip% 与 Pseudo Delta-Y 结果表
**亮点**：`ChartMapMode.tsx` 将标题改为 Clip% 换算与 Pseudo Delta-Y 插值，并把紧凑对照表改为来源、Final_LTM_OE、Clip%、Pseudo Delta-Y 四列；百分比中间量及带当前值的转换公式放入问号帮助。EXIF/参数两侧的 Delta-Y 分别按各自 Clip% 计算，参数侧结果驱动实际插值并以品牌色突出。
**痛点**：旧表格保留百分比列和底部重复的单值结果，未直接呈现 Clip% 与两侧 Pseudo Delta-Y 的对应关系；外框和竖线也令密集数据区显得拥挤。
**闭坑**：可见表只画横向行分隔，不加外框或列分隔；实际 Pseudo Delta-Y 始终取参数 Clip% 轴结果，EXIF 侧仅用于对照。计算公式帮助需给出当前 EXIF/参数数值及 BV/Clip% 双线性插值说明。
**验证**：`npm run typecheck` 通过；五语言 JSON 解析与 Clip 文案键一致性检查通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Clip% 对照表与参数轴插值
**亮点**：`ChartMapMode.tsx` 将 Clip 换算压缩为 EXIF/参数两行、Final_LTM_OE/百分比/Clip% 三个值列；问号弹层展示带当前值的两条换算公式。父级以参数 Final_LTM_OE 推导 `parameterClipValue` 并将其传入 `hsYPseudoInterpolation`，EXIF Clip 保留作对照显示。
**痛点**：此前说明区仅展示 EXIF 换算，Pseudo Delta-Y 插值也用 EXIF Clip；修改 blend 参数时说明无法直观比较参数链，计算没有使用当前参数的 Final_LTM_OE。
**闭坑**：pseudo 插值横轴和激活的 Clip% 表格列必须来自参数 Clip；EXIF 值只用于对照行。缺失参数 Final_LTM_OE 时保留 `-`，且不给伪结果伪造有效 Clip 输入。新增用户文案同步五份翻译 JSON。
**验证**：`npm run typecheck` 通过；Node JSON 解析与五语言 Clip 键一致性检查通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Final 的 Pseudo-high 行分组与 EXIF 差值取整
**亮点**：`src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx` 为 LE/LTM ratio、blend、Final_LTM_OE 和 Pseudo Delta-Y 的 EXIF TAG 单元格复用 Fluent `--colorNeutralBackground2`，使其与 Pseudo-high AOE 机制标题同色并形成连续分组；EXIF 侧 Pseudo Delta-Y 仅在显示时 `Math.round`，仍以原始值参与计算。
**痛点**：EXIF 差值先前统一保留一位小数，截图中的 344 显示为 344.0，与该派生差值应以整数阅读的需求不符。
**闭坑**：只对 `corrected - original` 的渲染文本取整；不能舍入 `pseudoDelta` 或其他参数侧结果，也不能给整个表格/数据列改背景。组边界结束于 Green Suppress 机制标题之前。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Final 对照值按差值阈值着色
**亮点**：同一文件对每个可比较行计算参数值减 EXIF 值，并给该行两侧数值共用方向色：差值严格大于 30 使用 Fluent 红色令牌，严格小于 -30 使用 Fluent 蓝色令牌；未达到阈值及缺失数据保留默认主题颜色。
**痛点**：对照表同时包含参数空值、跨列 blend 输入和派生结果；仅对存在有效 EXIF/参数数值配对的结果行设置颜色，避免把无可比值的行误标。
**闭坑**：Final_LTM_OE 使用 `finalLtmOe - oe`；Pseudo Delta-Y 使用 `pseudoDelta - (corrected - original)`；OECORR/Final 参数列使用 `original + pseudoDelta` 与对应 EXIF 值比较。阈值边界 ±30 保持默认色，不舍入参与比较的值。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Final 的 Pseudo-high AOE 单元格虚线分隔
**亮点**：在 `ChartMapMode.tsx` 中仅为 Pseudo-high AOE 标题下至 HSV6_BT_OECORR_Y 的标签、EXIF 和参数单元格设置共享的 Fluent 中性色虚线边框；Green Suppress 标题及其后行继续使用原实线样式。
**痛点**：对照表通过 `display: contents` 展开行，边框实际由网格单元格绘制；只改行容器边框不会形成逐单元格虚线分隔。
**闭坑**：每个网格 cell 都需覆盖 `borderRight` 与 `borderBottom`；blend 跨列编辑格的外层和内部输入样式也需接收虚线样式，避免该格保留实线。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Final Pseudo-high 条纹背景与 GreenS Delta-Y
**亮点**：`ChartMapMode.tsx` 将 LE_OE-Ratio 至 Pseudo Delta-Y 五行按 Fluent `colorNeutralBackground2/1` 交替着色；blend=10 编辑格恢复实线，OECORR_Y 行复用 ORIG_Y 的常规单元格样式，Green Suppress 下新增 EXIF `BT_Final_Y - BT_OECORR_Y` 派生行。
**痛点**：Pseudo-high 区域同时包含跨列编辑格、可比较结果和参数缺值行；统一套用虚线会令 blend 输入边界重复且遮蔽交替背景，OECORR_Y 也不应继续继承 Pseudo-high 的灰色分组标签。
**闭坑**：交替背景只覆盖 LE/LTM ratio、Final_LTM_OE 与 Pseudo Delta-Y 范围；blend 和 HSV6_BT_OECORR_Y 使用常规实线；Green Suppress 标题及其两行均使用常规实线，新增 Delta-Y 只读取 EXIF Final 与 OECORR 差值，参数列显示 `-`。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：HS Y Final 条纹对比、合并编辑格边框与参数求和
**亮点**：`ChartMapMode.tsx` 将双色行背景提升到 `colorNeutralBackground3/2`，两个机制标题同步用 `colorNeutralBackground3`；参数插值结果显示为 `HSV6_BT_ORIG_Y` 参数值 + Pseudo Delta-Y 参数值，并供 OECORR_Y/Final_Y 参数列使用；GreenS Delta-Y 移到 Final_Y 上方。
**痛点**：跨列 blend 输入格外层网格单元格与内部 `EditableNumberTableCell` 同时画右/下边框，造成截图中的边缘/底线重叠；内部输入取消右/下边框后由外层网格单元格单独绘制。
**闭坑**：参数求和只影响参数侧派生结果，正确公式为 ORIG_Y 参数值 + Pseudo Delta-Y 参数值，不能改用 Final_LTM_OE；EXIF 原始 OECORR/Final 和 GreenS Delta-Y（Final EXIF − OECORR EXIF）保持独立。双色底色用较浅的 Fluent `colorNeutralBackground2/1`，机制标题用较深的 `colorNeutralBackground3`，保留明暗层级。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-10：修正 HS Y 参数求和来源与条纹明度
**亮点**：参数插值结果恢复为 `original + pseudoDelta`；LE/LTM ratio、Final_LTM_OE、Pseudo Delta-Y 的交替背景改用 `colorNeutralBackground2/1`，与 `colorNeutralBackground3` 的机制标题区分。
**痛点**：先前把参数 Final 值误改为 ORIG_Y + Final_LTM_OE；该结果需由 ORIG_Y 与 Pseudo Delta-Y 相加。较深的条纹底色也削弱了与机制标题的层级对比。
**闭坑**：Final_LTM_OE 是独立插值参数，不能替代 Pseudo Delta-Y 参与 OECORR/Final 参数求和；浅色条纹仅覆盖交替数据行，机制标题维持较深底色。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过（仅有 LF/CRLF 提示）；Windows Tauri 桌面窗口视觉验收未执行。

### 2026-12-08：BT Final参数结果透明背景与实时共享求和

**亮点**：`ChartMapMode.tsx` 在BT Final对照表内单独使用 `hsYFinalParameterStyle`，五个参数结果格改为透明背景，保留粗体及主题边框。`parameterCorrectedText` 每次渲染用原始BT_Y+参数Pseudo Delta-Y求和，OECORR_Y与Final_Y参数格共享同一显示结果，复用父卡参数预览/草稿刷新。Clip换算格改为标题/基数提示加两行左右分布的代入公式，12px公式、13px品牌色结果，窄列自动换行；新增步骤标题同步五语言。

**痛点**：原Final_Y参数列直接显示EXIF Final_Y，与参数侧OECORR_Y结果不一致；现在按用户明确要求暂共用参数求和值。旧换算说明继承紧凑表格小字并整段居中，连续三行公式难以扫描，现按转换步骤排版并突出结果。

**闭坑**：Final_Y的EXIF列仍读取图片Final_Y，参数列共享计算求和；不能把两侧数据混用。求和使用原始数值，格式化不参与插值；任一输入缺失两参数结果都显示 `-`。只在BT Final表覆盖背景，不改共享灰底计算格或右表Pseudo结果区。Clip说明继续使用实际插值的EXIF OE/1000×10，不改输入或单位。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；五语言JSON解析、四项Clip换算标签及旧文案键清理检查通过；`git diff --check` 通过。未新增或运行自动化测试，未执行本地Rust/Tauri编译，真实桌面的透明背景、窄列换行和实时交互尚未验收。

### 2026-12-08：BT Final 合并参数格、统一结果显示和补充机制说明

**亮点**：`ChartMapMode.tsx` 将ltm_blend_rt后两列合并为一个可编辑参数格，复用原FieldEntry、悬浮说明、提交、保存和跳转；LE/LTM Ratio参数空白格改为透明背景。Final_LTM_OE取消括号百分比，参数混合值及BT_OECORR_Y参数值使用 `formatOneDecimalNumber`（9190.938→9190.9、6063.976→6064.0）。`HsYPseudoTable` 表尾复用父卡派生的EXIF OE和clipValue显示OE/1000得百分数、百分数×10得千分轴值。两个 `FormulaHelpPopover` 换为用户参考图的完整机制介绍、按正文段落显示，五语言同步。

**痛点**：原先Final_LTM_OE格的百分比用值除10显示，易与实际OE/1000得到百分数的插值链混淆；将百分比移至右表同一输入链的说明格，取消误导的括号显示。合并格不能丢失tooltip外层造成参数输入的列跨度、焦点或右键能力，故以带aria-colspan的网格格包裹既有编辑组件。

**闭坑**：显示一位小数仅发生在结果渲染处，插值和混合公式继续使用原始精度。右表说明明确标注Final_LTM_OE (EXIF)，与当前Pseudo插值实际使用的值一致，不能改用左侧独立混合结果或再缩放一次；两Ratio空格仅覆盖背景，其他结果格保持原主题样式。帮助说明使用正文字体、保留段落，不用公式等宽小字展示全部介绍。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；五语言JSON解析及机制帮助/换算文案的oe、percent、clip占位符检查通过；`git diff --check` 通过。未新增或运行自动化测试、未执行本地Rust/Tauri编译，真实桌面合并格交互及弹层显示未验收。

### 2026-12-08：扩展 BT Y Final 的 Pseudo-high AOE 与 Green Suppress 对照

**亮点**：`ChartMapMode.tsx` 扩展BT Final三列表，读取图片 `AE_TAG_OEV6_RGBMax_OE` / `AE_TAG_OEV6_LTM_OE` 与参数 `[0][3][1].97`；LTM blend复用 `HsYParameterCell`，草稿预览更新 `Final_LTM_OE=(blend×LTM_OE+(1000−blend)×LE_OE)/1000`，失焦/Enter提交并右键跳转选中原参数token。Final_LTM_OE显示EXIF OE和插值结果，两侧均附加百分比形式；Pseudo-high/Green Suppress分组通过现有 `FormulaHelpPopover` 提供可访问的问号帮助。相应翻译、loader调用用例、专题文档已更新。

**痛点**：本表同时混排EXIF读数、参数源输入和派生结果；若只增加静态行，blend修改不会更新最终计算，也不能跳转AE.cpp。沿用同一HsY源码对象使草稿、dirty状态、保存及token定位继续一致。

**闭坑**：blend缺失、ratio缺失/非有限时Final_LTM_OE显示 `-`；0权重有效。公式使用1000基数且不对EXIF ratio二次缩放，百分比显示为值除10。参数格仅在拿到真实FieldEntry时启用；右键目标用源码path/行号/ordinal。机制帮助按钮继续使用FormulaHelpPopover，表格颜色全部复用主题令牌。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；五语言 JSON 均包含新增9项HS Y文案；`git diff --check` 通过。同步更新 `scripts/face-link-target.test.mjs` 的 `.97` 源路径加载预期，本轮未运行自动化测试或本地Rust/Tauri编译；桌面右键、编辑、保存和主题显示未验收。

### 2026-12-08：HS Y计算结果统一一位小数并调整对照顺序

**亮点**：`ChartMapMode.tsx` 将BT metering插值、Pseudo Delta-Y、EXIF侧BT校正差值及参数侧BT校正值统一用 `formatOneDecimalNumber` 展示；插值和公式输入保留原始精度，EXIF/参数原始字段仍保持原样显示。`hsYFinalComparisonRows` 调整为ORIG_Y在Pseudo Delta-Y之前。`docs/features/FACE_TABLE_HEATMAP.md` 更新行顺序及显示规则。

**痛点**：统一格式化所有单元格会把源参数伪装成计算结果，故仅给派生行标记计算值并按该标记格式化；直接读入值不做定点小数转换。

**闭坑**：显示舍入不能参与双线性插值、差值或ORIG_Y求和；缺失数值仍显示 `-`，原始OE整数和BT_Y EXIF原值不变。对照顺序经后续调整为HSV6_BT_ORIG_Y、OEV6_Final_OE、Pseudo Delta-Y、HSV6_BT_OECORR_Y。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过。未运行自动化测试，未在原生Tauri窗口验收。

### 2026-12-07：HS Y参数编辑、图表分栏与BT Final对照

**亮点**：`ChartMapMode.tsx` 的HS Y表格复用HS Dark Area的网格、表头/行头/命中样式和 `HsWeightEditableCell`；新增 `HsYParameterCell` 将动态范围三项、BT Metering两行和Pseudo两轴/3×8矩阵接入输入预览、Enter/失焦提交、Escape撤销、右键提交后按路径/行/ordinal跳转选中。标题栏复用 `FaceTableSaveButton` 与既有保存草稿入口。直方图卡片内部使用左小表、右大图布局，原下方左卡改为三列五行BT Y Final对照；`hsYFinalComparisonRows` 显示原始OE、EXIF差值、共享Pseudo参数结果、BT原始值及原始值加参数Pseudo。新增文案补齐五语言，专题文档同步最终布局及公式。

**痛点**：旧HS Y只渲染静态文字，既无参数修改入口也无具体字段跳转，且动态范围独占下方卡片。编辑后既要实时计算，又要保留原始token供Escape和源码替换使用，因此本次以单字段预览派生计算源，编辑框继续读取提交源；源码更新及预览通过 `mapHsYSourceFields` 共用映射，避免某一组轴或矩阵落后。共享HS样式常量在文件后段初始化，HS Y样式定义随之移到该段之后，避免引用尚未初始化的边框令牌。

**闭坑**：对照表OE显示原始值，仅插值输入对OE/1000；EXIF Delta=OECORR−ORIG，参数OECORR=原始EXIF ORIG+参数Delta，不能用EXIF差值代替参数插值。计算使用未舍入值，缺值传播为 `-`；实际FieldEntry才可编辑，默认值和计算结果只读。右键通过现有提交回调和token序号选中，不按相同显示数值搜索；预览不覆盖提交字段，切源时丢弃旧预览。两个容器断点分别为640px（图表分栏）和780px（下方两卡），列宽由CSS统一控制，不加内联列宽覆盖。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；五语言JSON解析通过且各有12项HS Y文案；`git diff --check` 通过。静态核对现有 `ImagePane.handleSourceJump → ParamMapMode.sourceSelection` 接收行号/值/ordinal。仅同步已有HS Y用例的组件拆分适配，本轮未新增或运行自动化测试；原生Tauri中的编辑/保存/右键选中及窄窗口布局尚未验收，未运行本地Rust/Tauri编译。

### 2026-12-07：接入图片 Clip% 与 Pseudo Delta-Y

**亮点**：用户确认图片 Clip% 来自 `AE_TAG_OEV6_Final_OE` 且须除以1000。`ChartMapMode.tsx` 的 `HsYCard` 直接复用当前 `tomlData` 和 `readTomlValue`，按原始OE/1000派生Clip%，传入既有BT表及 `hsYPseudoInterpolation`；结果和列/角点高亮使用同一完整精度输入，沿用图片切换及参数草稿刷新，不新增状态或请求。功能契约同步到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：此前只有参数表及计算入口，图片Clip%来源和比例尚未确认，无法接通当前图片计算；直接使用原始OE会与表轴相差1000倍，导致落到错误区间或端点。

**闭坑**：仅对图片OE除以1000一次，不能再对参数Clip%列轴、Pseudo Delta-Y或高亮判断重复换算。保留小数精度，不能先用三位小数显示格式转换计算输入；0为有效值，缺失/非有限仍显示 `-`。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过。静态核对 `Isp6sAeVisual.tsx` 既有图片选择链路读取完整TOML、切图时清空旧数据并隔离过期请求，新增字段无需额外IPC。本轮未新增或运行自动化测试、未执行本地Rust/Tauri编译；真实图片与原生Tauri窗口联动尚未验收。

### 2026-12-08：修正 OE 百分比到 Clip 千分基数

**亮点**：`HsYCard` 先将 `AE_TAG_OEV6_Final_OE / 1000` 解释为百分数，再乘10映射到表格千分基数，计算保持原始精度。原始值11189现在使用111.89（11.189%）作为插值坐标，修正原先误把11.189当作千分轴值的问题；显示的EXIF OE仍保留原始整数。

**痛点**：仅除以1000得到的是百分数11.189，而参数表用千分基数，未把百分数再次转换到表格刻度，导致选在4~20低值列而非100~140区间。

**闭坑**：OE单位转换分两步：原始OE / 1000 = percent；percent × 10 = 1000-base Clip axis。表轴60表示6%，输入11.189%必须传111.89。只在图片输入处转换一次，EXIF展示和参数轴字段保持原值；不要把原始OE/1000直接传给伪Y插值。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过；静态计算核对 `11189 → 11.189% → 111.89`。未运行自动化测试或本地Rust/Tauri编译，真实图片的更新插值尚未在桌面窗口验收。

### 2026-12-07：BT Pseudo_Y 参数表与插值入口

**亮点**：`ChartMapMode.tsx` 在 BT Metering 表下新增 `BT Pseudo_Y`，精确映射 BV `[0][3][1][29].0~.2`、Clip% `[0][3][1][31].0~.7`、行优先矩阵 `[0][3][1][32].0~.23`；新字段沿用 `loadHsYSource` 和 `previewHsYSourceFromDraft`。`hsYPseudoInterpolation` 复用 `boundsForTableAxis` 得到两轴权重并组合角点，结果及命中单元格共用同次计算，表内结果只读。原 BT 表下的 BV/插值摘要和五语言旧键已移除，新增结果和缺值提示补齐五语言。

**痛点**：原右表560px最小宽度加左右20px内边距，在截图中约570px卡片内产生横向滚动；现改为100%固定表布局、比例首列和可换行数字。仓库现有 EXIF 资源中未找到能明确认定为当前图片 Clip% 的字段，不能将 OE 字段直接当作 Clip%。

**闭坑**：32号数组必须按每行8项解释，不能按嵌套数组路径读取或过滤缺项后移位；缺失参与角点时不得把剩余角点重新归一化而输出结果。本条首次实现时图片Clip%尚待确认，因此结果暂为 `-`；后续已按用户确认接入 `AE_TAG_OEV6_Final_OE / 1000`，见上条记录。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；五语言 JSON 解析通过、各有9项HS Y文案；`git diff --check` 通过，旧摘要翻译键及滚动容器样式已无引用。仅同步现有加载用例的新增路径预期，本轮未新增或运行自动化测试，未运行本地Rust/Tauri编译；原生桌面布局和真实图片Clip%联动未验收。

### 2026-12-07：HS Y 三栏布局与 BT metering 动态插值

**亮点**：`ChartMapMode.tsx` 将 HS Y 改为“带底部分隔线的读数摘要、独立全宽直方图、左右动态范围与 BT 插值表”三栏；新增表格逐列读取 `[0][3][1][25].0~.6` 和 `[0][3][1][26].0~.6`。复用当前图片 `imageBvValue`、`locateLinearInterpolationIndexes` 和 `interpolateNumericCurve`，将同一插值结果用于左侧 DR's BT% 原50格及右侧摘要，并高亮参与节点。新增字段纳入既有 HS 异步加载和 `previewHsYSourceFromDraft`，五语言资源补齐显示文案。

**痛点**：原 HS Y 网格同时在内联样式和容器 CSS 定义列宽，内联优先级会覆盖窄容器断点；新布局移除该内联定义。七列参数缺项时若先过滤再配对，会把不同下标的 BV 和 Brightest% 错配，因此按精确 path 保留空位。

**闭坑**：BV 表保持导入顺序，计算按数值定位；缺少完整 BV 轴、图片 BV 或命中节点值时显示 `-`，不得回退为原固定50或跨过缺失节点计算。BT metering 插值结果不等于 BT_Y；摘要中的参数 Y 暂保留 `-`。源码草稿投影须同步覆盖新增两组字段，不能只更新原动态范围三项。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过。仅同步调整已有 HS Y 用例的路径调用、翻译 mock 和缺值预期，本轮未运行自动化测试；未在原生 Tauri 窗口中验收布局、真实参数导入及切图联动，未运行本地 Rust/Tauri 编译。

### 2026-12-07：HS Y 卡片与动态范围示意图

**亮点**：HS 页在 Histogram Stretch Target 后新增 `HS Y` 卡片；第一栏从当前图片 `tomlData` 读取 `AE_TAG_HSV6_DT_FINAL_Y`、`AE_TAG_HSV6_MT_FINAL_Y`、`AE_TAG_HSV6_BT_FINAL_Y`，参数侧暂显示 `-`；第二栏并排显示“动态Y值范围”表和“Y值直方图可视化”示意图。动态范围表读取 `[0][3][1][34].0/.1` 及 `[0][3][1].102`，缺失时回退默认值 200、850、200；卡片顺序和折叠状态加入前端/Rust/TOML默认契约。

**痛点**：参数侧三项 Y 插值结果和直方图真实像素分布尚无已确认来源，不能把示意曲线或默认表值误报为完整参数计算结果。

**闭坑**：未确认的数据只显示 `-` 或注明默认/示意用途；EXIF 键使用实际资源命名（BT/MT 为 `Final_Y`，DT 为 `FINAL_Y`），参数路径保持用户给出的精确形式；新增 HS 卡片 ID 必须同步排序清洗、前端默认状态、Rust 默认状态和开发 state.toml。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`node --test scripts/face-link-target.test.mjs` 86项通过；`git diff --check` 通过。未在原生Tauri窗口中验收。

### 2026-12-07：FaceProb 三卡片底部对齐

**亮点**：`ChartMapMode.tsx` 的 `faceProbabilityCurveGridStyle` 使用 `alignItems: stretch`，移除映射卡片单独的 `alignSelf: start`；三卡片横排时由同一网格行统一高度，顶部和底部同时对齐，继续复用既有容器断点。

**痛点**：此前以顶部对齐及各自内容高度布局，映射卡片与两张概率图卡片底部不在同一水平线上。此处按本轮需求替代历史“映射卡片按内容高度显示”的布局选择。

**闭坑**：同一网格行的卡片应由stretch统一高度，不设置独立固定高度或底部位移；窄布局分行后各行仍按原断点排布。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过。未在原生Tauri窗口中验收。

### 2026-12-07：取消 NorT/BT Metering 标题背景

**亮点**：`ChartMapMode.tsx` 的 `NsNorTParamTable` 增加默认关闭的 `transparentTitle` 展示选项，仅在 NorT/BT 共用的 `meteringTitle` 调用点启用，使 `NS Normal Y Metering%` 和 `NS BT Y Metering%` 标题格背景透明；复用原网格、文字及边框。功能契约同步到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：两格与其他表头共用 `nsNorTGroupedTitleStyle`，修改共享背景会同时影响其他表头，因此在指定调用点覆盖背景。

**闭坑**：`transparentTitle` 只控制标题格的背景，默认值为false，不改变Pcnt%标签、数值输入、其他表头或DT表格样式。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过；`git diff --check` 通过。未在原生Tauri窗口中验收。

### 2026-12-07：修复 NS DT 示意图跨出所属卡片

**亮点**：`NsDtLowBndChart` 保留左表标题格top和Limit末格bottom的纵向测量，横向改为所属卡片内容区左右各12px，不再从左表right推导负偏移；恢复DT右侧Panel及 `nsProbabilityChartCardStyle` 原有溢出裁切，去掉为跨分隔条绘制而增加的层级。图体沿用独立定位与单个观察器，`docs/features/FACE_TABLE_HEATMAP.md` 同步为“卡片内包含、上下对齐”的最终契约。

**痛点**：上一轮把两角对齐实现为横向跨越卡片/分隔条，显式设置 `overflow: visible` 后图框左侧位于 `NS Y Metering%` 卡片外。旧浏览器检查只断言图框位于整个DT分割组内，遗漏所属卡片边界，不能证明图表归属布局正确；本条替代上一条允许跨卡片绘图的实现要求。

**闭坑**：左表只决定图框纵向位置与高度；图表横向尺寸必须由右卡片自身决定。验证须同时检查完整SVG与图框在右卡片内容区内、左右留白一致、Panel/卡片仍裁切、上下对齐不超过1px；不能只检查DT总容器或用裁切隐藏实际溢出的SVG。

**验证**：Node `22.23.5` 下 `npm run typecheck` 通过。`python .tmp-ns-mix/check-dt-containment.py` 使用当前完整组件与模拟C++ IPC，在深浅主题、DPR1/1.5、六种窗口宽度、560/900宽度下分隔条双向/极限拖动、400px内容区、编辑/Escape/提交/重解析/源码跳转、折叠展开中共64组检查通过；完整SVG和图框均在右卡片内，左右图框留白均为12.6px（含描边半宽），上下几何对齐最大误差0.6px，无文字裁切、水平溢出或pageerror，观察器释放/恢复通过。已目视检查浅色截图，证据位于忽略目录 `.tmp-ns-mix/ns-dt-contained-*` 和 `dt-containment-results.json`。`git diff --check` 通过。未在Windows原生Tauri窗口或用户真实文件中验收，未运行本地Rust/Tauri编译，未提交或推送。

### 2026-12-07：NS DT 示意图外框按表格两角对齐

**亮点**：`ChartMapMode.tsx` 的 `NsDtLowBndChart` 复用现有单个尺寸观察器，测量 `NS DarkY Metering%` 标题格右上角及末表Limit数值格右下角，将图框左边缘、顶部和底部定位到对应边界。右图采用绝对定位，不参与两列内容高度计算；DT右侧Panel/卡片允许图框延伸到左表右边缘，原8px分隔条保留并置于图框上层，SVG不拦截指针。`docs/features/FACE_TABLE_HEATMAP.md` 同步更新为本轮外框对齐契约。

**痛点**：旧测量从首个数值格顶部计算纵轴，图表另有12px内边距和SVG装饰框偏移；它满足历史轴线对齐需求，但无法满足本轮“整张图框对齐标题格顶部、末格底部和表格右边缘”。只改固定高度或平移量会在拖动分隔条和额外高度下再次错位。

**闭坑**：测量必须使用实际单元格边界，不能把标题行顶部替换成Pcnt%数值行顶部；图框高度取Limit末格bottom减标题格top，图内轴线与文字保留独立内边距。绝对定位尺寸不反馈到表格高度；观察器只在尺寸/相对位置改变后更新状态，折叠时disconnect，展开后重新绑定。前几轮FaceProb尚未提交的布局改动保留，不把其验证纳入本轮DT结果。

**验证**：Node `22.23.5` 下 `npm run typecheck`、`node --test scripts/face-link-target.test.mjs`（82项）通过。`python .tmp-ns-mix/check-dt-frame.py` 使用当前完整组件和模拟C++ IPC，在深浅主题、DPR1/1.5、560/780/900/1070/1320/1600宽度及分隔条拖动、400px内容区、编辑/Escape/提交/重解析/源码跳转、折叠展开中共52组检查通过；图框左/上/下几何边界最大误差0.6px，文字无裁切、无水平溢出、观察器释放/恢复正确，无pageerror。已目视检查浅色截图；截图及JSON位于忽略目录 `.tmp-ns-mix/ns-dt-frame-*`、`dt-frame-results.json`。`git diff --check` 通过。未在Windows原生Tauri窗口或用户真实文件中验收，未运行本地Rust/Tauri编译，未提交或推送。

### 2026-12-07：FaceProb 概率图纵轴增高并放大当前点标注
**亮点**：`FaceProbabilityCurveChart` 的 SVG viewBox 高度从 224 调整为 344；在截图所示约 340px 图卡宽度下，绘图区按 `xMidYMid meet` 缩放后的纵轴高度约 190px，接近左侧两张插值表合计高度。当前轴值标签改为 16px，当前概率标签改为 18px 并加粗，定位计算增加对应文字宽度余量。
**痛点**：原 520×224 画布在窄图卡内等比缩放后，纵轴只有约 130px，明显短于左侧两张参数表；当前点与概率文字按小字号绘制，截图中难以辨读。
**闭坑**：SVG 使用 `xMidYMid meet` 时，实际高度受容器宽高共同约束；调整 viewBox 后需同时检查轴线高度、底部刻度区和当前标签边界，不能只增加 CSS 高度或拉伸 SVG。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过。

### 2026-12-07：FaceProb 计算值只读样式与图表高度优先
**亮点**：`FaceProbabilityAxisValuesTable` 的四个概率结果单元格继续使用非输入元素，并改用中性灰背景、粗体和默认光标；新增的 `SZ Prob`/`Loc Prob` 标题行居中。FaceProb 三卡片网格改为顶部对齐，右侧两张图表卡片设置 `minHeight: 280`，绘图区至少保留 220px，映射卡片按内容高度显示。
**痛点**：三卡片等高拉伸时，映射表的内容高度会决定图表卡片的可视比例，窄窗口下图表区域不够突出；计算结果使用品牌色背景时也容易与可编辑输入混淆。
**闭坑**：图表卡片高度优先必须配合 `alignItems: start`，否则映射卡片仍会被网格拉伸；只读计算值保持 `div`，不接入编辑回调，不添加虚假的输入语义。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过。

### 2026-12-07：FaceProb 映射卡片进一步收窄并增加分组标题
**亮点**：FaceProb 三列网格中的映射卡片最小列宽调整为 `175px`；`FaceProbabilityAxisValuesTable` 在每张三列参数表前增加跨列 `SZ Prob` 或 `Loc Prob` 标题行，复用卡片标题栏背景、边框和顶部圆角，数据列仍保持原有对齐。
**痛点**：仅缩小左侧卡片会让两张参数表缺少分组语义，用户需要通过 `SZ_Small2Big`、`Loc_Near2Far` 推断所属概率轴。
**闭坑**：分组标题必须使用 `grid-column: 1 / -1` 覆盖三列，不能额外嵌套表格或修改数值列定义；标题行插入在现有首行前，编辑、源码跳转和保存回调继续绑定原字段。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过。

### 2026-12-07：FaceProb 映射表标题列按内容收窄
**亮点**：`faceProbabilityValuesTableStyle` 使用 `max-content repeat(2, minmax(0, 1fr))`，让 `SZ_Small2Big`、`Loc_Near2Far`、`Prob` 标题共享由最长标题决定的最小宽度，剩余空间继续由两个数值列平分。
**痛点**：原左侧列使用 `2fr`，在窄卡片中占据数值列两倍宽度，四个标题单元格周围出现明显空白。
**闭坑**：标题列不能固定像素宽度或依赖当前窗口宽度；保留单元格内边距和 `white-space: nowrap`，避免最长标题换行，同时让数值列保持 `minmax(0, 1fr)` 以防窄布局溢出。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过。

### 2026-12-07：FaceProb 参数映射卡片改为左侧动态布局
**亮点**：`src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx` 将“参数插值结果映射”与 SZ Prob、Loc Prob 统一放入三列网格，默认顺序为映射表、SZ Prob、Loc Prob；通过 `faceProbTableCard` 的 inline container 在窄宽度切换为映射表整行、两张概率图并排，再切换为三张卡片纵向排列。映射表内部在宽布局上下排列两组轴值，窄布局改为并排，复用已有编辑、保存、源码跳转和折叠状态。
**痛点**：原实现把映射表夹在两张概率图之间，容器缩窄时只能整体压缩，参数列和图表可读宽度同时下降；直接增加固定宽度会导致更小窗口横向溢出。
**闭坑**：布局断点必须基于 FaceProb 卡片容器宽度而非视口宽度；三张卡片的 grid 子项需要显式设置映射表整行规则，轴表格也要在同一断点调整列数，不能只改变外层顺序。`axisMappingExpanded` 仍同时控制映射表与两张图的内容显示。
**验证**：`npm run typecheck` 通过；`git diff --check` 通过。未在 Tauri Windows x64 产物中实测截图所示宽度、折叠和编辑交互，未运行 Rust/Cargo 编译或测试。

### 2026-12-07：诗词标题栏返回主页并移除设置快捷键
**亮点**：`src/components/shell/TitleBar.tsx` 的诗词按钮点击统一导航到 `/home`，无障碍名称复用五语种主页快捷键标签，右键刷新诗词行为保持不变；`src-tauri/src/shortcuts.rs`、`src/types/ipc.ts`、`src/views/settings/ShortcutPanel.tsx` 及 Rust/前端启动接线统一移除 `settings` 全局快捷键动作。托盘设置菜单和设置页面入口保持可用。
**痛点**：旧 `state.toml` 可能包含 `[shortcuts].settings`；删除前端字段时还需明确 Rust 反序列化和后续保存行为。
**闭坑**：`Shortcuts` 结构在 Rust 与 TypeScript 两端只保留 `home`、`exit`、`poetry`；Serde 读取旧字段时忽略它，重新序列化不会写回 `settings`。新增 `src-tauri/src/shortcuts.rs` 和 `src-tauri/src/config/state_schema.rs` 回归用例覆盖该兼容行为。
**验证**：`npm run typecheck` 通过；`node --test scripts/workspace-persistence.test.mjs` 通过（13 项）；五份翻译 JSON 解析通过；`rg` 未发现设置快捷键动作或翻译 key。`rustfmt --check --edition 2021` 未通过，原因是受影响 Rust 文件原有的大量格式差异，未执行整文件格式化；未运行本地 Cargo 编译/测试和 Tauri 桌面交互验收。

### 2026-12-04：NS指定参数格默认文字、Tips拆分和图表边界对齐

**亮点**：`ChartMapMode.tsx` 的EVD、Flat概率、Sky概率及Skysup参数格统一透明背景/继承文字色，复用 `plainValue / nsPlainParameterCellStyle`，静态标签和原焦点描边保留。EVD改等宽三列，末行Tips/说明为1:2，Tips与Pcnt%同宽同底，说明改 `1000 base,300=30%`。Normal/BrightTone THD表顶部6px圆角，DT首表顶部和末表底部通过 `roundedTop/roundedBottom` 裁切，Up Limit/Limit值内侧角5px。概率图不再因高度不足回退轴位置，按目标数值格bottom加32px扩展viewport最小高度，Area分割组height=auto。DT图按首/末数值行测量轴高，并根据两列居中布局计算顶部留白，扩展原尺寸观察器而不新增实例、全局状态或IPC。

**痛点**：上一轮轴对齐仍有 `targetY<=height-30` 条件，图体稍矮时回退固定底边距，截图中概率横轴比参数表底提前。DT旧轴高取整组三表top/bottom，500格位于首表第二行，因此即使总高度相同也不能同时对齐500top与280bottom。用固定translate补偿会随容器高度变化失效，本次根据值行跨度/表格跨度/首值偏移计算SVG上边距，两侧内容均居中，在额外400px高容器也通过。浏览器检验首次用Playwright的SVG line bounding_box，包含3px描边比几何轴线多约1.5px，改为DOM几何位置测量后确认真实对齐，未改产品轴线绕过检验。

**闭坑**：plainValue必须覆盖命中及聚焦状态的颜色，不能取消输入预览、保存、源码跳转或字体继承；仅修改指定列，Flat THD/Metering和BV/THD大表保留原主题角色。Tips不得再用跨整列说明，拆分后必须仍共享四行轨道。动态轴底边由实际末数值格确定，视口高度扩展不能改变参数表自身尺寸；折叠时观察器disconnect，展开重新测量。DT对齐使用绿区/坐标轴几何top/bottom而非箭头尖端或外装饰框，表格整体仍居中；图体完整包含括号、百分比、Dark Y值，不更改Target或EXIF来源。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 189项全部通过，扩展既有Flat/Sky/EVD行为检查透明/继承色并继续运行全部编辑/来源用例。`python .tmp-ns-mix/check-cell-edges.py` 使用完整组件和模拟IPC，深浅主题×DPR1/1.5×780/1070/1320/1600宽度、三组分隔条拖动、额外400px DT高度及折叠展开等共36布局检查Tips精确比例/表头对齐、指定参数格颜色、各圆角、概率轴与末格bottom误差≤1px；DT最大top误差约0.089px、bottom约0.129px，表格组仍居中，SVG文字无裁切。另测平坦概率预览/Escape/提交/重解析/右键、Skysup原文修改/还原/保存与 `.42` 跳转，三卡折叠各释放一个观察器、展开恢复，无pageerror。自然内容高度截图与结果在忽略目录 `.tmp-ns-mix/ns-cell-edges-*` / `cell-edges-results.json`；未给Area截图强制高度。未本地编译Rust/Tauri、未在Windows原生窗口或用户真实文件中验收，未提交/推送。

### 2026-12-04：NS四图当前点标注合并与表格底边对齐

**亮点**：`ChartMapMode.tsx` 的BV/CDF插值表八个数值格通过 `plainBackground` 设置透明，保留静态标签背景与字重/焦点；原编辑/跳转组件复用。四张概率图共享新展示辅助函数 `layoutNsProbabilityPointLabel`，空间足够时输入值在概率值上方、两行冒号/数值共列，空间不足时显示 `BV,P:801,497.1` 等合并文本；移除横轴下旧当前值，Area百分比仍在标题中。BV/CDF图通过共享表格ref对齐CDF末格底边，NorT/BT图按各自参数表末格底边对齐；扩展既有ResizeObserver同时观察表格容器，复用宽高比较和卸载disconnect，不新增计时器、缓存或IPC。

**痛点**：原图将当前输入固定放在横轴下、概率放在当前点附近，无法直观看出两者对应；旧横轴用固定48px底边距，和左侧实际表高无关。仅使用整表外框bottom会比用户指定的末格底边多1px，现读取最后输入外框bottom。最窄列端点刻度错行时，最初28px底边距裁切末行约1.8px，改为自身32px留白、对齐目标须留至少30px后复测无裁切。截图夹具强制低图体只用于验证合并标注，最后仅截取图本身，避免把人为低高导致左表裁切当成产品效果。

**闭坑**：背景透明例外仅BV/CDF参数表八格，不能全局移除NS所有轴/命中底色。底边对齐仅在参数表确实位于图左侧且有刻度余量时使用，窄布局换行不可将上一行表底当成下一行轴位置；显示位置测量不能影响表格自身高度形成反馈。联合标注只从原当前值/插值结果格式化，不倒灌计算，横轴名与BV/CDF/NS_EVD/Sky输入保持一致；两行共用冒号坐标，单行仍保留明确轴名/P/数值顺序。四图均须覆盖区间内外、零/1024概率、靠边和低高度，折叠重建清理观察器。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 189项全部通过，新增两项行为用例覆盖联合标注两行/单行、横向边界/碰撞回退及八格透明/其他表配色隔离。`python .tmp-ns-mix/check-point-labels.py` 使用完整组件/模拟IPC，在深浅主题×DPR1/1.5×1070/780/560/420四宽度与四组输入中逐图检查文字无裁切、两行冒号与数值坐标相同、当前输入不留在横轴下；BV801显示497.1，表末格与轴线底边误差≤1px，NorT/BT符合空间条件时同样对齐。低高度强制回退合并格式；编辑BV y1预览/撤销/Enter与重解析更新497.1↔760.5，右键路径保持 `.41`，折叠观察器减少2、展开恢复，无pageerror。截图/结果位于忽略目录 `.tmp-ns-mix/ns-point-*` / `point-label-results.json`。未本地编译Rust/Tauri、未在Windows原生窗口或用户真实数据中验收，未提交/推送。

### 2026-12-04：NS表格回归Face数据语义与插值命中配色

**亮点**：`ChartMapMode.tsx` 的 `nsCardPalette` 调整为绿色轴/标签、中性普通数据、24%浅紫命中数据、淡紫嵌套标题；主标题恢复项目Background2。NorT/BT的BV轴新增axis显示变体，与THD数据行分离。`NsProbabilityTableValueCell` 新增axisHeader/active显示属性，BV/CDF/Flat/Sky四组概率表按原 `locateLinearInterpolationIndexes` 派生真实命中，参数预览和图片输入变化时自动更新。结果/命中用加粗品牌文字，聚焦独立2px内描边；统一主题外框Stroke1/内部Stroke2，普通数值取消上一版整表紫底/紫字。`docs/features/FACE_TABLE_HEATMAP.md` 写入六条配色准则、角色映射和可检查阈值，复用原令牌，不新增颜色常量、依赖、IPC或观察器。

**痛点**：上一版参照Face小型插值映射表，将所有NS数值染成紫色；与本次Face大表参考中“普通白底、命中浅紫”的数据语义不符，普通格与命中格竞争注意力。轴与数据原共用curve样式，不能单独保持轴绿底。新的品牌命中文字沿用82/18混合后，深色绿色轴底对比度约4.10:1；调整为70/30后检查最小4.91:1。原品牌Stroke1焦点在深色绿轴底仅2.57:1，改为同一可读品牌强调色；验证需等待已有outline-color过渡完成，不能将中间OKLab颜色按sRGB误解析。粗灰表框与高饱和大底色共同增加视觉干扰，本次转为主题细分隔线并保留原尺寸边界。

**闭坑**：currentValue必须分别接BV、CDF、NS_EVD与天空BV，不能因统一表格样式混用输入。命中是插值节点集合：精确/区间外只标单端、区间内两端，反向轴按原索引映射，无效曲线或输入不标命中；不改变计算器、不回写EXIF。轴在命中时保留绿底，以字重和字色强调，数据才用浅紫底；焦点描边与命中状态分开，不以“可编辑”作为紫色高亮依据。主题对比度需同时覆盖绿轴、普通底、命中底和焦点线；缺失红色/Max徽标、无间距Probability、四行对齐均保留。

**验证**：Node22下 `npm run typecheck` 通过；`npm run sync:test` 187项全部通过，新增行为测试覆盖三类实际表格的内部/节点/越界/反向/无效输入高亮与轴数据角色。`python .tmp-ns-mix/check-ns-semantic-colors.py` 使用完整组件/模拟IPC，在深浅主题×DPR1/1.5中检查NS轴底和命中底与Face实际样式一致，BV/CDF/Flat/Sky随着三组图片输入正确更新，普通THD保持中性；无效输入清空命中。检查编辑预览1024→512、Escape、Enter/重解析、右键精确源码路径、Missing/Max原色、1070/780/560/420四宽度零间距与表格无横向溢出，无pageerror。表格数值文字最小对比度浅8.96/深4.91，焦点线在普通/命中/绿轴三底色检查的最小对比度同为浅8.96/深4.91；截图和数据位于忽略目录 `.tmp-ns-mix/ns-semantic-*`。NorT/BT截图延续夹具290px限制以审阅颜色，未改变产品高度。未本地编译Rust/Tauri、未在Windows原生窗口或用户真实文件中验收，未提交/推送。

### 2026-12-04：NS配色对齐Face嵌套Target和概率表

**亮点**：`ChartMapMode.tsx` 新增 `nsCardPalette`，NS主卡、子卡和表格标题分别采用Face的18%/20%品牌背景混合，字段标签复用Face插值表浅绿语义变量，数值背景复用38%品牌混合。新建NS专属主/子标题及结果样式，仅替换Night Scene/Probability/NorT/BT/DT调用点，原共用标题背景与其他页面保持原入口；数值前景按语义令牌提升可读性，命中BV/THD用62%混合背景与普通值区分。所有布局和原计算、输入/保存、源码跳转沿用，功能契约更新到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：原NS使用统一中性色标题、部分浅绿表头与白色数值，层级和Face参考不一致。直接复制Face的 `colorBrandForeground1` 时，深色38%品牌底数值对比度约3.42:1，改Foreground2仍约4.11:1；最终将Foreground2与正文前景色按82/18混合，普通数值深色对比度5.45:1、浅色8.06:1。验证脚本首次把浏览器 `color(srgb ...)` 的0..1分量当作0..255，曾误报浅色3.11:1；修正颜色格式解析后才使用真实对比度结论。普通格从白色改为淡紫后，原42%命中底与38%普通底差别过小，因此仅NS曲线表命中底提高到62%。

**闭坑**：不能直接修改所有页面共用的threshold/nsNorTPanel标题样式；通过NS派生样式隔离影响。Face参考配色必须使用主题语义变量，不能将截图RGB写死到组件。Night Scene缺失/Max分支保留原边框和背景语义，无缺失普通分支才使用淡品牌底色；Probability上轮零padding/gap规则不可回退。深浅主题都要验证普通/命中/聚焦数值可读性，不能仅从浅色截图判断。

**验证**：`npm run typecheck` 通过，`node --test --test-reporter=spec scripts/face-link-target.test.mjs` 79项通过，`git diff --check`通过。`python .tmp-ns-mix/check-ns-colors.py` 使用完整组件/模拟IPC，将NS9个嵌套标题、五张主卡标题、标签/数值背景与实际Face样式计算结果比较；深浅主题×DPR1/1.5验证可编辑数值含命中格对比度≥4.5，标签最小浅18.18/深10.32，普通数值最小浅8.06/深5.45。检查缺失/激活配色与原HS函数完全相同、缺Y实际告警、编辑预览1024→512/Escape/右键源码、三种宽度零间距，无pageerror。截图与数据在忽略目录 `.tmp-ns-mix/ns-colors-*`；NorT/BT截图为隔离夹具限制已有满高面板至290px，仅用于颜色审阅，未宣称产品高度行为改变。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实数据中验收，未提交/推送。

### 2026-12-04：NS Probability第三栏去除外侧和子卡间距

**亮点**：`ChartMapMode.tsx` 将 `nsProbabilityBodyStyle.padding` 与三卡grid gap改为0，新增 `nsProbabilityEmbeddedCardStyle` 让参数卡和两张图贴合父卡片第三栏，取消三卡圆角、阴影与独立外框。沿用现有容器查询，宽布局用单侧竖分隔线、换行和纵排用对应横/竖分隔线，保持边界连续，不新增状态或观察器。参数表内部编辑留白保留，Area/DT的共享图卡样式不变。

**痛点**：原第三栏10px padding加三卡10px gap及圆角形成明显空带。初版复制原卡片样式后inline `border:none` 覆盖了CSS设置的border-left，几何检查发现分隔线实际为0；改成独立内嵌样式、不写border shorthand后验证单条线宽通过。

**闭坑**：父框承担外侧边界，子卡只在交界处绘制一次；740/440容器断点换行后不能保留错误方向的分隔线。不能修改全局 `nsProbabilityChartCardStyle` 以免影响NorT/BT/DT。保留图轴必要留白，不通过缩放或裁切坐标文本填满视觉空白。

**验证**：`npm run typecheck` 和 `git diff --check` 通过。`python .tmp-ns-mix/check-prob-flush.py` 在深浅主题×DPR1/1.5×1070/780/560/420四宽度共16布局检查padding/gap为0、父子左右/上下边界及相邻卡片间距误差≤0.1px、交界仅1px线、无阴影/圆角、1024概率标注无裁切，无pageerror。截图和结果在忽略目录 `.tmp-ns-mix/ns-prob-flush-*` / `prob-flush-results.json`。本轮仅修改样式，未重复计算测试；未本地编译Rust/Tauri，未在Windows原生窗口验收，未提交/推送。

### 2026-12-03：NS Probability独立插值表与三卡响应布局

**亮点**：`ChartMapMode.tsx` 的NS Probability新增左侧BV&CDF参数卡，`NsProbabilityInterpolationTable` 按BV/CDF分别展示标题、Interval/端点名、横轴值与概率四行表；复用 `NsProbabilityTableValueCell`、原FieldEntry和父级预览/提交/保存入口。图内标题及右上角旧表通过既有showTitle/showEditor属性关闭，BV/CDF图启用已有fitContainer绘图。命名容器查询实现宽容器三卡等高并排、中容器参数两表横排在上/两图在下、窄容器全部纵排，避免将主窗口宽度误作源码卡片可用宽度。新增标题补齐五语言，功能契约同步到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：原BV/CDF图使用430×200坐标系并在右上角叠放编辑表，重复标题和编辑表占用绘图区；移动表格后若仍使用旧缩放与留白，图形在三列布局中会变小。启用真实尺寸后，在约246px图宽、概率1024的验证中发现 `P:1024.0` 顶部越界约1.1px，根因是候选标注允许top>=chart.top-10，而响应式chart.top仅6px；将响应式候选框限制在顶部4px内侧后复测通过。

**闭坑**：八个输入必须分别绑定BV `.38/.40/.39/.41` 与CDF数组 `[12].0/.1`、`[13].0/.1`，不能只按x0/y0名字共用回调。保留原curveId.fieldId.path标签、原始参数文本和缺失只读状态，修改后仍需检查曲线/摘要/帮助/保存一致。容器宽度740/440两级切换需覆盖实际源码卡宽度；SVG绝对填充viewport以免尺寸更新反向撑开自身。尺寸观察器沿用现有比较/零尺寸过滤/卸载disconnect机制，折叠释放BV/CDF两实例，不新增参数缓存或IPC。高/零概率、区间外当前值与窄容器均须检查标注完整显示，不以裁切换取布局适配。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 186项全部通过，新增行为用例验证八字段的准确值/曲线归属/提交/源码路径及缺失禁用，原摘要测试改从新参数表触发预览，五语言键检查扩展新标题。`python .tmp-ns-mix/check-prob-layout.py` 使用完整组件/模拟IPC，在深浅主题×DPR1/1.5×1450/1000/780/560/420五宽度检查三卡排布、等高、SVG实际尺寸、无重复标题/图内输入及文字裁切；验证八格预览/Escape/Enter重解析/右键、256→384概率与帮助代入、聚焦保存、区间内外/0及1024概率、五语言×两宽度，并确认折叠观察器减少2、展开恢复，无pageerror。截图和结果保存在忽略目录 `.tmp-ns-mix/ns-prob-three-cards-*` / `prob-layout-results.json`。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实AE.cpp/图片中验收，未提交/推送。

### 2026-12-03：缩短NS BT计量表标题

**亮点**：`ChartMapMode.tsx` 的BT `meteringTitle` 改为 `NS BT Y Metering%`，复用原四行共享网格和标题样式；功能文档同步当前名称。

**痛点**：原 `NS BrightTone Y Metering%` 在约538px的三组表中容易换行，占用更多行高。

**闭坑**：缩写仅用于用户可见标题，参数 `[0][3][1].27`、编辑/跳转与计算接线继续使用原入口；不因标题改名重命名字段或调整其来源。

**验证**：`npm run typecheck` 通过；`python .tmp-ns-mix/check-bt-short-title.py` 在完整组件/模拟IPC、深浅主题及780/900/1000三宽度验证新标题、无裁切、第三行严格对齐，无pageerror，截图位于忽略目录 `.tmp-ns-mix/ns-bt-short-title-*`。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实数据中验收；本轮仅改显示文案，未重复运行计算测试，未提交/推送。

### 2026-12-03：平坦概率表单元格标签缩短

**亮点**：`ChartMapMode.tsx` 的共享 `NsFlatProbabilityTable` 将行标签改为 `EVD / Prob`，列标签改为 `EVD_L / EVD_H`，NorT与BT同步生效，表格标题保留 `NS flat Prob`。

**痛点**：原单元格标签含重复NS前缀，窄列下更易换行。

**闭坑**：本次仅修改可见标签，保留参数字段、输入aria-label、源码跳转标签与计算逻辑。

**验证**：`npm run typecheck` 通过；未运行桌面交互验收。

### 2026-12-03：NS BT三组四行布局与共享平坦概率编辑

**亮点**：`ChartMapMode.tsx` 的BT参数区复用NorT四行subgrid、表头与单层细圆角边框。左组移除百分比说明行，中组复用 `NsFlatProbabilityTable`，右组将原Skysup标题改为 `NS SKY BV Prob` 并删除重复标题；右组第二行保留 `.42` 的原文编辑，天空概率两行移至第三/四行。`NsSkyBvTable` 变为带名称外层table内的rowgroup。`NsFlatProbabilityTable.sourceLabel/lastGroup` 区分BT跳转标签与中列分隔线；直接消费BT现有 `flatProb` 和预览/提交回调，不复制曲线数据。两张Area默认参数/曲线比例统一65/35、参数最小60%，沿用各自保存key；删除废弃的BT两列堆栈和说明样式。

**痛点**：BT旧布局把两张参数表和说明堆在左侧，Skysup与独立天空标题/两行数值堆在右侧，共五行，无法直接套四行共享布局；仅新增平坦概率列会留下重复标题和不对齐的第五行。移除的是重复标题与说明，不能删除Skysup参数本身或将 `.42` 混入天空曲线数字序列。已有Skysup测试仍断言旧标题，首次专项测试因此失败；按本次明确的标题改名更新断言后完整回归通过。

**闭坑**：四行必须共同继承父轨道，右侧Skysup标签占前两列、数值占第三列，天空rowgroup只覆盖第三/四行；中列由 `lastGroup=false` 画一条右分隔线，最右组不重复画边框。BT平坦概率仍用NS_EVD和 `.34/.36/.35/.37`，天空用图片BV和 `.43/.45/.44/.46`，不能因相邻展示而互换。平坦编辑应同时重算NorT/BT，天空曲线只消费天空参数；完整精度与混合阶段顺序保留。Skysup仍原文编辑、无悬浮提示、可保存并按当前token源码跳转，不能为了改布局绕开原field/byte列处理。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 185项全部通过；扩展既有概率表行为测试覆盖BT平坦四字段的预览/提交/跳转与 `NS.BT` 标签，更新Skysup标题断言。`python .tmp-ns-mix/check-bt-layout.py` 使用完整组件/模拟IPC，在深浅主题×DPR1/1.5×780/1000/1450三宽度及最小参数比例检查三组四行上下边界误差≤0.05px、单层边线、无溢出；逐个验证十个数值及Skysup的预览/撤销/Enter提交/重解析/右键token和聚焦保存。BT平坦y1预览512时，NorT曲线及两侧THD更新、天空曲线保持原参数，撤销恢复、提交后两卡表格一致，无pageerror。截图与结果保存在忽略目录 `.tmp-ns-mix/ns-bt-four-rows-*` / `bt-layout-results.json`。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实AE.cpp/图片中验收，未提交/推送。

### 2026-12-03：NS NorT三组参数表共享行高与单层边框

**亮点**：`ChartMapMode.tsx` 的 `nsNorTParamTablesStyle` 统一定义四行 `minmax(28px, auto)`，左侧Flat THD/Metering、中间EVD、右侧平坦概率表通过CSS subgrid共享行轨道，左侧各参数表占两行。窄列换行时同行同步增高，编辑控件沿用原组件和字段回调。新增 `nsNorTGroupedTableBorder / nsNorTGroupedTitleStyle / nsNorTGroupedValueCellFrameStyle`，组合表只画一层语义令牌细外框、单侧组间分隔线及6px圆角，表头底色统一；右列和底行不叠加边框。分组样式仅用于NorT，BT/DT继续使用原普通参数表样式，不增加观察器、IPC或依赖。

**痛点**：原左侧两张52px表之间有10px gap，EVD也使用26/26/10/26/26五行，右侧概率表则把114px高度分配给四行，三组独立计算高度使第三、四行横线错开。父外框、各组外框与单元格右/下边线同时绘制，组合处出现粗细不一和双线；仅把总高度设置成相同数值不能保证对应行对齐。

**闭坑**：保持四行由父网格统一分配，不能向左侧堆栈或EVD重新加入间隔/固定总高；使用subgrid时左侧两张表各占两行，另外两组覆盖全部四行。内部分隔线只绘制一次，焦点继续内嵌，避免边框变化挤动列宽。窄列应换行并同步增高，不裁掉标题。数值仍传原field.value，概率预览/撤销/提交与源码跳转必须保留，不能为视觉对齐替换已有输入或数据映射。

**验证**：Node22下 `npm run typecheck` 与 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`（78项）通过。`python .tmp-ns-mix/check-nort-alignment.py` 在完整组件/模拟IPC中，覆盖深浅主题×DPR1/1.5×780/1000/1450三宽度及参数侧最小分隔比例，逐行检查三组标题、标签、输入框上下边界误差≤0.05px，连续无间隔，边框单层且无内容溢出。另逐个验证八个数值输入的聚焦、Escape撤销、Enter提交/重解析和右键源码token，概率预览继续改变右侧曲线，无pageerror。截图与结果保存在忽略目录 `.tmp-ns-mix/ns-nort-aligned-*` / `nort-alignment-results.json`。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实AE.cpp/图片中验收，未提交/推送。

### 2026-12-03：NS DT三表垂直居中、百分比括号与Dark Y图片值

**亮点**：`ChartMapMode.tsx` 的 `nsDtTableStackStyle` 使用flex扩展与 `justifyContent: center`，将三张表整体置于标题下方内容区中央，复用原尺寸观察器测量三表首尾跨度，纵轴高度仍与表格总高一致。百分比括号终点与绿色区域右边界共用 `greenRightX`，包括内部Dark Y标记，文字按完整跨度居中。父组件通过 `nsDtImageYValue → NsDtAreaCard.imageYValue → NsDtLowBndChart.imageY` 单独传递图片 `AE_TAG_NS_DT_Y`，显示 `Dark Y 68` 等真实值；不新增IPC、缓存或观察器。功能契约同步至 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：表格栈原只取内容高度而贴顶，图表含轴外标注的高度使左侧底部留白集中；括号原只到内部标记线，遗漏绿色区域尾段。原图只写Dark Y，没有图片亮度值。新增数值沿用左侧锚点时，在约181px最窄图宽与 `Pixels #` 重叠；移至内部标记线右侧后截图又发现绿色区域边界穿过数值，最终放到绿色区域右边界外侧，重新检查深浅主题截图。

**闭坑**：表格居中只能改变上下留白，轴高测量必须取首表top至末表bottom，不能取已扩展的整个栈高造成布局反馈。括号与百分比中心必须共用绿色区域边界，不能再次只用内部标记线坐标。Dark Y数值严格取 `AE_TAG_NS_DT_Y`，与参数Pcnt%、THD、Limit及 `NS_LOWBND_Y` 别名隔离；零显示0，缺失/无效显示“-”，切图更新，编辑参数不伪造新图片亮度。该数值只用于标注，不更改现有Target的Y来源优先顺序或计算逻辑。

**验证**：Node22下 `npm run typecheck` 通过；`node --test --test-reporter=spec scripts/face-link-target.test.mjs` 78项通过，新增精确EXIF值/冲突别名/0/小数/缺失/无效与参数预览隔离的行为用例。`python .tmp-ns-mix/check-dt-centering.py` 在完整组件/模拟IPC、深浅主题×DPR1/1.5×三种窗口宽度/最窄图体/分隔条拖动共20布局中，表格中心误差0px，轴高与176px表高误差≤1px，括号终点与绿色区域边界误差≤0.1px；标注无重叠或裁切。另验证图片值切换、缺失/无效/零与参数500→250预览/Escape，Dark Y保持图片68，无pageerror。截图及结果位于忽略目录 `.tmp-ns-mix/ns-dt-centered-*` / `dt-centering-results.json`。未本地编译Rust/Tauri、未在Windows原生窗口或用户真实AE.cpp/图片中验收；未提交/推送。

### 2026-12-03：NS Probability/DT摘要统一与Y Metering曲线适配

**亮点**：`ChartMapMode.tsx` 的Probability摘要复用NorT/BT样式，右侧显示 `NS Prob: 图片EXIF值 -> 当前参数计算值` 和居中问号。新增 `NsProbabilityFormulaDetails.tsx`，复用 `FormulaHelpPopover` 及导出的 `probabilityTrace`，以短公式、EXIF/参数/差值表和BV插值/CDF插值/合成三步表说明结果，编辑预览与重解析沿用原链路。DT摘要左侧改为图片EXIF、右侧为参数，两边共用字体、字重和语义色。`NsDtLowBndChart` 按实际宽度及左侧三表总高生成绘图区，四段比例Bezier保证连接点切线一致；DT分割面板改为内容自适应高度，底部百分比完整放在外框内。新增文案补齐五语言，维护契约同步到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：原Probability把两条曲线的记录值/计算值挤在常显栏，难以识别最终概率的两种来源；DT原摘要先参数后图片且文字样式不同。计量图原650×208固定坐标再缩放，轴高度随宽度变化，曲线后半段使用固定偏移拼接，连接不平滑。验证夹具曾强制260px面板高，导致新图底部标注被裁，不能用这样的截图判断产品完整显示；移除强制高度，产品同时覆盖分割组件默认100%高度为auto，按内容自然撑开。此图缺少真实像素分布，平滑调整只作用于示意图。

**闭坑**：Probability左值只读 `AE_TAG_NS_PROB`，右值用完整精度的 `BV Prob × CDF Prob / 1024`，显示舍入不回写计算；缺失不能借另一来源填补。DT两侧必须分别读图片与当前参数，不能把用户举例中的28写死或截断参数。问号仅点击/键盘打开且内容按需挂载。观察器只观察本图和表格栈，零尺寸忽略、测量值变化才setState、卸载disconnect；使用 `useId` 隔离SVG渐变，不新增IPC或缓存。图宽变化只重排坐标，轴高保持表格实测值；容器必须留出轴高以外的箭头、比例文字和边框空间。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 184项全部通过，新增两项行为用例验证Probability的EXIF123→参数192.0及编辑后96.0、三步代入、DT图片160/280与参数16/28隔离和字体一致，扩展五语言键检查。`python .tmp-ns-mix/check-prob-dt.py` 使用完整组件与模拟IPC，在深浅主题×DPR1/1.5×780/1080/1450三宽度共12布局中验证轴高与表格176px总高误差≤1px、所有SVG文字和图体未裁切、曲线横向单调与连接处C1连续；另验证真实分隔条拖动、折叠后观察器减少一个且展开恢复、概率预览/撤销/Enter提交重解析、EXIF隔离、五语言帮助及Enter/Escape/关闭交互，无pageerror。深浅截图和结果保存在忽略目录 `.tmp-ns-mix/ns-dt-smooth-*`、`ns-prob-help-*`、`prob-dt-results.json`。未本地编译Rust/Tauri，未在Windows原生窗口或用户真实AE.cpp/图片中验收，未提交/推送。

### 2026-12-03：NS问号按钮对齐与公式帮助表格化

**亮点**：`ChartMapMode.tsx` 将THD对照值的inline-flex从baseline改为center，问号按钮与文字共享同一水平中心线。`NsAreaFormulaDetails.tsx` 改用Face Normal Target相同的简短公式、细横线、常规正文表头与加粗结果样式：上方列FlatTHD/归一化概率及混合式，中部对照EXIF/参数结果/差值，下方NorT三步或BT五步“步骤/数值代入/最终值”表。原完整推导与源码路径移入默认折叠details，保留上轮需求且减少首次阅读量。新增精简表头和展开入口同步五语言，原计算器/插值/来源不变。

**痛点**：旧readout按文本baseline对齐Fluent问号按钮，按钮自身高度与字体行高不同，使图标中心偏移；旧详情初次打开即显示4/6组长推导，路径、变量展开和重复代入导致需要滚动才能看到最终结果。改为短加权式与表格先展示结论/中间结果，完整差值推导按需展开；概率为0或区间外时明确采用端点。简表展示没有记录在EXIF的中间量时用“-”，避免借参数值填满图片行。

**闭坑**：简表数值保留一位小数、概率显示百分比，代入最多六位小数，完整计算仍使用原未舍入值；参数与EXIF差值方向不能反转，接近零的一位小数结果不显示负零。BT先平坦后天空两个阶段顺序保留；插值负增量用减号简化表达式。details默认关闭，问号浮层仍仅点击/键盘打开，每卡独立；locale切换、表格换行、编辑后结果和原长推导均需检查。图标对齐只调整NS数值组，未改变Face的共用浮层逻辑，不新增观察器/状态存储。

**验证**：Node22下 `npm run typecheck` 与 `npm run sync:test`（182项）通过，更新已有Area行为检查两张摘要表、3/5步代入、EXIF无中间量和完整推导默认折叠，五语言完整键检查补齐新增文案。`python .tmp-ns-mix/check-compact-help.py` 使用完整组件，在两主题/DPR1与1.5中测量两卡问号与各摘要文字中心差≤1px（1320/960/600三宽度），检查点击后短公式/两表且1320×1000下不需初始滚动、完整推导可再展开、改表后摘要更新为2023.2；五语言×760/420两宽度无浮层越界/缺键，支持Enter/Escape/关闭且无hover触发，无pageerror。截图与结果在忽略目录 `.tmp-ns-mix/ns-compact-help-*` / `ns-compact-header-*` / `compact-help-results.json`。本轮未本地编译Rust/Tauri、未在原生窗口或用户真实参数文件验收；未提交/推送。

### 2026-12-03：NS 两张 Area 公式改为问号打开分步推导

**亮点**：`ChartMapMode.tsx` 的两张Area第二栏默认仅保留BV/NS_EVD及EXIF→计算THD，原长混合公式移入对照值右侧问号。`FormulaHeader.tsx` 从Face现有实现提取 `FormulaHelpPopover` 供两侧复用，保留点击/键盘/关闭/固定定位/窗口边界与内部滚动，推导内容只在打开时挂载。新增同目录 `NsAreaFormulaDetails.tsx`，按NorT四组、BT六组展示BV表插值、概率曲线与归一化、混合中间值/减量及最终EXIF差值；公式、节点差值、输入比例、乘积和实际代入逐步呈现。新说明key同步五语言，功能文档说明当前默认隐藏行为。

**痛点**：旧公式从插值完成后的THD直接进入混合，缺少表格节点/差值/比例过程，且长期占据卡片高度。只补混合表达式仍不能解释2031.5/679.0的由来，必须展示表内插值与两种概率的独立输入；区间外要说明采用端点，不能伪造区间外线性外推。抽取Fluent Popover时其children类型要求固定的Trigger/Surface结构，条件移除整个Surface出现类型错误，改为Surface保持结构、只按open挂载内容，类型检查通过。

**闭坑**：详情是展示层，最终值直接消费原未舍入计算，trace只负责解释并通过与原插值函数对比测试约束；详情最多六位小数不回灌计算。BT天空阶段必须使用平坦混合中间值，最终对照差值为参数减EXIF，不能把表格插值差值与EXIF差值混用。问号不绑定hover，每卡独立默认关闭，正文只在打开时挂载；源码编辑后重新打开必须读取当前参数。共用浮层改动需同时检查Face旧对照表、详情展开和关闭；不新建全局store、定时器或观察器。

**验证**：Node22下 `npm run typecheck` 和 `npm run sync:test`（182项）通过。新增trace与实际插值对比（内部/边界/单点/反向/重复/无效）、共享浮层默认关闭/无hover/内容按需挂载/关闭、五语言完整键测试，更新Area公式回归检查NorT4/BT6组及87.5→81.875两阶段精度。`python .tmp-ns-mix/check-help.py` 使用完整组件在深浅主题验证默认隐藏、悬停不打开、点击/Enter/Escape/关闭/点外部，截图输入−3517下BV差值1000、THD差值32、比例0.483、NorT2031.456及最终EXIF差0.456，BT727.728经天空概率416.5632/1024得679.02265。提交表格改动后详情更新为2023.184；五语言×760/420两宽度浮层无越界/缺键，原Face FormulaHeader对照表与完整推导展开回归通过，无pageerror。截图/结果在忽略目录 `.tmp-ns-mix/ns-*-calculation-help-*` / `formula-help-results.json`。未本地编译Rust/Tauri、未在原生窗口或用户真实文件中验收；未提交/推送。

### 2026-12-03：NS参数表统一编辑、概率图移除重复表格

**亮点**：`ChartMapMode.tsx` 新增 `NsProbabilityTableValueCell`，让NorT平坦概率表与BT天空概率表复用 `EditableNumberTableCell` 的输入预览、Enter/失焦提交、Escape撤销及右键先提交后定位源码。两表通过原 `previewCell/updateCell` 写入同一份参数快照，联动曲线、概率与Target；天空表标题改为 `NS SKY BV Prob`。两张Area的 `NsProbabilityCurveChart` 设置 `showEditor=false`，移除右上角重复表且不再计算其避让区域，独立BV/CDF Probability表保留。Skysup取消title提示，支持单标量原文编辑和保存；扩展共用输入的校验/inputMode选项，默认数字输入行为不变。功能契约同步到 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：此前新增的两组概率表及`.42`为只读，右键仅定位旧值，与用户要求的左侧直接调参不符。布尔/宏无法通过纯数字校验；直接替换整行又可能破坏逗号/注释或相邻字段，所以 `.42` 用 `locateNsSkySuppressionToken/replaceNsSkySuppressionValue` 定位原token并维护byte列，拒绝分隔符、表达式和换行。数字与布尔互转可能改变同一行numeric token次序，`nsNumericSourceFields` 仅在`.42`为数字时将其纳入投影、替换和跳转序列。共用effect的旧测试夹具缺少新增setter，已同步夹具后重跑通过。

**闭坑**：新增数字输入使用原field.value而不是格式化结果，避免舍入后覆盖参数；缺字段不可编辑、不可假跳转。平坦概率预览必须同时影响NorT/BT，天空概率编辑消费独立`.43/.45/.44/.46`；共享输入Escape后跳过该次blur提交。Skysup保存前须提交聚焦内容、原文变化须进入dirty标记，修改后右键使用当前token列；重解析更新来源，关闭/切源清理预览。静态标题/说明不是可编辑参数；本轮不改变既有Skysup与混合算法关系。不新增IPC、观察器或缓存，原文定位复用既有最多3份源码行缓存。

**验证**：Node22下 `npm run typecheck` 与 `npm run sync:test`（179项）全部通过；更新已有概率表测试以验证四字段预览/提交/跳转路由，新增原文替换保留中文注释/CRLF、布尔/宏/字符串与非法输入拒绝、dirty/save与邻接数字定位、原文Escape不提交等行为检查。`python .tmp-ns-mix/check-editable-ns.py` 在深浅主题的完整组件中逐项验证两卡共22个数值输入的聚焦预览/撤销/提交/重解析/右键；平坦概率512预览时NorT最终THD1672.767545、BT692.5884059521485，与Target对照一致，撤销恢复；天空概率预览改变对应曲线路径。另测Skysup false/true/MFALSE/0/MTRUE编辑、无title、非法分隔符拒绝、右键当前路径与列、聚焦点击Save先提交并清除修改标记。确认两图卡内input为0、三种宽度无表格横向溢出、无pageerror，结果及截图在忽略目录 `.tmp-ns-mix/editable-results.json` / `ns-editable-*`。未本地编译Rust/Tauri、未修改用户真实AE.cpp或在原生安装包验收，未提交/推送。

### 2026-12-02：NorT新增平坦概率表、EVD分隔线与NS参数右键定位

**亮点**：`ChartMapMode.tsx` 为Darkest输入外框补右边线，EVD说明按用户要求改为 `1000 base,300=30%)`；新增 `NsFlatProbabilityTable`，在EVD右侧展示Interval、NS_EVD_L/H与当前平坦曲线四个参数。复用 `editableSource.flatProb` 的 `.34/.36/.35/.37`，不复制数据状态。`nsParameterSourceContextMenu` 补齐Skysup、Sky Bv Tbl和平坦概率表的右键跳转，沿用原参数映射/源码选择回调；原可编辑NS表格、图内参数及DT继续使用已有字段跳转。

**痛点**：EVD值外框原来只有下边线，300/50同一行没有分隔；只读新增单元格原来只显示值，缺少contextmenu。数字定位按token/value查找，宏MTRUE/字符串不在数字token列表中，需要传解析器byte列；数字只读显示值还可能与十六进制或完整精度源码不同，选择时必须保留原field.value。三组表格沿用原左右各半面板时，窄列会把Interval/Brightest等表头压断，因此NorT参数侧默认65%、最小60%，内部表头允许换行并保留12px数据/说明字号。

**闭坑**：新增平坦表读取图中实际参数，上限可能是2700，不能写死示例表的3000；x0/x1对应34/36，y0/y1对应35/37。所有有路径的新增只读数值要有右键处理器，缺字段/无效行号/无回调时禁用；原始字符串不放进数字编辑字段序列，跳转使用其独立元数据。保持输入原有提交/撤销行为、静态备注与参数来源区分；EVD备注是用户指定固定例子，保留其末尾右括号。布局验证除总宽外还要检查实际文字及拖到最小参数宽度后的说明边界。

**验证**：Node22下 `npm run typecheck` 与 `npm run sync:test`（177项）通过；新增2项行为测试覆盖两张只读曲线表的四字段右键、概率0、缺字段禁用、同一行重复值ordinal、十六进制源码token保留和宏byte列。`python .tmp-ns-mix/check-ns-param-sources.py` 使用完整组件，两主题/DPR1与1.5/四种宽度共16布局验证三组并列、EVD竖线/备注、平坦表与图内曲线预览/撤销/提交重解析同步；每页逐项实际右键42个参数单元格（包括Probability、NorT、BT、DT及新增只读格）核对paths/行号，另检查原始文本列元数据及最小宽度拖动，无pageerror。截图/结果在忽略目录 `.tmp-ns-mix/ns-nort-flat-prob-*` / `ns-param-source-results.json`。未本地编译Rust/Tauri，未在用户原生安装包内验收实际源码选区或修改用户真实AE.cpp，未提交/推送。

### 2026-12-02：BT 空白区补入 NS Sky Bv Tbl 参数表

**亮点**：`ChartMapMode.tsx` 将BT右侧下半空白区替换为 `NS Sky Bv Tbl` 标题和 `NsSkyBvTable` 2×3网格，行顺序为bv/x0/x1与prob/y0/y1。直接读取 `editableSource.skyProb`，复用图内已有 `.43/.45/.44/.46` 数据和编辑预览，不新增加载、状态、缓存或观察器。新表使用只读输入便于选择复制，0和缺失值分别显示0与“-”；原图内编辑入口保留。

**痛点**：原右半列按两列空格划分，不能直接填六个值，否则会破坏行列或挤动上方Skysup区域。新增三列网格仅跨父表第4–5行，使用26px/最小24px的两行，对齐左侧Pcnt%与说明行；数值读取计算中的curve字段而非旧field.value，使图内尚未提交的预览也能即时显示。

**闭坑**：bv行对应x0/x1（`.43/.45`），prob行对应y0/y1（`.44/.46`），不能按路径升序填格或写死截图数字。新表从既有曲线派生，不能维护第二份可失配状态；复制表的只读输入使用独立可访问名称，不冒充图内原字段编辑器。保留上方`.42`原始文本和左侧两表、备注样式。

**验证**：Node22下 `npm run typecheck` 与 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`（68项）通过。`python .tmp-ns-mix/check-sky-bv-table.py` 使用完整组件，两主题、DPR1/1.5、四种宽度共16场景验证2行3列及对齐/无溢出；图内真实编辑四字段为−5000/−2500/1024/0后，新表正确显示截图数值，另测0概率聚焦预览/Escape、逐项Enter/后台重解析和原右键paths，无pageerror。截图与结果位于忽略目录 `.tmp-ns-mix/ns-bt-sky-bv-table-*` / `sky-bv-table-results.json`。未新增布局镜像单元测试、未本地编译Rust/Tauri、未在用户真实参数文件或原生安装包中验收，未提交/推送。

### 2026-12-02：EVD 说明行与 BT 说明行统一字号

**亮点**：`ChartMapMode.tsx` 将 `nsNorTEvdDefineNoteStyle` 的文字统一为12px、600字重及 `colorNeutralForeground1`；`nsBtMeteringNoteStyle` 继承该基础样式，删除重复的三项字体覆盖。EVD的 `Pcnt%: 120 = 12%, (1000 base)` 与BT说明使用同一字体入口，仅各自保留间距规则。

**痛点**：上一轮只覆盖BT子样式，EVD基样式仍为10px/500，形成同页说明字号不一致。本轮修改共用基础样式，并检查EVD较长文案在其固定行高与最小列宽下的实际文字边界。

**闭坑**：说明字体以后从共用基础样式调整，不再单独覆盖BT字体导致偏差；保留原说明文字、参数路径、输入行为和行高。共用样式也用于右侧空白格，但没有文本，不改变其内容或交互。

**验证**：Node22下 `npm run typecheck` 通过。`python .tmp-ns-mix/check-evd-note.py` 使用完整组件，深浅两主题、DPR1/1.5与960/1080/1280/1500四种宽度共16组检查字体均为12px/600、颜色与BT说明一致，实际文本Range完整位于单元格内，无pageerror；截图/结果在忽略目录 `.tmp-ns-mix/ns-evd-note-readable-*` / `evd-note-results.json`。本轮纯样式修改不新增测试或重复计算回归；未本地编译Rust/Tauri，未在原生窗口验收，未提交/推送。

### 2026-12-02：NS BT 新增 Skysup 原始文本显示并放大说明行

**亮点**：`ChartMapMode.tsx` 将BT左下说明行由10px改为12px/600字重，使用主题前景1提高对比度；右上空白格填入 `NS Skysup en` 标题、`ns_skysup_en` 标签及 `.42` 原始值。`loadNsBTSource` 复用 `loadFieldEntriesAtPath` 加载并严格匹配 `[0][3][1].42`，通过 `skySuppressionField` 保留原始 `FieldEntry.value`；只读输入保留完整文本、可复制且title可查看长值。标题源码跳转范围包含该路径，剩余空格维持原行线对齐。

**痛点**：现有 `firstNumericFieldEntry` 会丢弃MTRUE/MFALSE或字符串，不能用于用户要求的原始文本显示。数字草稿编辑依赖同一行numeric token次序，直接把非数字字段加入 `source.fields` 可能改变邻接字段定位，因此将该展示字段与数字编辑序列分离；原parser结果到达后更新值。底部说明之前继承EVD备注的10px字体，需仅覆盖BT说明样式，避免影响其他备注。

**闭坑**：`.42`与天空曲线的`.43`至`.46`不可混用，缺失标量不能拿子路径或相邻值补齐；保留0、十六进制、宏、布尔及引号原文，不做Number转换。新增值是只读展示，本轮不将其接入概率混合算法或新增通用字符串编辑器。新内容不再放在整列aria-hidden容器中，仅剩余空格隐藏；说明保持固定20示例，原Pcnt%真实值不变。截图/宽度检查同时确认字体确为12px和行列对齐。

**验证**：新增2项Node行为测试覆盖实际加载和JSX显示0/1/MTRUE/MFALSE/0x01/带引号字符串、缺失/子路径拒绝、只读、parser刷新更新与原数字字段序列隔离。Node22下 `npm run typecheck`、`npm run sync:test`（175项）通过。`python .tmp-ns-mix/check-skysup.py` 在完整组件深浅主题及960/1080/1280/1500四种宽度验证MTRUE原文、`.42`只读输入、标题/标签/值对齐、说明12px/600且无溢出；原Pcnt%205提交/重解析及Escape恢复通过，无pageerror。截图与结果在忽略目录 `.tmp-ns-mix/ns-bt-skysup-*` / `skysup-results.json`。未本地编译Rust/Tauri，未读取/修改用户真实AE.cpp、未在原生安装包验收，未提交/推送。

### 2026-12-02：修正 NS EVD Darkest/Brightest 的参数路径

**亮点**：`ChartMapMode.tsx` 将 `NS_NORT_EVD_DARKEST_PATH` 改为 `[0][3][1].33`，`NS_NORT_EVD_BRIGHTEST_PATH` 改为 `[0][3][1].32`，补充NorT卡片来源回退路径。加载器持有正确标量字段后，原 `NsNorTEvdDefineTable`、预览投影、保存标记和源码跳转自动沿同一个 `FieldEntry` 修正；不新增IPC、持久化结构或计算公式。保留本轮之前图表与BT表格布局修改。

**痛点**：实际可见的Darkest/Brightest下方输入使用 `nsEvdIntervalFields`，原来分别绑定 `.5/.6`；另有 `.23` 的旧定义数据但并未传给这两个可见输入，仅改该旧数据也不能修复用户看到的单元格。相同120数值不足以识别左右映射，因此新增120/360不对称fixture验证。新增缺失字段测试初次按“-”断言失败，实际数字输入缺失时使用空字符串且只读，已按现有显示契约修正测试。

**闭坑**：Darkest对应较大序号33、Brightest对应32，不能按路径排序重排列；两列分别编辑不得改写另一列或 `.23`。缺失时保持空白/只读，不借用旧路径或另一列。数据源修正必须同时覆盖实际组件传参、右键paths、草稿token替换与保存标记，不能只替换屏幕文本。图片NS_EVD继续来自原EXIF输入，不用编辑百分比伪造图片亮度分布。

**验证**：Node22下 `npm run typecheck` 通过，`npm run sync:test` 173项全部通过；新增2项行为测试覆盖真实加载、组件左右单元格120/360、右键路径、180/480分别提交与投影、保存后修改标记清除、parser快照不变及两种缺失路径只读。`python .tmp-ns-mix/check-evd-paths.py` 在深浅主题的完整组件中验证 `.33/.32` 输入与左右位置、无旧 `.5/.6` 输入、实际右键回传paths、分别提交/后台重解析和Escape恢复，无pageerror；截图/结果在忽略目录 `.tmp-ns-mix/`。未本地编译Rust/Tauri，未对用户真实AE.cpp或原生安装包验收；未提交/推送。

### 2026-12-02：NS BT 测光百分比表移到 Flat THD 下方

**亮点**：`ChartMapMode.tsx` 的BT参数左列改为纵向排列，复用原 `NsNorTParamTable` 显示Flat THD与BrightTone Y Metering%，底部新增用户指定的 `1000base,20=highest 2%` 说明行；右列按相同行高提供空白标题/数据/说明单元格，不新增输入或数据来源。新增样式继续使用现有主题变量，保留前面概率图布局修改。

**痛点**：原 `nsBtParamStackStyle` 使用 `display: contents`，两个子表直接落入父网格左右列，不能只调换组件顺序实现上下堆叠。改为左侧真实flex列，并给右侧空白网格匹配26px数据行和24px说明行；避免保留旧右侧表造成重复输入。

**闭坑**：固定示例20代表千分基数中的最高2%，不能把实际Pcnt%参数改成20或动态替换用户指定说明。`.26` / `.27`原字段、编辑预览/提交/撤销及源码跳转继续复用；空白格aria-hidden且不含可聚焦输入。说明样式需在被复用的样式常量声明后初始化，避免模块初始化的时序错误。

**验证**：Node22下 `npm run typecheck` 通过；`python .tmp-ns-mix/check-bt-table.py` 在深浅两主题、960/1280/1500三种宽度检查Flat/Metering上下相接、同宽对齐、说明位于下方、右侧为空且无输入、无横向溢出，实际Pcnt%输入205提交/后台重解析和300预览/Escape恢复205均通过，无pageerror。新截图 `ns-bt-metering-stacked-light.png` / `dark.png` 位于忽略目录 `.tmp-ns-mix/`。未新增布局镜像测试、未重复运行计算测试；未本地编译Rust/Tauri，未在用户原生窗口/真实AE.cpp验收，未提交/推送。

### 2026-12-02：恢复 NS 概率图充分占用卡片高度的纵轴

**亮点**：`ChartMapMode.tsx` 将两张概率图参数表从单独占行改为右上角浮放，viewport使用标题下方完整高度，恢复220px最小图体高度并缩小纵轴顶部留白；保留按实际宽高绘图及移除重复名称的行为。`compactOverlay` 限制参数表宽度，概率标注重新启用参数表碰撞检查，按实际166px宽度和窄容器收缩值避让；候选位置仍碰撞时下移到参数表下方。没有增加观察器或后台任务，现有尺寸比较与卸载清理继续复用。

**痛点**：上一版只验证无溢出与文字不重复，未约束纵轴占图体的比例；参数表占用约50px，加上最小高度170px和上下边距，BT纵轴缩到约50–60px，用户截图显示曲线扁平。该方案不符合用户要求的近似原430×200视觉高度，本轮明确替代上一节的参数表文档流布局。仅拉高SVG或继续缩放不能同时恢复纵轴与文字可读性，需要释放被参数表消耗的纵向空间。

**闭坑**：图表纵轴必须从卡片标题附近延伸至底部刻度区，不再为右上参数表预留整行。最小图体220px，尺寸变化不能因图体固有比例反向改变viewport；参数表/概率标注保持避让，编辑、跳转、混合计算和EXIF来源不变。截图验收除边界外还要测量纵轴高度并检查非零概率曲线；24组布局中实测纵轴线高度均超过图体70%。上一节“参数表与SVG不重叠”是旧方案验证，不再作为当前布局断言。

**验证**：Node22执行 `npm run typecheck` 与 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`（64项）通过。更新 `python .tmp-ns-mix/check-layout.py` 在两主题、DPR1/1.5及六种宽高共24组中检查纵轴高度/图体≥70%、SVG实际尺寸、浮动表位置及文字边界；另覆盖原截图NS_EVD6299/BV−4063、远端/满概率、输入提交、源码跳转、观察器三轮释放/恢复，无pageerror。`check-drag.py` 两主题真实分割条拖动、`check.py` 混合/预览/撤销/重解析回归通过。新截图 `ns-prob-tall-axis-current-*` 保存在忽略目录 `.tmp-ns-mix/`；此前 `ns-prob-responsive-*` 属于被替代布局。未本地编译Rust/Tauri，未在用户原生安装包/真实参数文件中重新验收；未提交/推送。

### 2026-12-02：NS 平坦与天空概率图去除重复名称并适配容器

**亮点**：`ChartMapMode.tsx` 的 `NsProbabilityCurveChart` 增加 `showTitle` / `fitContainer`，由 NorT/BT Area 显式启用，不再在SVG内重复卡片名称。参数表通过 `NsProbabilityCurveValueGrid.inFlow` 独立占用右上方空间，曲线viewport使用剩余宽高；移除这两图的620px最大宽度和固定viewBox缩放，按实际像素更新坐标、保留可读字号，减少左侧及横轴数据范围留白。当前值标注约束到viewport，相邻端点刻度过近时错行。原BV/CDF图默认布局继续保留，混合公式和数据来源不变。

**痛点**：原SVG内部标题重复外部卡片名称，固定430×200坐标系、56px左边距和共享minHeight/maxWidth导致删除文字仍保留大块空白；绝对定位的实际参数表宽166px，而原碰撞计算只按108px判断，不能继续依赖此假定实现自适应。改为参数表与绘图区上下分配空间，避免曲线和标注被表格覆盖；SVG绝对填充被观察viewport，使viewBox更新不反向改变容器固有尺寸。

**闭坑**：`ResizeObserver`只观察当前viewport、跳过零尺寸、比较宽高后再setState，折叠卸载必须disconnect，恢复后重新测量；不能对全部图表取消标题或设置preserveAspectRatio=none拉伸文字。截图圈出的是重复名称，坐标轴线/横轴名称/端点/概率值仍保留。参数输入的aria-label、字段编辑/源码跳转、EXIF/参数混合入口保持原契约。布局最小高度保留可读刻度空间，不以裁切文本模拟适配。

**验证**：Node22下 `npm run typecheck` 及 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`（64项）通过。`python .tmp-ns-mix/check-layout.py` 使用实际组件，在深浅主题、DPR1/1.5、宽200/280/360/460/620/960与高220/262/320/360/480的六种组合共24场景验证SVG与viewport宽高一致、无重复名称、参数表与SVG不重叠、全部文字在视口内；另测中间/高概率/远端当前值、输入提交与源码跳转，以及三轮卸载/重建后的观察器归零/恢复。`check-drag.py` 在完整ChartMapMode两主题中真实拖动两张Area分割条，SVG随实际宽度变化；`check.py` 原两阶段混合/共享预览/撤销/提交重解析回归通过，无pageerror。实际组件截图与结果保存在忽略目录 `.tmp-ns-mix/`。未本地编译Rust/Tauri、未在原生安装包或用户真实参数文件验收；未提交/推送。

### 2026-12-02：NS NorT/BT 显示图片THD对照并补齐BT两阶段混合

**亮点**：`ChartMapMode.tsx` 的 Night Scene 两条THD箭头左值分别精确读取 `AE_TAG_NS_NORMAL_FINAL_THD` / `AE_TAG_NS_BT_FINAL_THD`，右值统一使用参数混合结果。NorT/BT Area 标题后第二栏直接展示符号公式、实际代入值和一位小数结果；BT显式展示平坦混合中间值 `NS_BrightTone_THD'` 和随后天空混合。`calculateNsAreaComputation` 为 Area、Target、Normal参数及目录应用共用入口。新增 `previewNsNorTSourceFromDraft` 复用现有字段投影，使共享BV/FlatTHD/平坦概率的聚焦预览和提交草稿同步影响两张卡片，移除只回传最终数字的独立NS预览状态；图片EXIF与原parser快照保持不变。

**痛点**：原箭头左值为表格插值THD，无法与图片最终THD比较；原BT将天空概率放在 `flatProb` 中且仅混合一次，遗漏了EVD驱动的平坦概率阶段。平坦概率为零时两种算法一致，单用原截图验算会漏掉问题。共享字段原来只在正在编辑的子卡片内预览，新增BT依赖平坦概率后必须投影到两份来源，否则上方结果与另一Area会不一致。浏览器验证脚本初次使用参数路径查找概率输入超时，实际aria-label包含 `bv.y1.` 前缀，修正定位后通过，未改产品标签绕过测试。

**闭坑**：NorT与BT的Pflat均使用图片NS_EVD，BT的Psky使用图片BV，原值除1024且中间结果不舍入；BT第二步必须消费第一次混合值。BT的 `flatProb` / `skyProb` 各有真实曲线字段，天空编辑/跳转/保存不能落到平坦参数。箭头左值缺失时显示 `-`，不能借别名或计算值填补。聚焦预览只改变数值、保留已提交字段文本供Escape，提交后才更新字段文本；原文件身份变化不复用旧预览。复用现有主题变量和换行样式，不新增IPC、缓存、后台任务或依赖。

**验证**：新增6项Node行为测试，覆盖真实加载路径、EVD/BV独立输入、两阶段非整数精度、0/1024/缺失/无效曲线、共享预览与提交/撤销、精确EXIF关键字与冲突别名、Area第二栏实际JSX及目录Normal_new的818.75/806.25结果，扩展保存测试覆盖天空曲线四个字段。Node22下 `npm run typecheck` 通过，`npm run sync:test` 171项全部通过。`python .tmp-ns-mix/check.py` 使用最新完整组件和模拟IPC，在深浅主题通过 `2092 → 2092.1` / `726 → 725.9` 对照、共享FlatTHD预览与Escape、非零平坦概率联动、Enter提交/后台重解析、天空概率独立预览/撤销、折叠后公式保留及1450/720/420宽度公式无溢出，无浏览器pageerror；结果及截图位于忽略目录 `.tmp-ns-mix/`。未本地编译Rust/Tauri，未使用用户真实AE.cpp/图片或验收Windows原生窗口，未提交/推送。

### 2026-12-02：NS DT 参数预览贯通 Night Scene / Normal / 列表计算

**亮点**：`ChartMapMode.tsx` 新增 `calculateNsTargetTerm`，统一 Night Scene Target、Normal 参数值及 `loadFaceLinkTargetCalculator` 的 NS 分支计算；DT 使用参数 `[0][3][1].30` 同时作为乘数 THD 和限幅下界、`.31` 为上界，CWV/Y 继续来自图片。`NsDtAreaCard.onBoundsChange` 传递聚焦预览，父级按来源快照引用隔离；`previewNsDtSourceFromDraft` 复用现有 hsDraftProjection，不修改原字段坐标、不新增全局缓存或 IPC。DT 主结果、THD、范围和最大分支随输入即时重算，参数下游 Normal_new/BackTar_new/FLinkTar_new 共享修复；EXIF 原值不变。功能契约补入 `docs/features/FACE_TABLE_HEATMAP.md`。

**痛点**：旧 DT 输入只更新子卡片，父级没有接收回调，上方 DT 的 raw 始终读取 EXIF 旧 THD；即使提交后范围已由参数重载，乘数仍旧，因此大于上界的结果继续被夹到280，看起来没有变化。另两处复制的 Normal/目录计算也用旧图片 THD，只修视觉组件会使应用结果不一致。真实浏览器复测还发现共享数值输入 Escape 后立即 blur 使用旧闭包提交16，撤销变成提交；增加 discardOnBlurRef 避免这次提交。

**闭坑**：计算链为 `CWV × parameterTHD / recordedY` 再夹到参数范围，不能把 EXIF target 或旧 THD 替代编辑结果，不能显示舍入后回填计算。Y非正/缺失、THD/Limit缺失须返回不可用；零 THD 有效，反向范围保留原归一化。NS 总值取三个分支最大值，DT从280变101.6时若BT349.9仍最大，总值不变属于正确行为。保留每卡一格预览/过期解析隔离；DarkY百分比缺少原始分布时不猜测新Y。公用Escape修复需验证后续普通失焦仍正常提交。

**验证**：新增6项 Node 行为测试，覆盖截图432×16/68=101.6470588…、限幅/缺失/零/反向/Y、草稿投影、实际DT组件回调与旧解析快照、Night Scene JSX 的THD/结果与BT Max、目录Normal_new/EXIF隔离及共享Escape+blur。专项6项通过；Node22下 `npm run typecheck` 和 `npm run sync:test`（165项）全部通过，`git diff --check` 及功能文档本地链接检查通过。`python .tmp-ns-dt/check.py` 使用最新完整 ChartMapMode、Fluent 深浅主题、真实输入与模拟IPC/后台重解析，验证未提交即280→101.6、Escape恢复、Enter提交和重解析保留、Limit=80/撤销、THD=0/撤销、图片THD160不变，无pageerror；截图和结果位于忽略目录 `.tmp-ns-dt/`。未本地编译Rust/Tauri，未修改用户AE.cpp/图片或在Windows安装包验收，未提交/推送/发布。

### 2026-12-02：插件 #34 全部生命周期验收通过并发布 0.1.9

**亮点**：用户恢复 gh 登录后，先将创建/关闭保护提交为 `a6de824`，再基于 #33 实际窗口/进程证据将探针修复提交为 `b012d19`。推送触发 [插件构建 #34](https://github.com/diamond-cz/luxe-tauri/actions/runs/46786045241)，build-plugin 与 publish-plugin 均 success；发布 [luxe-image-sync-v0.1.9](https://github.com/diamond-cz/luxe-tauri/releases/tag/luxe-image-sync-v0.1.9)，包含 9,728,466 字节 `.hvp`、SHA-256 文件和安装文档，稳定插件目录更新步骤通过。现有按需 WebView 与 Rust 常驻桥接契约未削弱。

**痛点**：此前两次失败被错误的 Win32 窗口归属和 UDF 精确匹配掩盖；仅添加 Runtime 检查没有修复本因。认证修复后仍需沙箱外执行 gh 才能读取系统 keyring。本次最终证据纠正前面的 Runtime 猜测及不完整的初始化竞态解释：Tao Thread Event Target 不能接收产品关窗操作，进程检查必须使用自动追加的 EBWebView。

**闭坑**：每轮同时验证开窗后存在该 profile 的 WebView2、关闭后归零，以及后台仍能收发选图/ACK。只匹配 Tauri Window 类，诊断保留辅助窗信息，不通过 count>=1 或放宽回收要求绕过失败。发布成功是原生产物自动化和包校验结果，不等同于用户机器 HiViewer 从包安装、真实工作区或长期内存验证；未在本轮覆盖用户正在运行的程序。

**验证**：Node 22 本地 `npm run plugin:test` 9 项通过，PowerShell 语法与 `git diff --check` 通过；下载 #33 CI EXE 的本地隔离 20 轮窗/子进程释放及带窗 EOF 已通过。#34 日志确认 Rust 26 测试通过、Runtime 131.0.2903.86 检测通过，最终输出 `Native plugin lifecycle passed: headless Named Pipe selection/ACK, 20 UI cycles, EOF with an open UI, explicit headless shutdown`；每轮包括重复 open、WebView ready、实际进程检测、窗口销毁/进程组退出及后台继续选图。插件打包/checksums 验证与发布 job 通过，Release API 确认非草稿 0.1.9 包已上传，digest 为 `sha256:6a2622dc54fac1edc8ff4420cd1f4edc4a08c774037a79e3ab3652448c8bb23e`。未本地编译 Rust/Tauri，未从 .hvp 安装到用户 HiViewer 或做新截图/长时压力测试。最终文档记录单独提交，不重复触发插件构建。

### 2026-12-02：确认 Tao 辅助窗被误关及 WebView profile 漏检

**亮点**：下载 #33 产物并枚举窗口类型，确认可见窗包含真正的 `Tauri Window` 和内部 `Tao Thread Event Target`，两者同属插件进程。`plugin-lifecycle-helpers.ps1` 将 Win32 探针集中并按 PID/可见性/精确窗口类筛选用户窗，诊断保留全部窗口的类/标题/句柄。`plugin-lifecycle.test.ps1` 仅向状态窗投递 WM_CLOSE，profile 改为实际 `$testRoot/EBWebView`，每轮先确认开窗时检测到 WebView2 再检查关闭后为零。helper 行为测试覆盖辅助窗、隐藏/其他进程窗及 profile 自动追加目录。

**痛点**：#33 原生构建已完成并发出 ready，但脚本等待恰好一个可见窗失败；snapshot 实际有两个 HWND。#32 可见计数刚好为一的瞬间选到 Tao 消息辅助窗并发送 WM_CLOSE，会破坏其事件投递而导致后续 `failed to send message to the webview`。前节仅依据时间先将其描述为异步创建/关闭竞态，证据不完整；本节补正为测试目标识别错误是可复现的直接原因，保留创建中关闭保护作为防御。Runtime 实际使用 `WEBVIEW2_USER_DATA_FOLDER/EBWebView`，旧精确匹配父目录令快照错误显示零进程，不能算回收证据。

**闭坑**：不能把任意同 PID 且 WS_VISIBLE 的 HWND 当产品窗口，必须排除 Tao 线程消息窗；不能通过放宽窗口数量断言继续随机关闭某个 HWND。内存/进程零断言须有正向检测保证，profile 匹配仍使用精确规范路径而非任意字符串前缀。保持完整 20 轮和所有进程类别的退出要求，不忽略 crashpad；ready 必须表示实际构建完成而不是原生句柄出现。

**验证**：使用下载的 #33 原生 EXE，在独立 profile/空图片快照运行 `.tmp-process-audit/inspect_ci33.py`，实际读取 Tauri Window 与 Tao Thread Event Target，以及 Runtime 的 EBWebView 命令行。`python .tmp-process-audit/verify_ci33_windows.py` 精确选择状态窗、等待 ready 并检查属于该插件的 WebView2 子进程，20 轮开关/释放及带窗 EOF 退出通过，耗时 19.219 秒；该轮未测本机真实用户工作区或替代 CI 的管道选图/ACK。无本地 Rust/Tauri 编译。helper 测试、插件 Node 测试及后续完整 CI 结果以本轮追加记录为准；未将旧零进程快照或前节初步竞态解释作为最终结论。

### 2026-12-01：定位插件第二次开窗失败与创建/关闭竞态

**亮点**：用户恢复 gh 登录后，沙箱外成功下载 #32 失败产物和日志，定位 `cycle-1-open` 的 `failed to send message to the webview`；原生进程存活、可见窗口和 WebView2 数量均为零。使用同一 CI EXE、隔离 profile/空快照本地复现：首次 HWND 出现后立即 WM_CLOSE，第二次开窗报同样错误。`status_window.rs` 新增 opening/closing/close_requested 状态，创建时显式 focused(false)/visible(false)，仅在 build 完成后显示聚焦，创建中关闭延后至构建任务释放；关闭中不重用旧窗口。CI 使用仅诊断环境启用的 ready 信号等待 WebView 构建完成后执行正常关窗，保留 20 轮和进程回收断言。

**痛点**：原脚本以 EnumWindows 的可见 HWND 判断整个 WebView 已就绪，#32 第一轮约 14ms 内就发送 WM_CLOSE；可见的原生窗口和异步 WebView controller 初始化不是同一完成点。原逻辑只有单一 OPENING 门闩，缺少关闭状态和初始化关闭协调。延迟两秒的对照仍遇到首次构建尚未完成，不能用任意 sleep 当就绪条件。Runtime 缺失的先前猜测已被现场证据替代；实际 Runtime 检查已通过。

**闭坑**：Windows 上 focused(false) 同时影响原生窗和 WebView，visible(false) 本身只控制原生窗，不能假定配置隐藏就不会出现早期 HWND。建窗仍在单个受限 blocking 任务，不能迁入同步事件回调。用户关闭继续销毁而非隐藏，Rust 后台和 EOF/shutdown 保持；并发 opening、deferred close、closing/reopen 新增 Rust 行为测试交给 CI。固定等待时长、放松零残留或忽略原生 stderr 都不能修复竞态。

**验证**：读取 GitHub #32 原日志、protocol.jsonl、snapshot.json 和 stderr；`python .tmp-process-audit/reproduce_ci32.py` 使用 CI 二进制，在独立 profile 重现相同失败并正常 EOF 退出，无本地 Rust/Tauri 编译。新增 Rust 文件 rustfmt 检查与脚本检查结果以本轮最终记录为准；修复后的原生产物循环验收需新 CI 构建，未将旧 EXE 的复现写成修复已通过。下载的 EXE、profile 与复现输出均在忽略目录，不提交用户状态或二进制。

### 2026-12-01：提交 CI 诊断修复并执行插件构建 #32

**亮点**：按用户授权将前节八个文件提交为 `b465114`（修复插件CI运行环境检查与生命周期失败诊断），推送至 origin/main，自动触发 [插件构建 #32](https://github.com/diamond-cz/luxe-tauri/actions/runs/46648754484)。CI 中同步/插件测试、Rust 原生测试、release 构建及新增 WebView2 Runtime 检查均通过。生命周期验证失败后，新增失败保存步骤生成 `luxe-image-sync-lifecycle-diagnostics`，产物列表确认存在，后续可获取所测 EXE 与失败快照。

**痛点**：生命周期验证仍失败，因此 Runtime 检查没有解决此次运行中的实际问题，不能将前节的候选原因写成已确认根因。跟踪过程中 GitHub run 查询返回匿名 API 限流；`gh auth status` 进一步确认当前 diamond-cz 凭据无效，直接下载已知诊断产物返回 HTTP 401 Requires authentication。Git push 使用独立凭据并已成功，不能以 push 成功推断 gh 的 Actions 下载权限正常。

**闭坑**：不重复触发同一提交的构建，不跳过失败验收或发布未经验证的 0.1.9；本次仍未进入正式打包发布。诊断产物保留 7 天，需恢复有效的 GitHub CLI/Actions 读取凭据后继续分析具体失败断言；不得用新的身份或代理绕过限流/认证。本条仅记录已发生结果，未读取的诊断内容不作推断。

**验证**：提交前 `git diff --cached --check` 通过，远端 fetch 后 HEAD 与 origin/main 无分歧；commit/push 成功，run #32 的 headSha 为 `b46511435834e2e8188c075fe48fd1475c105996`。`gh run watch` 观察上述通过步骤及生命周期失败，artifact API 返回存在的诊断产物；诊断下载 HTTP 401，未取得文件、未运行该 CI EXE，也未声称构建/发布整体通过。用户任务的提交、推送与触发构建已执行，原生命周期问题仍待诊断。

### 2026-12-01：插件 CI 生命周期失败的 Runtime 前置检查与实时诊断

**亮点**：`.github/workflows/plugin.yml` 在原生 UI 验证前执行 `scripts/ensure-webview2.ps1`，按微软注册表契约检测 Runtime，缺失时仅在 GitHub runner 下载经 Microsoft Authenticode 验证的官方 bootstrapper。新增 `plugin-lifecycle-helpers.ps1`，以 C# 异步读取器持续保留最多 64 KiB stderr，无需等待子进程 EOF；等待条件同时检查原生异常。`plugin-lifecycle.test.ps1` 增加阶段、协议记录、进程/窗口快照和清理错误隔离，失败时上传诊断及所测 EXE，继续保留全部 20 轮和零残留断言。

**痛点**：GitHub #31 的协议测试和构建均通过，运行验证约 35 秒后失败；API 日志下载返回 403，注解只有 exit code 1，不能仅凭截图断言具体失败点。原脚本 ReadToEndAsync 仅在进程退出后才能取结果，异步建窗失败的 stderr 无法及时暴露；原工作流也没有检查 WebView2 Runtime。缺少 Runtime 是候选原因，尚未证明是 #31 的实际异常；Edge 浏览器预装不等于 Runtime 可用。

**闭坑**：保持生命周期失败阻断打包发布，不能通过 continue-on-error、跳过 UI 验证或放宽零残留要求获得绿色构建。实时日志使用 .NET reader 避免 PowerShell 回调跨线程的 runspace 问题，缓冲有上限，profile 按完整 --user-data-dir 匹配。失败前捕获快照，finally 内清理错误不能替换首个异常；失败产物只包含隔离测试数据和 CI 二进制。Runtime 安装只对 GitHub runner 授权，不修改开发机运行环境。

**验证**：读取 #31 的步骤/注解及空产物列表，日志 403 仍未解除；Windows PowerShell 执行 helper 行为测试，覆盖活跃子进程 stderr、64 KiB 上限、实际 Assert-PluginHealthy 的即时失败、等待超时、精确 profile 和有效/无效 Runtime 版本。Node 22.23.5 下 `npm run plugin:test` 9 项通过；PowerShell 语法与工作流 YAML、Runtime 检查/验证/失败上传顺序和原生命周期断言保留检查通过，`git diff --check` 通过。未本地编译 Rust/Tauri、未安装 Runtime、未执行新 CI 产物 UI 验证或声明 #31 根因已最终确认；未提交、推送或发布。

### 2026-12-01：修正共享退出模块使用未启用的 Tauri 窗口 API

**亮点**：`src-tauri/src/webview_lifecycle.rs` 将 `app.windows()` 改为稳定的 `app.webview_windows()`，枚举项目实际使用的 WebviewWindow 并保留原销毁/分阶段退出逻辑；主程序及插件通过共享模块同时修正，无须启用额外 feature 或改动依赖版本。

**痛点**：上一轮实现误用 Tauri 2.12.4 中受 `#[cfg(feature = "unstable")]` 约束的 `Manager::windows()`，主程序与插件的 Cargo features 都未启用 unstable，用户本地编译因此报 E0599。Manager 导入未使用警告是方法不可用的伴随现象；rustfmt 只能检查语法与格式，不能验证方法是否存在，先前静态检查未覆盖此类类型错误。

**闭坑**：查阅 Rust API 时须同时核对锁定版本、定义前的 cfg 条件与调用端启用的 features。两个项目当前只创建 WebviewWindow，使用稳定枚举 API 即可；保留 `use tauri::Manager`，它为 webview_windows 提供 trait 方法。不得通过抑制警告或盲目启用 unstable 掩盖 API 误用；Rust 编译与现有生命周期测试仍须在 CI 执行。

**验证**：`rustfmt --check --edition 2021 src-tauri/src/webview_lifecycle.rs` 通过；读取两个 Cargo.lock/Cargo.toml，确认 Tauri 均为 2.12.4 且未启用 unstable，读取本机锁定版本源码确认 webview_windows、WebviewWindow::destroy 和 label 可用；检索两个项目确认无剩余 `app.windows()` 调用，窗口创建入口均使用 WebviewWindow。Context7 官方文档交叉核对与 `git diff --check` 通过。未本地运行 cargo build/check/test 或 tauri:dev，未将格式检查表述为 Rust 编译/桌面退出验收通过；前一轮其他未提交改动完整保留。

### 2026-12-01：清理历史孤立 Crashpad、分阶段退出和插件按需 WebView

**亮点**：新增 `scripts/recover-webview-processes.ps1`，默认审查，按当前用户 SID、三个精确 profile、Crashpad 类型、存活时间和父进程创建身份筛选；Apply 使用固定进程句柄重新校验后终止/等待，不按名称全机清理。用户授权后实际清理 LUXE 8 个、HiViewer 1,370 个，共 1,378 个历史进程，全部返回 retired，复查候选为 0。新增 `src-tauri/src/webview_lifecycle.rs` 供主程序和插件复用，显式退出先销毁窗口，保留退出码，托盘重启等待窗口释放后才请求真正 restart。插件源码升至 0.1.9，`create:false` 配合 `status_window.rs` 仅在 view/open 建窗、关闭销毁，Rust 桥接/快照/更新独立常驻，复用 get_bridge_state 恢复界面。

**痛点**：Tauri 2.12.4 的 `prevent_exit` 对真正的 RESTART_EXIT_CODE 无效，仅在退出回调里请求销毁仍可能直接重启，必须在此前通过普通退出意图分阶段处理。Windows WebView2 不宜在同步事件回调中 build，建窗改用一个原子门闩限制的 blocking 任务；宿主在建窗中途断开时需等待该任务释放迟到窗口并重发退出。插件旧代码直接 std::process::exit，跳过正常窗口释放；旧窗口关闭也只是 hide，所以纯后台仍有完整 WebView 成本。历史残留的全部根因尚未证实，尤其 HiViewer 产品属于其他仓库。

**闭坑**：清理未知用户/父进程/创建时间的条目必须跳过；终止用同一句柄防 PID 复用，已出现清理后 PID 被其他进程重用，不能只按 PID 判断失败。不要把 Apply 放进应用启动流程或关闭活跃 browser/renderer。最后状态窗口关闭只防止应用退出，不阻止窗口本身销毁；显式宿主退出必须终止后台。原子门闩在所有建窗返回路径释放，退出中拒绝/回收迟到窗口。真正 restart 只在窗口已销毁后触发，TOML flush 与多开保持原契约。插件 manifest/Cargo/lock/Tauri 版本同步，不覆盖已发布 0.1.8 包。

**验证**：先只读生成 1,378 候选清单，再执行 Apply，每项均确认进程句柄已退出；再次只读扫描候选 0，按创建时间复查原进程身份全部消失。Node 22.23.5 执行 plugin-package/image-sync 两脚本共 26 项通过，其中实际 PowerShell 筛选测试覆盖失效/存活/复用/未知父进程、其他用户/profile、近期条目及非 Crashpad；`npm run sync:test` 159 项通过。新增 Rust 文件与插件 main 的 rustfmt --check 通过，主程序既有 lib/tray 保持局部改动并用 rustfmt --emit stdout/skip_children 无写入解析；三份 PowerShell 语法、四处插件版本、文档链接和 git diff --check 通过。插件 CI 已接入真实产物的无 UI Named Pipe 选图/ACK、20 轮双次打开/关闭/继续后台同步、带窗口 EOF 与纯后台 shutdown/子进程退出测试；新增共享 Rust 状态机测试也交给 CI。未本地编译 Rust/Tauri，未运行新产物桌面循环、未安装 0.1.9 或声称已减少固定内存量；当前旧实例保持原运行版本，未提交、推送或发布。

### 2026-12-01：LUXE、联动插件与 WebView2 进程/线程只读检查

**亮点**：通过 CIM 的父 PID、创建时间和 WebView2 profile 区分 LUXE、插件与 HiViewer；用 `GetThreadDescription` 核对两个 LUXE 与插件各有 20 个 Tokio worker，结合锁定的 Tauri 2.12.4 默认 runtime 实现解释线程来源。新增 `docs/performance/PROCESS_MEMORY_THREAD_AUDIT.md` 并更新索引，记录截图复算、现场约 12 秒采样、按需创建插件 UI 和并发预算的验收条件；一次性脚本和采样仅保留在忽略目录 `.tmp-process-audit/`。

**痛点**：截图的同名 WebView2 来自两组不同职责进程，后台联动插件本身也是 Tauri，隐藏窗口仍有完整浏览器成本。现场还同时运行安装版和调试版 LUXE；HiViewer profile 有 1,370 个父进程失效的 Crashpad 条目，合计工作集约 1,466 MiB，LUXE profile 另有 8 个。两类各抽样最早/最晚条目，共 12 个，Windows API 返回 STILL_ACTIVE；具体残留根因尚未定位，不能归因于本次前端改动或直接等同业务泄漏。首次枚举输出过多，后续改为本地保存明细、仅输出分组汇总。

**闭坑**：工作集含共享页、私有提交量含非驻留内存，不能相加或把线程栈预留算作实际 RSS。异步任务不等于 OS 线程，限制 Tokio worker 不会减少 Chromium 自管线程；主程序 ACK 仍依赖 JavaScript，不能直接暂停主 WebView。历史残留需按 profile 与进程身份定位，不能全机杀 WebView2；按需插件窗口需保留 Rust 桥接/更新/关闭契约，属于后续实现。多实例是已支持行为，不能无条件启用单实例。

**验证**：执行只读 `.tmp-process-audit/measure.ps1`，3 次采样首末间隔 11.953 秒；执行 `python .\\.tmp-process-audit\\details.py` 查询线程名及 12 个残留进程退出码。原生宿主在此区间 CPU 和内存基本不变；不能外推为长时间无泄漏。读取产品代码、锁文件、本地 Tauri runtime 源码，并经 Context7 核对 Microsoft WebView2/Tokio 文档；`git diff --check` 通过。未修改运行状态或产品代码，未本地编译、主动负载压测、退出循环验收、实现优化、提交或发布；本轮文档变更不重复执行前端/Rust 测试。

### 2026-12-01：LCE 公式栏折叠状态在应用重启后恢复

**亮点**：`src/stores/isp6sVisualStore.ts` 将 Curve、Target Weight、Target 的折叠选择统一放入 `visual.tone_lce_formula_collapsed`；三个组件直接读取同一持久化字段。同步更新 `src/types/ipc.ts`、Rust `state_schema.rs` 的字段与默认值，旧 TOML 缺字段时全部展开。`useShellBootstrap.ts` 在恢复 visual 后订阅变化，立即经已有 `saveStateSection` 串行队列提交，后端保留 200ms 合并写盘；移除 `Isp6sAeVisual.tsx` 的页面保存定时器，复用退出时 `flushStateNow` 的等待链路。功能说明更新于 `docs/features/TONE_LCE_TARGET.md`。

**痛点**：原 `toneLceFormulaExpanded` 是独立于 visual 的会话内存，按钮变化不会进入 TOML，重启固定初始化为展开。只把字段加入前端仍会被 Rust 反序列化丢弃；此外，原页面 200ms 定时器在切页时被清理，立即关闭时也可能尚未提交，退出 flush 无法等待未进入队列的状态。

**闭坑**：重启需恢复的 UI 选择必须同时进入 Zustand visual、双端契约和 TOML，不能维护第二份会话副本。保存订阅必须在 hydrate 后、导航前安装，避免把默认值写回历史配置；只对 visual 引用变化提交，瞬时 selectionSyncEnabled 不保存，shell 卸载须解除订阅。折叠状态与图表分割比例独立，切换各卡片不修改此前排队快照；同组 Target 继续只折叠公式栏。新增 JSON/TOML 测试覆盖全部八种组合、旧配置默认值和无关布局字段保留。

**验证**：先添加回归测试，在旧实现上确认四个针对性测试失败；修复后 Node `22.23.5` 执行 `node --test --test-reporter=spec scripts/tone-lce-target.test.mjs scripts/workspace-persistence.test.mjs`，32 项通过。新增启动/关闭测试执行实际 shell hook、store、IPC 串行队列及退出封装，只模拟 Tauri 边界；阻塞首个保存请求后验证快速连续操作的最后状态先写入、再 flush、最后退出，并用新 store 恢复与检查卸载解绑。Node22 执行 `sync:test` 对应七个脚本全部通过；Node22 下 `npm run typecheck`、`rustfmt --check --edition 2021 src-tauri/src/config/tone_lce_layout_tests.rs`、schema 的 `rustfmt --emit stdout --edition 2021 --config skip_children=true` 无写入语法解析及 `git diff --check` 通过。未运行 Rust/Tauri 本地编译，新增 Rust TOML 往返测试待 CI 执行；未修改用户真实 state.toml、未验收 Windows 安装包的关闭/重启、未生成桌面截图，未提交、推送或发布。

### 2026-11-23：启动校验历史导入文件并隐藏不存在的路径

**亮点**：新增 `src/services/restoreMtkFiles.ts`，通过已有 `isFile` IPC去重并行检查 `mtk.cpp_paths` 全部工作区、独立CA-LTM、旧版AE `cpp_path` 与DP路径。`useShellBootstrap.ts` 在hydrate/导航/显示之前等待检查，确认缺失或空白项从恢复状态剔除，参数卡片及其tooltip/复制入口自然显示为未导入，不先闪现无效路径。结果改变时复用 `saveStateSection("mtk", ...)` 队列保存，全部有效则复用原对象且不额外保存。

**痛点**：旧流程先hydrate原始历史路径，进入MTK后才检查；之前只抑制切页重复提示，失效的CA-LTM仍保留在卡片和tooltip里。只清理cpp_paths还会被旧 `cpp_path` 回退再次恢复，DP又有独立路径字段，因此要在共同启动入口覆盖全部文件来源。文件检查异常与确认不存在必须区分，不能因IPC失败清空历史配置。

**闭坑**：验证函数不修改原始快照，仅剔除确认不存在/空白文件；文件存在但解析失败仍保留以便重试，IPC异常记录日志并保留记录。相同路径在多个标签或旧字段中出现只检查一次；图片目录/选图和布局保持原数据。启动effect在校验后再次检查disposed，取消后不hydrate、不写设置、不导航。此改动不删除用户文件、不改Rust契约；先前已授权的排序优化保持完整。

**验证**：`npm run typecheck`通过；Node `22.23.5`执行 `node --test scripts/workspace-persistence.test.mjs`，12项通过。新增3项执行生产校验函数、Zustand hydrate和实际 `useShellBootstrap`，覆盖CA-LTM/DP/旧AE缺失、空白、去重、有效项保留、输入不可变、IPC异常保留、校验期间imports为空避免闪现、清理设置只提交一次及启动取消后的结果隔离。随后合并运行sync:test对应7脚本，157项全部通过，`git diff --check`通过。未操作本机真实state.toml或删除文件；未本地编译Rust/Tauri、未在原生窗口重新启动验收，未提交或发布新版本。

### 2026-11-23：图片列表排序内存检查与有界读取优化

**亮点**：新增 `src/views/mtk/isp6s/TablePane/imageTableSort.ts`，将字符串解析移到当前列加载阶段，使用8N字节Float64Array保存标量；`TablePane.tsx`升/降序复用该列，不反复IPC，直接排序新建局部行数组。顺序读取最多1024行分块，同表一个活动分块/一个最新待处理列，切列、取消和卸载停止后续批次；snapshot按entries/revision/key隔离，不增加全局完成结果缓存。新增正式排序行为测试并加入package.json的sync:test；详细报告在 `docs/performance/IMAGE_TABLE_SORT_AUDIT.md`，同步索引与内存维护说明。

**痛点**：旧effect依赖整个sortState，反向排序也全目录读取；比较器重复正则/Number解析，10万行每次约304万次解析；requestId仅忽略迟到结果，旧全目录读取仍继续。隔离组件1万行100次反向排序读取100万行，快速切列24次读取12万行。首轮Locator操作还造成脱离DOM被测试工具保留，直接DOM操作复测后计数恢复稳定，不能将测试工具引用误认作产品泄漏。试验256行分块令5万行首排约1243ms，调整1024行后约356ms；仍慢于旧单次全量约261ms，如实保留首次大目录等待的取舍。

**闭坑**：检查范围内未发现持续排序泄漏，不等于证明所有进程/运行时长都无泄漏。保留缺失值末尾、相同值原索引排序、复合数值与自定义列原语义；筛选后按原索引取标量。取消不能终止已开始的Tauri invoke，只能停止其后批次；不能把调度优化写成原生命令已取消。真实Tauri宿主/browser/renderer/GPU需同目录同构建分别采样，本轮未重启操作用户现有实例，未本地编译Rust。不要为测试强制频繁trimMemory掩盖保留对象。

**验证**：`npm run typecheck`通过；Node `22.23.5`合并运行sync:test对应7脚本154项全部通过，其中新4项覆盖排序语义、分块、100次最新列覆盖、活动并发上限、取消和失败恢复。`python .tmp-sort-audit/check.py`使用实际ImageTab/Fluent/虚拟列表及原共享请求代码，底层IPC模拟数据；1万行100次正逆序中位98.50→20.18ms，排序请求100→0；快速切列读取120,000→17,168行。两实现排序时DOM1267/监听器223固定，5轮卸载后DOM23/监听器160固定；新版80KB排序数组在卸载后释放。未观察到明显对象累计，少量JIT/框架预热不作泄漏定论。

Node `--expose-gc .tmp-sort-audit/benchmark.mjs`串行12轮算法基准：1万行53.13→4.19ms、5万行355.44→25.04ms、10万行810.49→53.97ms，包含新列一次数值解析，不是原生磁盘耗时。`python .tmp-sort-audit/correctness.py`验证实际正逆序前十行、元数据代次刷新与读取中卸载仅完成当前1024行。首排单次结果、完整GC数据及边界见报告；JSON/堆快照/夹具在忽略目录 `.tmp-sort-audit/`，不提交生成产物。`git diff --check`通过。本次未验收Windows真实目录排序/工作集、未提交或发布新版本。

### 2026-11-20：NS 编辑重建修复及 Probability/NorT/BT 保存按钮

**亮点**：`ChartMapMode.tsx` 将NS纳入原文件/标签逻辑身份，临时草稿解析期间保留Probability、NorT、BT、DT数据与输入控件，避免loading占位导致的布局跳动。Probability/NorT/BT标题通过 `sourceSavedText`、`onSaveSourceDraft` 接入共享 `FaceTableSaveButton`，`nsTableHasUnsavedChanges` 覆盖当前聚焦预览和草稿/保存快照。各NS输入卡片增加单格预览ref，后台快照到达时保留未提交输入，清除/提交或source失效时释放。NorT加载器保留完整numericNsEnFields，使第二个EVD百分比字段可定位并保存。

**痛点**：旧NS将临时路径/版本变化视作新来源。浏览器复现Probability/NorT/BT在提交后输入DOM重建，DT虽保留DOM也会短暂清空或变为只读。验证连续保存时另发现前一次后台解析覆盖下一次尚未提交的预览，导致保存按钮失效；仅稳定身份不足，需在新快照上叠加当前预览。NorT原字段列表只放nsEn首字段，第二个百分比的同一行token无法匹配。

**闭坑**：切换原参数文件必须清除旧状态，加载effect继续隔离过期结果；未提交预览只限当前一格，不写新缓存或后台任务。保存标记按真实字段判定，NorT/BT共享BV与flat_thd会同时受影响，NorT专属THD不能误亮BT。聚焦时保存先blur提交，再调用原整份AE.cpp草稿保存入口，保存失败不清标记，不新增DT保存按钮。保留之前未提交的HS身份/保存修复。

**验证**：`npm run typecheck`通过；Node `22.23.5`运行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`，52项通过。新增NS数据夹具调用真实加载/预览/源码替换/修改判定函数，覆盖所有曲线字段、阈值轴/值、区间/百分比、平坦参数、保存/回退/缺失快照、NorT/BT共享与独占字段；第二百分比同一行修改保持首值不变。来源身份覆盖NS临时路径与版本稳定/不同原文件隔离；另执行实际source同步effect验证后台快照保留预览和source失效清理。

Edge headless夹具使用实际完整ChartMapMode/主题/Dnd，仅模拟IPC和临时稿写入时序。读取HEAD旧实现，在深浅主题复现前三卡片DOM替换及DT输入中断；修复后 `python .tmp-ns-edit/check.py` 两主题共66次可编辑输入检查通过，逐帧验证无断连、无临时只读/数值清空、焦点及最终值保持。`python .tmp-ns-edit/check-save.py` 验证三卡片聚焦直接保存最新草稿、成功后禁用、失败保留并重试通过，无pageerror；截图在忽略目录 `.tmp-ns-edit/`。`git diff --check`通过。文件写入为隔离模拟，未本地编译Rust/Tauri或验收原生窗口真实文件保存，未提交/发布新版本。

### 2026-11-20：HS Weight 标题栏保存按钮

**亮点**：`ChartMapMode.tsx` 给 `HsWeightCard` 传入已有 `sourceSavedText`、`onSaveSourceDraft`，在标题动作区复用 `FaceTableSaveButton`。`hsWeightHasUnsavedChanges` 检查BV/B2D/Mid轴和四通道权重，兼顾聚焦中的实时预览与已提交草稿；无修改时禁用，修改显示星号，成功保存后恢复禁用，失败保留错误和重试能力。文件写入继续由原 `useSourceDraft.onSave` 处理，不新增IPC或更改编码流程。

**痛点**：原Weight卡片只有源码跳转/折叠按钮，缺少保存回调和已保存快照。只比较草稿字符串会让仍聚焦的有效输入不能启用保存，必须先Enter/失焦；因此使用预览数值一并判定修改，按钮点击前的blur通过原单元格提交链路把最新值写入草稿。

**闭坑**：保存标记只检查Weight相关字段，其他Area单独修改不能误亮Weight按钮；BV/B2D/Mid与四通道均要覆盖，恢复原值要清除标记。复用回调保存的是当前完整AE.cpp草稿，包括该文件其他已提交修改，不声称只局部写Weight。保存失败不能清除修改或伪造成功；没有保存快照/回调时按钮不可用。保留本轮之前HS控件身份稳定的修复和未提交改动。

**验证**：`npm run typecheck`通过；Node `22.23.5`执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`，50项通过。新增用例覆盖三类轴与四通道预览/提交、缺失源或快照、无关修改、保存后及恢复原值状态。`python .tmp-hs-edit/check-save.py`使用实际完整ChartMapMode与保存按钮，在深浅主题检查未修改禁用、聚焦输入直接保存最新值、矩阵修改、写入失败保留星号并可重试、成功后清除以及Area修改隔离，无pageerror；文件写入回调使用隔离模拟，未覆盖用户文件。截图位于忽略目录 `.tmp-hs-edit/hs-save-{dirty,clean}-{light,dark}.png`。`git diff --check`通过。未本地编译Rust/Tauri、未验收原生窗口中的真实文件保存，未提交或发布新版本。

### 2026-11-20：HS 表格数值编辑触发重建与焦点丢失

**亮点**：`ChartMapMode.tsx` 让HS与现有Face路径一样按原文件和标签建立逻辑来源身份，保留已加载HS Weight与三个Area快照，草稿临时路径/版本变化时继续使用现有不可变数字投影，后台解析完成后更新数据；首次加载与真正换文件仍按现有链路处理。已有Weight快照时取消重载loading占位，避免纵向跳动。Weight的BV分组改用稳定行索引key，布局观察器仅随Mid列数变化重建，无新增缓存或观察器。

**痛点**：原HS来源身份使用临时文件路径和草稿版本。单元格提交更新草稿后身份改变，`currentHsWeightSource/currentHs*AreaSource`短暂变为null，卡片内输入网格被卸载换为loading，重解析完成才重建，导致用户看到整页重绘、焦点丢失。另BV分组key含当前BV值，预览第一个字符就改变整组key，尚未提交也会替换输入。数值变化还使缩放effect因依赖source对象反复测量/订阅。

**闭坑**：React数值更新仍会渲染相关计算结果，必须避免的是编辑控件被无故卸载重建。逻辑身份不得跨不同原文件复用；临时解析结果继续由原effect取消机制隔离。保持既有插值、源码token替换、保存及Normal_new链路，不能通过关闭预览掩盖问题。稳定key不包含BV数值，尺寸变化继续由已有ResizeObserver处理，不宣称已实测CPU/内存降幅。

**验证**：`npm run typecheck`通过；Node `22.23.5`执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`，49项通过。新增用例执行生产来源身份回调与Weight网格，验证临时路径/版本稳定、不同原文件隔离、BV预览前后分组key不变及数值更新不重启观察器；原HS草稿插值、Normal_new和来源测试继续通过。浏览器夹具使用实际完整ChartMapMode、Dnd组件、主题与项目CSS，只模拟IPC字段加载和临时稿写入时序；读取HEAD旧实现，在深浅主题均复现BV首字符替换输入、Area提交重解析后替换输入。修复实现的 `python .tmp-hs-edit/check.py` 在两主题覆盖32次轴/权重/矩阵编辑，验证连续输入、即时插值、Enter提交、异步解析结束后DOM身份及焦点保持，无pageerror；截图在忽略目录 `.tmp-hs-edit/hs-edit-{light,dark}.png`。`git diff --check`通过。未本地编译Rust/Tauri，未在原生应用中验收真实AE.cpp写入/保存，未提交或发布新版本。

### 2026-11-20：MTK 切页重复提示失效参数路径与 Toast 长路径溢出

**亮点**：`MtkView.tsx` 恢复参数路径时复用既有 `imports` 的done/error终态，同路径失败不随路由重挂载重复检查或弹窗；手动选择仍通过 `importCppPath` 重试，路径变化、进程重启及未完成的parsing状态继续恢复。`Toast.tsx` 统一添加任意位置换行、视口宽度约束与border-box，路径完整显示在提示框内；保留原主题与显隐动画。说明更新于 `docs/config/LOCAL_STATE.md`。

**痛点**：只读检查开发状态发现AE.cpp、TONE.cpp均存在，而 `ISP6S|CA-LTM` 保存的旧 `00_para/1023para_SVN/.../CA_LTM.cpp` 不存在，与截图提示路径一致。恢复effect遍历全部工作区路径，原本只跳过done，error路径每次页面重挂载都会因为本地ref重置而重新报错。Toast原maxWidth仅限制边框，未给无空格Windows路径设置断行，导致文字溢出。文件缺失与反复提示为两个独立原因；不能将其误判为当前Tone.cpp解析失败。

**闭坑**：不清空或重写用户历史路径、不自动猜测替代文件；首次真实失败仍提示，后续保留error以供显式重试。终态只在filePath相同时复用，不跳过未完成请求或不同路径。前端会话缓存不写TOML，不能把失败结果持久化到下次启动。Toast保留完整可复制路径，不靠省略号或overflow隐藏掩盖问题。

**验证**：`npm run typecheck`通过；Node `22.23.5`运行 `node --test scripts/workspace-persistence.test.mjs`，9项通过。新增回归执行生产restore/import回调，模拟缺失CA-LTM、三次路由重挂载、同路径手动重选恢复、路径变化、解析失败、文件系统异常及中断parsing重试。`python .tmp-toast-check/check.py`在Edge headless中检查真实Toast，深浅主题×DPR1/1.5×1900/800/420/320/260px共20组合，路径文字Range全部位于边框/视口内、无横向溢出；截图在忽略目录 `.tmp-toast-check/`。本地state仅只读检查，未修改。`git diff --check`通过；未本地Rust/Tauri编译、未在原生应用中手动切页验收，未提交或发布新版本。

### 2026-11-20：整理历史提交并准备 v0.2.19 发布

**亮点**：以已发布 `v0.2.18` 为比较基线，核对到 `5b9cd03` 共14个后续提交，保留已推送历史，用独立版本提交及 `v0.2.19` 标签建立发布边界。`src/data/changelog.json` 新增2026-11-20的0.2.19条目，GitHub Release及应用更新清单继续由同一 `releaseNotesFor` 入口生成。按 `src-tauri/tauri.conf.json` 同步npm/Cargo清单与锁文件，仅更改应用自身版本，依赖版本不变。

| 范围 | 历史提交 | 本版说明 |
| --- | --- | --- |
| LCE双图与折叠记忆 | `3953d16`、`255fe65` | 精简双图公式，保留会话内展开状态 |
| 热力图图片选择 | `8d642ab` | 命中数左键选择全部命中项，右键参数跳转 |
| Target公式、实时预览和折叠 | `9cd1f94`、`d6a1c8c` | EXIF/参数来源对照，LVTarget表格插值，实时预览及独立折叠 |
| LCE详情 | `5b9cd03` | IsFrontLight顺逆光人脸显示及五语言文案 |
| 独立联动插件与交付记录 | `5b3db8c`、`06d06c9`、`6e47751`、`b045767`、`3f6fa56`、`a87f6fa`、`fe9556f` | 插件0.1.6至0.1.8，单独发布与配套宿主要求；不将插件版本混入应用版本 |
| 上版发布记录 | `c28a2a0` | v0.2.18校验记录，不作为本版新增功能 |

**痛点**：本机默认Node为24且PATH无GitHub CLI，本轮测试显式使用已有Node `22.23.5`；远端发布状态通过Git凭据管理器与GitHub API读取，凭据仅在内存中使用、不输出、不写文件。根目录旧发布计划已不存在，以实际工作流、版本脚本和历史发布记录为准。

**闭坑**：发版前远端latest仍为v0.2.18，v0.2.19标签和Release不存在。先验证发布提交的主CI再推送tag，Rust/Tauri安装包仅由现有Windows Actions构建和签名；保留代理更新端点。构建成功后核对Release状态、五个资产、版本/代理URL/签名一致性及SHA256，未经核实不能记录发布已完成。已公开历史与标签不改写、不强推；插件仍走独立更新目录。

**验证**：`npm run version:sync`、`npm run version:check`、`npm run typecheck`通过。Node `22.23.5`合并运行release:test、sync:test、plugin:test对应10个脚本，174项通过；`git diff --check`通过。GitHub Actions和公开产物验收待推送后追加；未本地编译Rust/Tauri，未安装替换用户桌面应用。

**发布补验**：版本提交 `cf0aefd193f09c93766526e834cf725b3ecb754d` 已推送origin/main，主CI [44677662602](https://github.com/diamond-cz/luxe-tauri/actions/runs/44677662602)全部成功后创建annotated tag `v0.2.19`。远端tag解引用与该提交一致。正式发布工作流 [44678266325](https://github.com/diamond-cz/luxe-tauri/actions/runs/44678266325)全部成功，包含更新签名探测、前端及Rust编译、Rust测试、NSIS/MSI打包、资产验证和发布。Release于 `2026-11-20T05:14:52Z` 公开，非draft、非prerelease，GitHub latest与实际gh-proxy更新清单均为0.2.19。

| 公开资产 | 字节数 | SHA-256 |
| --- | --- | --- |
| `LUXE_0.2.19_x64-setup.exe` | 5,958,167 | `8432c5a26f65901e78068d90091c46e31d473e8a6f7a288bbf2a5e88718d0fef` |
| `LUXE_0.2.19_x64_zh-CN.msi` | 10,788,864 | `cea1ccf7487ba5a968ee7c3c59aa46c39ba32f550dea700aef1134ee5dde579f` |
| `latest.json` | 2,059 | `5406737373f254cb52547bb91d816b2b60615b57a9a70ba9e39914bc1498593c` |
| `LUXE_0.2.19_x64-setup.exe.sig` | 436 | `41e092f5d1828dd9d2140cb7494a6407de7201a5d1f68908bd8758cbcf4e4d01` |
| `SHA256SUMS.txt` | 358 | `ec74a568a7a86b09ea757dbb101b352408faa683cbdf60f7c4f1777bab4d3970` |

`python .tmp-release-v0219/verify.py` 独立下载五项公开资产，逐项核对GitHub大小与digest，四项业务资产与SHA256SUMS全部匹配；NSIS MZ、MSI复合文档头、平台windows-x86_64、清单版本/代理下载URL、notes与Release正文均核对通过。清单signature与公开.sig文本一致；此检查不等同于本地密码学验签，安装验签仍由Tauri updater执行。实际请求配置中的gh-proxy latest端点，其JSON与该tag清单完全一致。初次校验脚本使用Windows默认GBK读取UTF-8清单失败，显式指定UTF-8后重跑通过；未修改产品或公开资产。下载和校验记录位于忽略目录 `.tmp-release-v0219/`，未加入Git。

**独立插件边界**：历史功能提交及版本package.json改动触发了插件工作流 `44677002769`、`44677662745`，两次build-plugin均成功，publish-plugin因重建字节与已公开0.1.8不同，被“Published plugin versions are immutable”规则拒绝；不将其报告为全仓所有工作流成功。本轮不覆盖或重发已公开插件，不擅自增加插件版本，应用0.2.19发布不依赖该发布job且已独立成功。最后以独立文档提交记录实际结果，不移动公开tag。未执行Windows安装/升级或整应用桌面验收。

### 2026-11-20：LCE 详情新增 IsFrontLight 顺逆光人脸信息

**亮点**：在 `src-tauri/resources/Isp6s.toml` 的 `preview_info.items` 首行添加 `IsFrontLight → SW_LCE_IsFrontLight`，位于LV上方；`TablePane.tsx` 的既有详情格式化入口读取当前图片字段，0显示“0, 逆光人脸”，1显示“1, 顺光人脸”。沿用已有关键字大小写/路径查找和表格主题样式，五种翻译资源补齐顺光/逆光文案，无新增IPC或状态。

**痛点**：缺失或空字符串不能直接通过 `Number` 转换判定，否则空文本会被当成0并误标逆光。此处先检查缺失、占位符、空白和非有限值，再识别0/1；不认识的有限数值保留数值而不附加人脸说明。

**闭坑**：行始终显示，缺失时数值为 `-` 且不附顺逆光说明；不得以真值判断跳过合法0，也不得从其他关键字推测光照类别。详情页已通过原 `loadImageToml` 加载完整字段，使用新配置行即可取值；原LV/DR与其余信息格式不变。核对既有 `src-tauri/tests/lce_preview_info.rs` 无固定行数或首行假设，不需要变更Rust代码。

**验证**：`npm run typecheck`通过；Node `22.23.5`运行 `node --test --test-reporter=dot scripts/tone-lce-target.test.mjs`，18项通过。新增用例执行生产详情组件和格式化函数，覆盖配置行在LV前、0/1、小写关键字、缺失/空白/占位符/NaN与其他有限值，并核对五语言文案。Python `tomllib`解析 `Isp6s.toml`确认前两行为IsFrontLight、LV；`git diff --check`通过。未运行Rust/Tauri编译或桌面截图验收。

### 2026-11-20：Target 标题栏公式折叠按钮

**亮点**：`ToneChartMapMode.tsx` 的 Target 标题复用 `ToneLceChartHeader.tsx`，增加右侧 Fluent 上下箭头；共用组件支持可选 `className`，保持 Target 原36px最小标题高度。`isp6sVisualStore.ts` 在既有会话折叠对象中增加独立 `target` 字段，切页重挂载仍保留状态，默认展开。公式栏唯一ID与按钮的 `aria-controls` 对应，使用已有五语言显示/隐藏提示。

**痛点**：公式内的来源对比使用 Portal，若只隐藏父容器而不卸载公式，已经打开的弹层可能继续显示。因此折叠保留带ID的隐藏容器、卸载公式子组件，使弹层与其状态一并释放。

**闭坑**：仅公式与计算摘要受控，下方Ratio/LVTarget/Prob始终挂载；折叠期间仍可编辑参数并在展开后显示最新计算。`target`、`curve`、`targetWeight` 分别切换，`setVisual`不重置会话值，折叠不写TOML。不要复用ID或将整个Target卡片隐藏。

**验证**：`npm run typecheck`通过；Node `22.23.5`执行 `node --test --test-reporter=dot scripts/tone-lce-target.test.mjs scripts/face-link-target.test.mjs`，64项通过，扩展已有用例验证折叠/恢复、重挂载、控件ID、三张参数卡片保留、双图状态独立与持久化对象不变。`python .tmp-lce-formula/check-collapse.py`在Edge headless深浅主题验证点击及Enter/Space切换、1260/560/420px无溢出、整体高度真实缩减、折叠时参数可编辑、恢复显示最新值与来源Portal清理；`python .tmp-lce-formula/check-live.py`原实时输入回归通过，无pageerror。截图位于忽略目录 `.tmp-lce-formula/target-{collapsed,expanded}-{light,dark}.png`。`git diff --check`通过。未本地编译Rust/Tauri，未在完整原生桌面应用中验收页面切换。

### 2026-11-19：LVTarget 数值输入实时预览与最终值联动

**亮点**：`ToneChartMapMode.tsx` 的 `ToneNumberCell` 增加可选 `onPreview`，仅 LVTarget 参数网格接入。`ToneLceTargetCard` 保存当前单元格的有效预览，`ToneLceValueGrid.previewRows` 与参数最终值共用该行和原插值器。输入无需 Enter 即可观察标题插值、摘要、来源详情的变化；输入框继续消费原始行，预览不写 Tone.cpp 草稿、不增加撤销记录或触发保存/解析/IPC。已有 Enter、失焦与右键提交复用原入口。

**痛点**：原输入 `onChange` 只调用局部 `setDraft`，父级插值必须等待 `onCommit` 更新源码，导致看起来不能实时计算。直接每键提交会改变 Escape 语义并反复替换源码；将预览覆盖到输入的 `field.value` 又会使提交逻辑误判“值没变”。因此用独立预览行计算，保留原始输入行用于提交比较与撤销。

**闭坑**：仅有效且有限的数值更新预览；空文本、未完成负号/指数和溢出保留最后有效预览，合法零仍参与插值。Escape 和失焦清除预览；Enter 接失焦只提交一次。源字段身份变化自动隔离旧预览，`ToneNumberCell` 同步重置聚焦中的输入文字，防止随后失焦将旧输入写入新源码。预览状态仅一个单元格，无计时器、观察器或跨页面缓存；不将代码路径改进表述为已测得性能增益。

**验证**：`npm run typecheck` 通过；Node `22.23.5` 执行 `node --test --test-reporter=dot scripts/tone-lce-target.test.mjs scripts/face-link-target.test.mjs`，64 项通过。新增用例直接执行生产输入事件、预览状态、插值和计算器：输入1400时提交次数为0，插值1550、最终值1632，EXIF最终值1988；覆盖不完整/溢出输入、Escape、Enter/blur去重、零、右键及新字段隔离。`python .tmp-lce-formula/check-live.py` 使用实际 Target、表格、单元格与主题组件，在Edge headless深浅两主题实测保持焦点时实时变化、无提前草稿写入/保存、科学计数/十六进制、Escape、Enter、Tab、右键与源码替换后失焦不污染，无pageerror。截图在忽略目录 `.tmp-lce-formula/live-preview-{light,dark}.png`。首次浏览器夹具生成错误来自JS模板转义，改为String.raw后通过，不涉及产品代码。`git diff --check` 通过。未本地编译Rust/Tauri，未在完整原生应用中验收真实文件保存与切页。

### 2026-11-19：Target 复用 Normal Target 公式样式并显式对照 LVTarget 参数插值

**亮点**：`DerivedTargetFormula.tsx` 导出既有通用公式摘要组件，增加可选数值格式化入口；Normal Target 等现有调用保持默认精度，Tone LCE 继续最多两位小数。`ToneChartMapMode.tsx` 的 `ToneLceCalCard` 直接复用三条公式、EXIF/参数两行表格与 `FormulaHeader` 来源弹层，移除额外 Cal 标题和常驻代入块；完整推导保留记录对照。`toneLceTarget.ts` 返回 `parameterLvTarget`，用于参数侧摘要、代入过程和来源说明，避免只展示参数最终值却无法核对输入。

**痛点**：检查发现原调用已将 LVTarget 表格首行插值传入计算器，并非完全没有接入参数值；但常驻公式仅展示 EXIF 代入过程，参数侧只有标题栏单个最终值，相同或接近的结果难以判断来源。此轮以实际调用证据为准，显式展示两侧输入，不额外改变其余原始数据源或混合算法。

**闭坑**：参数侧 LVTarget 必须与下方 LVTarget 卡片共用 `tables.target[0]`、`targetBracket` 和 `interpolateFields`，并消费 `sourceDraftText` 覆盖后的表格；不得取 MaxLceGain、MaxFinalTarget、EXIF 回退值或显示舍入值。LVProb、LumaProb、FlatProb、LumaTarget、FlatTarget 两侧继续使用 EXIF，混合中间结果继续由原计算器重算。问号弹层列出全部六个原始输入，只有 LVTarget 的参数来源为 Tone.cpp 表格插值；缺失参数值和最终值显示 `-`，EXIF 侧继续独立可用。

**验证**：`npm run typecheck` 通过；缓存 Node `22.23.5` 执行 `node --test scripts/tone-lce-target.test.mjs scripts/face-link-target.test.mjs`，63 项全部通过。扩展真实插值调用测试，验证 LV=2.5 对 1000/2000 插值为1250、参数最终值1417；修改草稿行至1400/2400后插值1650、最终值1703，EXIF最终值始终1988；缺失行与无效单元格不回退。浏览器夹具使用实际 `ToneLceCalCard` 函数、通用公式组件、Fluent主题和项目CSS，`python .tmp-lce-formula/check.py` 在深浅主题×1260/900/560/420px共8组合验证无溢出、13px公式及两行数值，通过问号键盘打开、来源/差值、完整推导与关闭检查，无pageerror。截图与测量结果位于忽略目录 `.tmp-lce-formula/`。`git diff --check` 通过。未编译Rust/Tauri，未在原生桌面中验收完整参数文件编辑与页面切换。

### 2026-11-19：LCE 两张图表卡片保留会话折叠状态

**亮点**：`src/stores/isp6sVisualStore.ts` 增加会话内的 `toneLceFormulaExpanded` 与 `toggleToneLceFormula`，`ToneLceCurve.tsx` 和 `ToneLceTargetWeight.tsx` 分别订阅自身布尔值。两张卡片独立记忆公式栏展开状态，切换页面后重新挂载仍读取原状态；该入口可复用于同类页面重挂载场景。

**痛点**：原实现分别使用组件内 `useState(true)`，组件卸载后状态丢失，返回页面必定展开。将状态放到同样会被卸载的父组件仍不能保留，因此复用现有视觉 store。

**闭坑**：会话字段置于 `visual` 持久化对象之外，点击折叠不改变 TOML 配置，不触发其保存链路；`setVisual` 只更新持久化偏好，不能重置折叠状态。两个卡片分别更新，图标、`aria-expanded` 与公式栏 `hidden` 继续共用同一布尔值。当前需求只记忆页面切换，应用重新启动仍默认展开。

**验证**：`npm run typecheck` 与 `node --test scripts/tone-lce-target.test.mjs`（16 项）通过；随后使用缓存的 Node `22.23.5` 执行同一测试与 `node node_modules/typescript/bin/tsc --noEmit`，均通过。扩展现有折叠用例，调用真实 store action 后重新执行组件函数，验证四种展开组合、恢复展开、`setVisual` 不重置及持久化对象不变。`git diff --check` 通过。未运行 Rust/Tauri 编译，未在实际 Tauri 窗口手动验收页面切换或生成桌面截图。

### 2026-11-19：插件0.1.8与配套HiViewer后台联动、卡片内更新

**亮点**：`plugins/luxe-image-sync/native/src/main.rs` 将窗口显示限定为 view/open，updater/open 默认只检查，显式 install 才下载。`plugin_update.rs` 复用已有 plugin/progress 输出有界 JSON 快照。配套 HiViewer 的 native_view 协调会话复用、授权后台恢复与升级后 viewer/start；PluginCardUpdate 负责卡片进度、发现新版按钮、revision 隔离和卸载清理。插件清单除版本外保持 0.1.7 契约，可沿用现有授权自更新。

**痛点**：截图卡片与启用生命周期归 HiViewer 宿主，单改插件无法实现。宿主原生 open 每次结束旧会话，更新交接若恢复 updater/open 会重复触发更新；本轮分别增加复用和后台恢复方法。宿主初始 node_modules 缺失 react-i18next / Vitest，首次构建失败；npm ci 按锁文件恢复后通过，未升级依赖。插件版本与 LUXE 应用版本独立。

**闭坑**：检查不能隐式下载或弹状态窗口；卡片进度必须来自真实字节，安装只信 commit 回执。后台启动须校验安装摘要与全部授权，握手中停用不得提交旧会话。新旧 revision 不共享 UI 状态；已合法但迟到的 viewer 快照不能阻止用户更新动作。首次从旧插件升级可能仍显示旧窗口，完整包安装可直接切换。必须同时交付配套 HiViewer，不能宣称仅 .hvp 已改变旧宿主。

**验证**：LUXE npm run typecheck、plugin:test 7 项与 sync:test 141 项通过（初次运行 Node 24；Node 22 复核结果另行追加）。HiViewer npm ci 后 build、test:i18n 19 项、test:plugins 46 项 Vitest + 9 项 Node 通过。原生新增默认检查/明确安装、进度预算、后台恢复/进程复用、握手中停用测试由 CI 执行。本地不编译 Rust；CI、公开包摘要与 Windows 实际安装结果另行追加，不将待验收写成通过。

**发布及运行补验**：实现提交 `3f6fa56` 已推送；插件工作流 `44447694411` 的 build-plugin 与 publish-plugin 均 success，主 CI `44447694379` success。Node 22.23.5 合并运行 7 个测试脚本，148 项全部通过。Release `luxe-image-sync-v0.1.8` 于 `2026-11-19T03:02:04Z` 发布；公开包 9,628,626 字节，SHA-256 为 `111ce9a7dd759d775cf56aebf1d95ee46717764267258cf6c901ee6ecdc612f1`。实际下载后核对 `.sha256`、ZIP 内 3 个 payload 摘要、EXE MZ、平台、清单版本与包 check 全部通过；GitHub 及 gh-proxy 稳定目录均指向 0.1.8 且摘要一致，应用 latest 仍 v0.2.18。0.1.7 公开包与当前清单除 version 外一致。

使用公开 EXE、独立临时插件数据目录执行 Windows 原生冒烟：plugin/initialize 返回 0.1.8，viewer/start 接受；updater/open + check 实际访问线上目录并返回 latest/0.1.8，期间无可见状态窗口、无安装回调，shutdown 退出码 0。窗口枚举使用 64 位 HWND 正确类型并排除没有可视界面的系统辅助窗口；这只验证插件运行和检查更新，不代表 HiViewer 启用、真实选图与升级交接已桌面验收。实际 PluginCenter / PluginCardUpdate 在 headless Edge 深浅主题中完成检查/单独安装按钮、50% 字节进度、未知 total、安装阶段、错误重试与无横向溢出模拟，无 pageerror，截图和结果位于忽略目录 `.tmp-card-browser/`。

配套 HiViewer 实现提交 `56778761`，合并远端 6 项新提交为 `ef63f397` 后重新通过 build、20 项 i18n、46 项插件 Vitest + 9 项 Node；语言冲突保留完整远端内容再加入 pluginCardUpdate。摘要校验补丁 `83124da6` 将所有新后台会话启动集中到同一验证入口并加入篡改包拒绝测试，已推送并由工作流 `44449504697` 原生验证/打包；上一轮验证因新提交被并发策略取消，不当作失败或通过。本地只运行受影响文件 rustfmt 静态检查；没有本地 Rust/Tauri 编译。

**最终产物交付：0.1.8**：配套 HiViewer 工作流 `44449504697` 最终 success，SDK 2 项与宿主 60 项原生测试通过，cargo check 通过，Release 编译与 NSIS 打包完成。下载 artifact 后核对 GitHub ZIP 摘要 `43a6ed2d47215a039984c0de6cae9c95b01d9d8f0cb3b56b2b20e572d3bf117d`、ZIP CRC 和 Windows PE 结构通过。安装包 `Hiviewer_0.3.68_x64-setup.exe` 为 37,554,144 字节，SHA-256 `7f599cb31dc75c64eba6a15ec1d2ce708e33960fce077e87beb0aff0bbfff818`。插件与配套宿主、各自 .sha256 和安装说明另整理为 `LUXE-HiViewer-plugin-v0.1.8-Windows-x64.zip`，保存在忽略目录 `.tmp-plugin-v018/`，未提交生成产物。配套宿主界面版本仍 0.3.68，构建来源 83124da6；LUXE 主应用仍 0.2.18。未替换用户正在运行的 HiViewer，完整桌面安装、切图及跨版本升级交接仍待用户从产物验收。

### 2026-11-18：插件0.1.7卡片一键更新与真实下载进度

**亮点**

- `native/src/main.rs` 在updater/open返回accepted后调用 `plugin_update::start_from_host`，由原进程启动完整检查/下载/校验/安装，不等待WebView就绪或第二次点击。窗口按钮复用同一任务入口，原子guard拦截重复任务；更新状态保存于BridgeState单条快照并递增sequence，晚注册监听的WebView经get_bridge_state恢复。
- `native/update.ps1` 将实际HTTP字节计数以JSONL帧输出，约150ms限流；`plugin_update.rs` 使用有界16KiB逐帧读取与8KiB stderr收集，继续复用原stdout宿主回调及原会话交接。下载Content-Length已知才显示百分比，未知总大小/校验/准备/安装使用不确定进度；只有commit成功显示已安装。
- `native/ui/bridge.js / index.html` 增加进度条、已下载/总MiB及阶段显示，屏蔽过期快照与重入，保持错误可重试、图片联动和隐藏窗口继续运行。五种语言同步补充状态；manifest/Cargo/Tauri四处升至0.1.7，和公开0.1.6清单逐项比较，除version外完全相同，允许原native.update授权下兼容导入。

**痛点**

- 截图中的卡片由HiViewer PluginCenter绘制，native-view分支只openNative而不挂载PluginRunDialog；卡片无原位进度订阅入口。保持不修改hiviewer_rs的边界时，卡片可一键触发，但进度必须显示于插件自己的窗口，不能声称嵌入原卡片。指南已给出后续宿主事件/状态/卡片渲染接线范围。
- 0.1.6只在前端就绪后检查并等待第二次下载点击，PowerShell使用output()聚合输出直到退出，无法展示流式下载进度。本次将启动归属移至原生后台，前端仅呈现恢复状态；不能保留旧updateRequested恢复后再启动任务，否则会重复更新。
- 将命令改为普通sidecar虽然有宿主progress轮询，但会改变清单契约、普通任务60秒超时与原生视图恢复语义，因此保留现有native-view/updater/open命令，不通过改变handler破坏0.1.6兼容。

**闭坑**

- 下载字节与百分比仅来自实际读取，不能把阶段映射为虚构总进度。JSONL最终result与progress分开，拒绝截断、未知阶段、过大帧和超限字节；进度不能被当成安装回执，下载到100%仍需校验及commit。
- 一键任务不依赖窗口初始化/隐藏；同一进程内重复请求返回现有进度，不排队第二个安装。只读复查native_view::open_inner发现宿主再次点击卡片仍会结束旧会话再创建进程，因此不能承诺跨卡片重复调用保持原任务，需宿主会话复用，当前更新期间查看已打开的进度窗口。complete后宿主可终止旧进程，因此已安装事件和必要回执写入须在通知前完成。0.1.6需用旧检查/下载流程升级后，才具有0.1.7的一键及进度能力。
- 不修改宿主、不新加manifest权限/命令，不重发同版本包覆盖公开资产；当前LUXE应用仍0.2.18。浏览器夹具及截图仅放忽略目录.tmp-plugin-v017，不重新生成docs证据PNG。

**验证**

- Node22合并运行sync:test与plugin:test对应7脚本148项通过；专项25项通过，实际JS覆盖一键download=true、后台快照恢复、50%字节进度、未知total、安装不确定阶段、过期事件与失败重试，PowerShell5.1用实际Console JSONL捕获验证字节计数、null总量和独立校验阶段。
- `npm run typecheck`、3个Rust文件rustfmt检查、`git diff --check`通过；Rust新增流协议用例已写入，未在本地编译执行，等待本轮CI。公开0.1.6包manifest与0.1.7仅version不同。
- `python .tmp-plugin-v017/check_ui.py` 在headless Edge中执行实际HTML/bridge和模拟Tauri，深浅两主题验证已知/未知大小、阶段/错误/重试、恢复不重发任务及无横向溢出，无浏览器异常；临时截图已查看。该验证不是Windows宿主卡片操作或真实安装交接验收。
- 实现以 `6e47751` 提交推送，主CI `44251449362` 与插件工作流 `44251444754` 均success；原生测试（含新增进度流解析边界）、release编译、包检查/打包及publish-plugin全部成功。Release `luxe-image-sync-v0.1.7` 于 `2026-11-18T06:35:06Z` 公开，包含.hvp、.sha256及两份说明。
- 独立下载公开 `luxe-image-sync-0.1.7-windows-x86_64.hvp`（9,619,410字节），SHA256为 `8da6ca4091f1ed29b6629f7b8ae1990fd0ad57f0ea8d19574723727913aafb94`，与.sha256及稳定目录一致。ZIP4文件、EXE MZ头、manifest平台/权限/版本及3个payload摘要全部通过；对实际解压产物运行 `node scripts/plugin-package.mjs check .tmp-plugin-v017/published/package` 通过。
- GitHub原地址与gh-proxy稳定目录一致并已指向0.1.7，应用latest仍v0.2.18；公开0.1.6及0.1.7两份包的manifest除version外完全相同，兼容现有授权自更新。未实际执行HiViewer跨版本更新/窗口交接；未改宿主、未本地Cargo编译，最后以纯文档提交记录验证结果，不重建或覆盖公开同版包。

### 2026-11-18：发布可安装联动插件0.1.6并校验线上目录

**亮点**

- 自更新实现以中文提交 `5b3db8c` 推送origin/main，复用现有 `.github/workflows/plugin.yml`，Windows原生测试、release编译、check/pack与发布均成功；工作流 `44242484940` 的build-plugin和publish-plugin均为success，主CI `44242484926` 也为success。未另推插件tag触发重复构建，保留工作流生成的版本Release与稳定目录发布方式。
- Release `luxe-image-sync-v0.1.6` 于 `2026-11-18T05:18:59Z` 公开，包含 `.hvp`、`.hvp.sha256`、中文安装说明和宿主集成指南。安装包 `luxe-image-sync-0.1.6-windows-x86_64.hvp` 为9,499,090字节，SHA256为 `c51be76b10aabd1bea60ba304cef08d700fb915cacbb70d10ba03c73cdb0dbc5`；下载副本保存在忽略目录 `.tmp-plugin-v016/published/`，未入库。

**痛点**

- 无新增发布失败；上次0.1.5重复发布遇到不可变包保护，本次增加到0.1.6后正常发布，无覆盖旧包。构建成功只证明包及原生测试通过，首次授权和真实跨版本窗口恢复仍须宿主安装验收。

**闭坑**

- 从0.1.5首次升级需完整安装0.1.6并授予native.update，后续契约兼容的新版本才能在插件中自更新；不能让旧包自行增加权限。安装选择内部.hvp，不选择Actions外层ZIP，不伪装版本进行更新验收。
- 插件Release与目录不得替代应用latest；实际GitHub应用latest仍为v0.2.18。更新目录SHA256必须对应公开版本包，不能拿本地重建的同版包替换已发布字节。

**验证**

- 提交前Node `22.16.0` 的sync:test与plugin:test对应7脚本148项通过，`npm run typecheck`、3个受影响Rust文件rustfmt检查与 `git diff --check`通过；Rust编译/行为测试由上述成功CI执行，本地未运行Cargo编译。
- 独立下载公开包并验证整体SHA256及大小；ZIP包含4个文件，manifest ID/0.1.6版本/windows-x86_64 stdio-jsonl入口及native.update权限正确，EXE具备MZ头，全部3个payload摘要匹配checksums.json。对解压后的实际产物执行 `node scripts/plugin-package.mjs check .tmp-plugin-v016/published/package` 通过。
- 在线原地址plugins.json与gh-proxy.com目录内容一致，版本为0.1.6、URL指向版本Release，目录SHA256与下载包一致；Release非draft、非prerelease，四项资产齐全。真实HiViewer安装/授权、跨版本自更新及窗口交接尚未人工验收，未修改hiviewer_rs。

### 2026-11-18：插件0.1.6接入新版HiViewer原会话自更新

**亮点**

- 只读核对 `D:/Image_process/hiviewer_rs` 提交 `faa06671` 的 `docs/plugins/native-updates.md`、SDK及 `sidecar/update_rpc/native_update`，据此在LUXE插件新增 `native/src/host_update.rs`。原stdio会话发送prepare/commit，使用宿主返回的规范路径与digest，核对安装回执，持久化/清理后再发无ID的complete；不直接覆盖运行EXE或改写宿主安装记录。
- 复用现有代理目录、SHA256和包身份验证，在 `update.ps1` 增加完整manifest契约比较及bin运行目录提取；单文件128MiB、总量256MiB、2048条目及15层路径上限，拒绝穿越、链接和大小写重复。仅私有updates写入，最多保留2份未解决候选，明确失败/安装成功后尝试清理，超时保留供核查。
- 插件版本在Manifest/Cargo/Tauri四处同步为0.1.6，首次增加native.update授权；窗口根据协商能力显示“下载并安装”或旧宿主手动包安装。复用五语言资源，更新插件说明、宿主接口指南与索引，并修正规则R07/R13中过时的“无host更新回调”断言。LUXE应用版本保持0.2.18。

**痛点**

- 0.1.5只下载并在Explorer定位包，未协商宿主安装能力、未分派插件发起的回调响应；直接在stdin读取线程等待回执会与viewer/update互相阻塞。新实现采用唯一字符串ID、单个pending槽位和60秒超时，原读取循环继续处理宿主数字ID请求，共享stdout互斥写入。
- 宿主独立导入保留旧manifest/Worker/授权，仅更新版本及运行目录；因此不能把未来包内新增权限或命令当作已获授权。下载校验后另比较除版本外的完整manifest，声明变化提示完整包重装审查。旧0.1.5必须先手动完整包安装0.1.6并授权一次，不能从旧进程自增权限。
- 早期负例夹具用PowerShell普通Hashtable构造大小写重复路径，键被覆盖而未形成重复ZIP项；改用Ordinal字典才准确验证大小写重复拒绝。首次批量生成翻译时PowerShell管道将Unicode变成问号，已改为UTF-8临时Node文件生成并由五语言Unicode/placeholder测试复检，未保留错误文案。

**闭坑**

- 能力plugin.update.v1与权限native.update必须同时存在；没有能力不发送host回调。commit回执才是安装依据，不能因下载完成或发送complete就声明新程序已握手成功；complete后宿主可立即结束旧进程，不依赖UI返回才能完成必要写入。
- 更新不能由新启动进程代替原会话提交；prepare返回的路径/版本/digest原样传给commit，不夹带pluginId等额外字段。超时先核查宿主版本，不自动重发commit。恢复原生视图由宿主负责，需独立验收，不把自更新接线当作启用即同步已完成。
- 插件check/pack对LUXE清单检查新增权限；同版本发布资产不可覆盖，0.1.6需由原有插件CI构建发布后线上目录才可见。不能拿旧bin伪装为新版本，也不为本地验收运行Cargo编译。

**验证**

- Node `22.16.0` 合并执行sync:test与plugin:test对应7脚本148项通过；插件/联动专项25项通过，含Windows PowerShell5.1实际ZIP校验/运行目录提取、嵌套资源、契约拒绝、穿越/重复拒绝、真实Invoke编排返回runtime、2候选上限及继承PowerShell7模块路径回归。JS覆盖授权安装、旧宿主回退、重入与错误重试、五语言键及Unicode。
- `npm run typecheck`、受影响3个Rust文件 `rustfmt --check --edition 2021` 与 `git diff --check`通过。Rust新增4项测试覆盖能力/授权、交错响应、断开/错误/回执校验及原会话prepare→commit→complete完整顺序；本地未编译/执行，等待插件CI。
- HiViewer工作区 `git status --short`为空，本轮未修改宿主代码。未编译Rust/Tauri、未生成可安装0.1.6产物、未实测真实网络更新/宿主跨版本交接/Windows窗口恢复；当前未提交或推送。轻量夹具打包通过不代表真实插件安装已验收。

### 2026-11-17：恢复热力图命中数模式的左键图片多选

**亮点**

- `ChartMapMode.tsx` 为 Face/Face_FLT 二维表、FaceProb/FDSZ_RA/FDDR_RA 共用单轴单元格和 MainT Base/Exp 命中数补接左键选择；`ToneChartMapMode.tsx` 为 LCE 的 ToneNumberCell 补接相同事件。HS Area 原有左键入口保留并阻止冒泡；各计数单元格右键只保留参数跳转，不再回退图片选择。
- 复用 `faceBvDrHitPaths / hsAreaHitPaths`、原有单轴/Tone路径回调及 `Isp6sAeVisual.onSelectHeatmapImages`：命中图片去重后整组选中，定位第一张且保留多选；0命中清除多选而不误切图片。没有新增长驻缓存、IPC、扫描或持久化状态。

**痛点**

- 原右键处理先判断源码跳转可用，再以else分支选择图片；参数字段存在时必走跳转，图片选择因缺少左键入口变得不可达。MainT仍用右键选图，HS已有左键，不同表的操作方式也不一致。
- 全局capture阶段阻止原生contextmenu，因此恢复图片选择应显式绑定React左键事件，而非依赖右键默认行为或移除全局约束。本次保持右键参数跳转。

**闭坑**

- 仅命中数模式（用户描述的右键状态二）左键选图，普通模式继续编辑；统计加载/失败或选择回调缺失时不改变图片列表选择。右键无可跳参数时也不能重新触发图片选择。
- 继续使用各表原有统计点与资格过滤，不将Face二维命中误作单轴，也不改变NS资格。事件阻止冒泡；修改的是选择行为，不重置目录、排序和解析结果。历史账本的“右键选图”是当时行为，以当前功能文档的左键契约为准。

**验证**

- `npm run typecheck`通过；Node `22.16.0` 执行 `scripts/face-link-target.test.mjs` 47项通过，其中新增3项回归，读取五类实际JSX事件并执行，覆盖左右键隔离、加载/失败、无回调、参数模式及真实工作区多选/首张定位/空命中行为。
- 同一Node22执行 `sync:test` 对应六脚本139项通过；`git diff --check`通过。未进行Windows桌面鼠标操作和截图验收，未运行本地Rust/Tauri编译；当前未提交/推送，未修改hiviewer_rs。

### 2026-11-16：移除 LCE 双图第二栏的公式说明行

**亮点**

- `ToneLceCurve.tsx / ToneLceTargetWeight.tsx` 移除用户截图标出的 Gain 与 Target 混合公式说明行，第二栏直接展示原数据表。`globals.css` 删除专用说明行样式及分隔线，第二栏网格由两行改为一行，避免产生空网格行；保留原表格、图表和独立折叠功能。

**痛点**

- 仅删除文字节点而保留两行grid定义会留下额外隐式空行；本次同步清理布局与已无调用的样式。无新增算法或数据来源问题。

**闭坑**

- 仅移除双图表格上方说明，保留 Gain 数值/节点提示及外层Target的Cal计算说明，不修改计算、持久化比例和折叠状态。既有第二栏144px高度预算继续用于左右表格与图体对齐。

**验证**

- `npm run typecheck`、Node `22.16.0` 执行 `node --test --test-reporter=spec scripts/tone-lce-target.test.mjs`（16项）及 `git diff --check` 通过；既有组件断言同步检查第二栏直接包含table。未运行本地Rust/Tauri编译，未做桌面截图验收；当前未提交/推送。

### 2026-11-16：整理 v0.2.18 发布边界与更新说明

**亮点**

- 用户要求的 Normal 来源修复以中文提交 `d4bef20` 推送至origin/main；发版前另以 `75da43c` 修正旧Rust测试断言。保留 `v0.2.16..75da43c` 的19个提交，不重写已推送历史，以独立版本提交和 `v0.2.18` 标签确定发布边界。
- `src/data/changelog.json` 按实际提交整理10条中文更新，涵盖MTK JPEG/统计解析、参数编码、Normal及下游Target计算、ToneMap/LCE布局、公式来源、配套插件0.1.5及检查更新回退。应用内更新与GitHub Release共用 `releaseNotesFor`，没有虚构未发布的v0.2.17记录，也不宣称宿主“启用即同步”已完成。
- 从 `src-tauri/tauri.conf.json` 将版本改为0.2.18，使用现有同步脚本更新npm/Cargo清单与锁文件，仅修改应用自身版本，不升级依赖。沿用现有tag触发的签名NSIS/MSI、代理更新清单和SHA256资产发布链路。

**痛点**

- 发布前确认GitHub最新正式版仍为v0.2.16，远端无v0.2.18标签或Release；历史main CI存在真实Rust测试失败，先读取日志并修正断言，不能以本地前端检查代替云端Rust验收。
- 发布脚本测试会在用户临时目录启动Node子进程，沙箱内运行因用户目录lstat被拒而报EPERM；经授权在沙箱外重跑同一组测试通过，不修改测试实现绕过路径限制。
- 同次推送触发独立插件工作流 `43795170024`：`build-plugin` 成功，`publish-plugin` 因重建的0.1.5包与已公开资产字节不同被不可变版本保护拒绝。已读取发布job日志确认错误为“Published plugin versions are immutable. Bump the plugin version before publishing changed bytes.”；原0.1.5 Release与四项资产保留，未覆盖旧包、未修改插件版本。该失败与LUXE正式应用发布分离。

**闭坑**

- 版本标签必须指向完整版本提交，安装包、更新清单和签名由GitHub Actions生成；不本地编译Rust/Tauri、不重建密钥、不推送无关标签。发布说明准确区分应用版本与独立插件版本及宿主尚待接线的边界。
- 推送tag前核对实际CI状态；构建发布后仍需检查Release非draft、五项资产及latest.json版本/代理URL/签名与SHA256。安装升级及真实桌面交互未经实测，不得宣称已验收。

**验证**

- Node `22.16.0` 执行 `npm run version:sync / version:check` 通过，`releaseNotesFor('0.2.18')` 正常生成与更新日志一致的中文说明；`npm run typecheck`、受影响Rust测试文件 `rustfmt --check --edition 2021` 通过。
- Node22合并执行 release:test、sync:test、plugin:test 对应10个脚本，166项通过；没有本地Cargo/Tauri编译。提交前核对版本差异只影响版本字段，`git diff --check`通过。
- `75da43c` 的CI运行 `43794188249` 完整成功后，以发布提交 `e339a62f7c9255276391e6a6c28412db51610e44` 原子推送main与annotated tag `v0.2.18`。对应主CI `43795169810` 和正式发布 `43795169562` 均成功，包含云端前端打包与Rust测试；公开Release于 `2026-11-16T03:05:27Z` 发布，非draft、非prerelease，GitHub latest为v0.2.18。
- 公开资产恰为 `LUXE_0.2.18_x64-setup.exe`（5,951,609字节）、`.exe.sig`、`LUXE_0.2.18_x64_zh-CN.msi`（10,792,960字节）、`latest.json` 与 `SHA256SUMS.txt`。独立流式下载并计算四项业务资产SHA256，全部匹配校验文件；NSIS为 `5abf3dac9ebd5f43784e23eff1f626f9c99859eb1815ad72456e2d2f9e9036b8`，MSI为 `a4cafdbec603f8035ea3f6e9c84778ca5a5b96d7329eb53f9114b9011cefc122`。
- 校验latest.json版本为0.2.18、平台为windows-x86_64、签名字符串与公开.sig文件一致、notes与Release正文一致、下载URL指向该tag的代理NSIS。另实际请求应用配置中的 `https://gh-proxy.com/https://github.com/diamond-cz/luxe-tauri/releases/latest/download/latest.json`，返回0.2.18及正确代理下载地址；未将签名字符串一致性检查描述为本地密码学验签。
- 最后以独立文档提交记录上述实际结果，不移动或重写已公开的v0.2.18标签。未进行Windows安装/升级或桌面截图验收，未在本地编译Rust/Tauri。

### 2026-11-16：发布前纠正旧 EXIF 合并测试的扁平字段断言

**亮点**

- `src-tauri/tests/image_prepared_reads.rs` 同时验证合并后的标准 `AE.AE_TAG_ALGO_VER=123`、自定义完整路径 `my_custom_section.AE_TAG_ALGO_VER=99` 和普通/批量字段投影；保留裸根标签已有99不被覆盖的前半段断言。不修改生产解析器或合并策略。

**痛点**

- 发版前查询发现此前两次main CI均在Rust测试失败。Actions运行 `43789606615` 日志显示该用例第144行期待裸别名99，实际123；未知自定义节不是AE别名，合并应新增标准AE字段，既有TOML遍历先访问AE，再访问my_custom_section，所以裸叶名保留123。旧断言与用例名称及现有 `walk / insert_with_aliases / insert_selected_value` 的先到优先规则冲突。
- 沙箱无法访问Windows凭据存储，普通GitHub日志API返回403；在沙箱外使用Git已保存凭据读取日志，仅在内存中认证，未输出或保存凭据。

**闭坑**

- 不为满足错误测试而把未知节当作模块别名；用完整路径分别验证保留数据，并检查选取字段与完整映射的一致性。生产行为未变，不能宣称修复了新的用户数据覆盖问题。
- 先查询实际CI日志再决定发版处置；禁止本地Cargo编译/测试，修正后的Rust行为由GitHub Actions验证。

**验证**

- `rustfmt --check --edition 2021 src-tauri/tests/image_prepared_reads.rs` 通过；已核对原失败日志、字段遍历及合并实现。Rust行为测试等待此次推送后的CI，未在本地编译；未进行桌面验收。

### 2026-11-16：纠正 Back Scene / Face Link 的 Normal 输入来源

**亮点**

- `ChartMapMode.tsx` 的 `FaceTargetInputs` 改为必传 `exifNormalTarget / parameterNormalTarget`，FaceTabContent 和目录计算器均分别传入 Normal 卡片的 EXIF/参数 `Cal_final_tar`。两个下游 raw、Face Link 钳制及列表 BackTar/FLinkTar 共用相同数值接线，不新增计算副本或 IPC。
- `DerivedTargetFormula.tsx` 的 Back Scene 摘要、代入和来源对照拆分 Normal 两侧值；Face Link 沿用现有组件的两套 FormulaValues，在调用方纠正取值与来源标记。维护文档记录数据契约和列表应用范围。

**痛点**

- 上轮仅完成 Normal 自身及 Normal_old/new 的计算，下游仍把图片 `AE_TAG_FACE_20_NORMAL_TARGET` 同时送入 EXIF 和参数两侧，造成用户截图 Normal 卡片814/809而 Back Scene 两行同为814；目录计算器同样错误，因此 HS 编辑未完整传导到 BackTar_new/FLinkTar_new。
- 原 BackSceneTargetFormula 的接口只接受一个 Normal 数值，渲染层无法表达两条来源；仅修正显示文字或共享计算函数而不改调用方，会继续保留错误结果。

**闭坑**

- 下游必须与 Normal 卡片对应行的最终值一致，禁止使用单个记录标量覆盖两条链路；参数结果缺失时显示不可用，不回退借用 EXIF。所有取整只用于展示，不能把Normal摘要整数回灌下游。
- Face Link 保持先混合、后按各自上下限钳制；raw变化而final停留在边界是正常现象。沿用 FDSZ_RA 来源开关及应用当前/全部范围，不因本次接线修改已有 EXIF/参数权重选择。
- 回归应执行 FaceTabContent 的实际声明与 JSX 传参，而非只给共享计算器传入理想值。图片列表需同时核对 Normal、BackTar、FLinkTar 三组old/new别名，参数修改不能污染old链路。

**验证**

- Node `22.16.0` 执行 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`：44项通过，本次新增5项，覆盖814/809分离、实际调用与摘要/来源、raw/钳制、缺失隔离、HS编辑到目录结果和三组别名。
- 同一Node22执行 `sync:test` 对应六脚本：136项通过；`npm run typecheck`、`git diff --check` 通过。本轮只改前端、测试和既有维护文档，未运行本地 Rust/Tauri 编译或真实Windows桌面验收；未修改hiviewer_rs，未提交/推送。

### 2026-11-16：补齐 Normal Target 的 HS 明细、来源和参数联动

**亮点**

- `ChartMapMode.tsx` 的参数输出保留 BT/MT/DT 六个明细，并计算 HS_Tar/HS_Wt；`readNormalTargetFormulaSource` 统一读取 EXIF 的六个明细及 `AE_TAG_HSV6_HS_TARGET / AE_TAG_HSV6_HS_WET`，卡片与图片列表共用 `calculateParameterNormalTargetFormula / calculateNormalTargetFormula`。`DerivedTargetFormula.tsx` 保留具体参数表路径，常显公式补齐 HS 两步汇总。
- HS 源码通过 `previewHsWeightSourceFromDraft / previewHsAreaSourceFromDraft` 一次遍历生成轴/值的不可变草稿投影，不新增长期缓存或 IPC；HS 页与 Normal 同用插值输入。`TablePane.tsx` 补齐批量 EXIF 字段，现有 Normal_old/Normal_new 别名、应用当前/全部范围继续复用。维护说明与索引同步更新。

**痛点**

- 原参数侧先把 BT/MT/DT 合并为一对 HS_Tar/HS_Wt，EXIF 侧却只有六个明细；来源表按名称匹配后，六行参数均无对应值。来源渲染还把具体参数路径替换成泛化文本，单项聚合的 EXIF 来源被错误标成 BT 标签。
- 卡片与列表把非有限参数变成0，并用输入控件的三位小数格式化参与后续计算；缺少有效 Target 仍可能得到貌似有效的数值。现在仅忽略明确为0的权重支路，保留插值原始精度。HS 页汇总复用相同缺失值检查。
- HS 子卡片的局部编辑结果和父级加载快照存在不同所有者；新增显式草稿投影，跨页读取不依赖此前访问 HS 卡片的回调。列表原先将 Face 的 CWV 回退链路复用于 MainT/HS，改为与各自卡片相同的关键字及回退规则。

**闭坑**

- EXIF HS 汇总与 BT/MT/DT 明细不能重复计权；旧图无有效汇总时才回退推导，参数链路不能借用 EXIF Target/Weight 冒充插值。HS Weight 通道按 MainT/DT/MT/BT 映射，不能按 BT/MT/DT 展示次序索引。
- 草稿投影按字段坐标定位同一行多数字，保留原始快照；源码结构更改继续依赖既有重新解析更新坐标。输入格式化只供展示，不得回写数值计算。新增长驻缓存、观察器和后台任务为0。
- Normal_old 始终来自图片，编辑参数后通过既有应用操作更新指定图片的 Normal_new；不能自动将单张预览广播为全目录已应用。NS 概率端点只要求有效支路，非零权重缺少目标时显示不可用。

**验证**

- `npm run typecheck` 通过；Node `22.16.0` 执行 `npm run sync:test` 对应六脚本，共131项通过，其中本次新增10项 Normal/HS 测试。最后完善来源表达式及CWV断言后，Node22再次执行 `node --test --test-reporter=spec scripts/face-link-target.test.mjs`，39项通过，TypeScript复检通过。另在本机默认 Node `24.14.1` 执行 Face/Normal 专项测试时曾发现夹具缺少导入的 `deltaEv`、无效 EXIF 被既有读取器归一化为空值，已修正夹具和断言。
- Node22便携工具放在忽略目录 `.tmp-normal-target-tools/`，下载ZIP按官方 `SHASUMS256.txt` 校验，不纳入提交；`git diff --check` 通过，改动清单仅7份产品代码、测试与文档文件。
- 未运行本地 Rust/Tauri 编译，未实测真实图片、Windows桌面切图、应用/撤销交互或截图；未修改 `D:\Image_process\hiviewer_rs`，本轮未提交/推送。

### 2026-11-05：整理并准备发布 v0.2.15

**亮点**

- 保留 `v0.2.13..HEAD` 中已推送的 12 个功能提交原有顺序，以独立 `chore: release v0.2.15` 提交标记发行边界；版本唯一来源为 `src-tauri/tauri.conf.json`，发行说明由 `src/data/changelog.json` 供 Release 与应用内更新共用。

**痛点**

- 当前运行环境未安装 GitHub CLI，无法本地查询 Actions 运行详情；发布状态需要通过 tag 推送后的 GitHub Actions 工作流确认。

**闭坑**

- 发布前确认远端不存在目标 tag，执行版本同步与 release 脚本测试；只推送 `main` 与指定版本 tag，不重写已推送功能历史或使用 `git push --tags`。

**验证**

- 发布前验证记录见本次交付；GitHub Actions 构建、签名和 Release 资产状态须在 tag 推送后确认。

### 2026-11-05：统一 Face 参数表标题单元格主题色

**亮点**

- `ChartMapMode.tsx` 中 FaceProb、Face FDSZ_RA/FDDR_RA 的横轴标题格共用 `FACE_AXIS_HEADER_BACKGROUND`；该背景和标题行标签改为读取 `--hs-weight-bv-bg`、`--hs-weight-cell-fg`，使其与 Face 表格 BV 行标题配色一致，并跟随浅色/深色主题令牌切换。参数插值结果映射表的行标题也改用同一令牌。

**痛点**

- 标题格背景原来固定使用浅色主题 `#E1F5D1`，深色主题仍渲染浅底；标签文字也固定深色，造成主题反差不一致。

**闭坑**

- Face 参数表新增标题或行标题样式时复用 `--hs-weight-bv-bg` 和 `--hs-weight-cell-fg`；轴标题的选中状态继续使用品牌前景色，不覆盖背景令牌。

**验证**

- `npm run typecheck`、`git diff --check` 通过；未在 Tauri 窗口实际切换浅色/深色主题验收。

### 2026-11-06：补充临时编译文件清理流程

**亮点**

- README 增加项目根目录可执行的 PowerShell 清理命令，覆盖 `src-tauri/target`、`dist` 和 `luxe-rust-test-*` 临时测试目录，并保留 `node_modules` 依赖目录。

**痛点**

- Rust/Tauri 增量编译产物可能长期占用大量磁盘空间，测试使用独立 `CARGO_TARGET_DIR` 时还会在系统临时目录留下大型目标目录。

**闭坑**

- 清理前先停止 `tauri:dev`、`cargo` 和 `rustc` 进程；删除后重新构建会自动生成所需目录，删除 `node_modules` 后必须运行 `npm ci`。

**验证**

- README 命令按 PowerShell 语法检查；本次仅修改文档，未重新运行构建测试。

### 2026-11-06：核对 README 自动化发布流程

**亮点**

- 对照 `.github/workflows/ci.yml`、`release.yml`、`star-release.yml` 以及 `package.json`、`scripts/prepare-release.mjs`、`scripts/prepare-star-version.mjs` 核对 README；补充 Star 工作流入口和稳定 Release 资产替换行为，修正调试包路径为 `src-tauri/target/debug/bundle/`，并同步 Star 版本实际使用的数字预发布格式。

**痛点**

- README 原自动化表遗漏了实际存在的 Star 发布工作流；本地调试产物路径缺少 `src-tauri/` 前缀，Star 版本格式也误写成了带 `-star` 文本的版本。

**闭坑**

- 修改发布说明前同步检查三个工作流的触发条件、版本校验、资产数量和发布目标；路径以 `src-tauri/tauri.conf.json` 的 Tauri 默认 target 目录为准。

**验证**

- 已完成脚本和工作流静态核对；运行 `git diff --check`，未重新执行构建测试，因为本次只修改文档。

## 记录模板

### YYYY-MM-DD：主题

**亮点**

- 方案、可复用入口和受影响路径。

**痛点**

- 实际根因、失败方案、边界条件或残余风险。

**闭坑**

- 后续修改前要检查的文件、断言或测试。

**验证**

- 实际运行的命令与结果；未验证项单列。

## 已沉淀经验

### 2026-11-04：阻止散点刻度触发全局标题提示并固定表头刻度位置
**亮点**

- `ChartMapMode.tsx` 为刻度覆盖层设置 `data-tooltip-disabled="true"`，阻止 `GlobalTitleTooltip` 从祖先单元格接管悬浮提示；表头数值刻度使用数组索引直接定位到各自单元格中心，提示文本读取同索引表头值。
**痛点**

- 刻度按钮没有自身 `title`，但全局提示通过 `closest([title])` 找到了带标题的祖先元素，仍生成第二个悬浮框；此前以数值反查轴位置在重复或非单调轴值下也可能偏离实际列/行。
**闭坑**

- 在带自绘 tooltip 的区域设置 `data-tooltip-disabled="true"`，防止全局标题提示向上冒泡匹配；表头标记按数组索引定位，散点值仍使用插值映射。
**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；未在 Tauri 窗口手动验证标题提示是否完全消失和刻度顺序。

### 2026-11-04：修正 BV/DR 轴边界刻度值与重复提示
**亮点**

- `ChartMapMode.tsx` 将表头中心刻度与散点坐标统一到 `faceScatterAxisCoordinate`；单元格间轴边界使用相邻表头数值的中点，坐标原点合并显示首个 BV/DR 值。`globals.css` 将原点提示放在刻度下方，移除 button 原生 `title` 后只显示自定义提示。
**痛点**

- 先前轴边界刻度错误地复用了相邻表头值，造成 `-500` 与 `0` 之间显示 `DR 0`；同时 `title` 与 CSS `::after` 生成了重复悬浮文字。
**闭坑**

- 后续修改刻度时区分单元格中心值和单元格间边界值；中心刻度及散点共用坐标函数，边界数值按邻接头值插值，原点不再单独渲染重叠的水平/垂直刻度标签。
**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；未在 Tauri 窗口实测截图对应数据的视觉位置和悬浮提示。

### 2026-11-04：散点图坐标刻度悬浮提示与表格虚线
**亮点**

- `globals.css` 在散点模式仅保留数据表格虚线边框，没有叠加单元格透明度；`ChartMapMode.tsx` 在数据区叠加不可见的轴边界刻度和主题色数值刻度，悬浮或键盘聚焦时才显现并展示 BV/DR 数值。
**痛点**

- 表头与数据区存在固定 72px 左侧、40px 顶部偏移，刻度层必须与 Canvas 数据区使用相同的定位基准；表头数值点则使用 `faceScatterAxisPosition` 插值，不能按索引等距放置。
**闭坑**

- 后续调整表头尺寸时同步更新 `.face-bv-dr-scatter-layer` 和 `.face-bv-dr-scatter-tick-area` 的偏移；保持刻度覆盖层不拦截其他区域的指针事件，并核对超出轴范围及空数据轴的定位。
**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；未在 Tauri 窗口实测鼠标悬浮、键盘聚焦、刻度提示边缘裁切及深浅主题表现。

### 2026-11-04：完成 Face fd_th_tbl 图片 BV/DR 散点叠加

**亮点**

- `ChartMapMode.tsx` 复用 Face 热力图的批量 TOML 字段读取和 `boundsForTableAxis` 权重，按表格列 DR、行 BV 的真实刻度插值定位每张图片；散点点击沿用图片列表的路径选择入口。
- `globals.css` 仅在散点模式下将表格网格改为半透明虚线，并绘制向右、向下的坐标轴；按钮提示加入 16 份翻译资源。

**痛点**

- BV/DR 表头可能不等距，直接按数值范围线性映射会使点与表格插值单元格错位；空轴需要阻止坐标百分比除零。点位超出刻度范围时沿用现有表格边界钳制行为。
- 覆盖整张表格的交互画布会拦截单元格编辑点击，且同时设置 `left` 与 `width: 100%` 会使图层超出数据区；最终画布改为不接收指针事件，只由表格捕获散点 8px 范围内的点击。
- Canvas 本身以 `auto` 尺寸绝对定位时，绘制逻辑把 backing store 调整为设备像素会同时改变其固有布局尺寸；观察该 Canvas 会导致尺寸反馈和散点重绘闪烁。

**闭坑**

- 后续修改 Face 表格的刻度计算时，同步检查 `faceScatterAxisPosition` 与 `boundsForTableAxis` 的权重契约；散点层只覆盖数据区，不能改变表格行列尺寸或阻断原有编辑焦点。
- 后续修改散点点击时，确认非点位点击仍能聚焦可编辑单元格，且图层 `top/left` 与 `FACE_BV_DR_CORNER_HEIGHT/WIDTH` 一致。
- Canvas backing store 使用设备像素尺寸时，CSS 显示尺寸必须固定；`ResizeObserver` 观察布局容器，不能观察会被绘制逻辑改动固有尺寸的 Canvas。

**验证**

- `npm run typecheck`、`npm run build`、16 份翻译 JSON 解析、`git diff --check` 及独立 target 的 `cargo test --locked --manifest-path src-tauri/Cargo.toml --test face_heatmap_state` 通过（1 项）；默认 Cargo target 测试因运行中的 `luxe-tauri.exe` 文件锁失败。修复 Canvas 尺寸反馈后尚未在 Tauri 窗口实测持续显示、散点点击、单元格编辑、不同窗口宽度和深浅主题。

### 2026-11-04：Face BV/DR 散点和图片列表联动选择

**亮点**

- `Isp6sAeVisual.tsx` 继续复用 `heatmapSelection` 保存图片多选；散点、表格行和表格列标题共用选择回调，定位图片时保留选中集合。列标题选择通过 `loadImageTomlFieldsBatchShared` 分批读取当前列依赖字段，再筛出有值的图片。
- `ChartMapMode.tsx` 根据共享路径集合高亮散点；普通点击替换选择，Ctrl/Command 点击切换单张图片。散点开启时 DR 表头输入落在左下、BV 表头输入落在右上，关闭时恢复默认样式。

**痛点**

- 图片行原先只负责切换当前图片并清空热力图选择，散点点击也只更新表格集合，导致图片列表、当前预览和散点高亮没有一致的选择状态。
- 列表列标题与排序共用一个按钮；将标题选择与排序图标拆成独立按钮，避免列多选覆盖排序操作。

**闭坑**

- 后续调整多选时，保持行点击、散点点击和列标题操作使用同一组 `toml_path`，并在 modifier 操作时只切换命中的路径。
- 调整散点轴表头时，检查输入框所在单元格的 flex 对齐和输入框自身高度；仅改表格容器对齐不会移动输入文字。
- 列标题选择会读取全体筛选后图片的字段，保留 128 条一批的请求上限，并忽略空值和 `-`。

**验证**

- `npm run typecheck` 和 `npm run build` 通过，`git diff --check` 通过。尚未在 Tauri 窗口实测散点命中、Ctrl/Command 多选、列标题字段选择及轴对齐。

### 2026-11-04：图片列表表格支持拖动范围选择与显式排序控制

**亮点**

- `TablePane.tsx` 在 idx 行标题按下后跟踪虚拟列表中的显示索引，拖动经过的行先显示范围预览，指针释放时一次性提交路径集合；Ctrl/Command 拖动追加范围，Ctrl/Command 单击切换单行。
- 列标题按下后记录列范围，释放时一次读取范围内列的图片匹配集合；列数据请求按 128 条分批，异步响应以请求序号和当前图片目录隔离。
- 列排序默认关闭；idx 表头右键开关排序，关闭时清除方向和排序结果，上/下箭头分别设置正序和逆序，标题文字只负责选列。

**痛点**

- 虚拟列表只挂载可见行，不能通过 DOM 行范围推导完整选择；选择必须基于排序后 `sortedRows` 的显示索引，再映射到稳定的 `toml_path`。
- 图片选择回调会切换当前图片并触发 TOML 加载；如果每次拖过一行都提交，会重复启动图片加载，因此拖动期间仅更新本地预览，松开时提交一次。
- 标题点击原先同时负责排序/重置；排序和选择分离后，排序方向需要两个独立按钮，排序开关关闭时禁用方向按钮。

**闭坑**

- 修改图片列表多选时，分别验证普通单击、Ctrl/Command 单击、行范围拖动、列范围拖动、虚拟行滚动及指针取消。
- `pointerup`/`pointercancel` 文档监听必须在卸载时解绑；切换图片目录时递增列选择请求序号，丢弃旧字段结果。
- 右键 idx 表头关闭排序必须同时清除 `sortState`，并确认可见顺序恢复 IDX 原序；列标题普通点击不得隐式更改排序。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测行列拖选、右键排序开关和两个方向按钮。

### 2026-11-04：收敛图片表格列选择与散点轴对齐

**亮点**

- `TablePane.tsx` 保留 idx 表头全选和图片行范围多选，移除普通列标题点击/拖动选图片；多选行背景改用 `--colorBrandBackground2` 与当前中性背景混合，并统一选中行文字色。
- 排序关闭时不渲染方向图标；开启后恢复标题旁竖向上下箭头，分别设置正序和逆序。散点开关不再影响 BV/DR 表头，轴输入始终沿用居中样式。

**痛点**

- 列标题选图与既有排序、列设置入口共处一个区域，增加了不必要的操作冲突；散点轴专用对齐也偏离了用户期望的常驻居中状态。

**闭坑**

- 调整表头时区分 idx 全选、列标题排序和列设置按钮；排序关闭态应从 DOM 中移除方向图标，避免留下禁用按钮占位。
- 多选背景使用 Fluent 语义品牌令牌，检查浅色和深色主题下文字与底色对比；散点绘制开关不得改变轴表头输入样式。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测主题对比度、排序图标显示切换及散点轴居中。

### 2026-11-03：修复 bcompare 与 Tone.cpp 表头列对齐

**亮点**

- `src/views/mtk/isp6s/ImagePane/ParaCheckMode.tsx` 的表头行改为复用 `currentRowStyle`，AE Basic 和 ToneMap 各自的表头列宽现在与对应数据行一致。

**痛点**

- 两种模式的列宽改为动态 `gridTemplateColumns` 后，数据行已使用动态样式，表头仍引用不含列定义的基础 `rowStyle`，造成三个标题单元格挤入第一列。

**闭坑**

- 调整表格列宽时检查 `<thead>`、`<tbody>` 和占位行是否共用相同的列定义；验证 AE Basic 与 ToneMap 两种分支。

**验证**

- `npm run typecheck`、`git diff --check` 通过。未在 Tauri 窗口实测截图中的两个详情页面。

### 2026-11-03：恢复 AE Basic 的 EXIF 与 bcompare 页面

**亮点**

- `Isp6sAeVisual.tsx` 恢复 AE Basic 的 EXIF/bcompare 标签和既有布局；ToneMap 继续显示原有 LCE/EXIF/Tone.cpp 标签。`ParaCheckMode.tsx` 依据 `toneMode` 分别读取 `para_check` 与 `tone_para_check`，复用编辑、保存和源码跳转逻辑。
- `Isp6s.toml` 同时保留 AE.CPP 和 Tone.cpp 的独立映射；父组件分别向两种对比页面提供对应源码草稿绑定，CA-LTM 选中时 Tone.cpp 跳转仍定位 Tone.cpp。

**痛点**

- 详情标签状态类型被 AE 与 Tone 两套工作区共用，恢复 AE 的 `bcompare` 时必须保留 ToneMap 的 `tone_cpp` 状态，并在各自渲染入口按模式筛选标签。
- 完整 `npm run rust:test` 在当前 target 产物中遇到 E0460/E0463 crate 解析错误；库测试可运行，集成测试未能验证。

**闭坑**

- 同一详情组件服务多个工作区时，为每个模式单独核对标签白名单、配置 section、源码文件名与 binding；恢复一个模式的旧页面不能覆盖另一个模式的当前页面。

**验证**

- `npm run typecheck`、`npm run build`、`cargo test --manifest-path src-tauri/Cargo.toml --lib` 和 `git diff --check` 通过；Rust 库测试 16 通过、1 忽略。`npm run rust:test` 因 crate 解析错误失败；未在 Tauri 窗口实测两个详情面板的点击交互。

### 2026-11-02：ToneMap 详情承接 EXIF 与 Tone.cpp 参数对比

**亮点**

- `src/views/mtk/isp6s/Isp6sAeVisual.tsx` 将 EXIF 和原 bcompare 从 AE Basic 详情标签移至 ToneMap 下方详情面板；EXIF 继续使用原 `ExifTable`，ToneMap 保留原 LCE 标签和面板比例。
- `src-tauri/resources/Isp6s.toml` 的 `tone_para_check.items` 只定义五项 Tone.cpp 映射，Rust schema 与前端类型同步；无图片 3A 关键字的 DCE 开关行显示 `-`。`ParaCheckMode.tsx` 以完整字段路径匹配参数值，`ImagePane.tsx` 使对比表跳转始终打开导入的 Tone.cpp。

**痛点**

- 原对比表依赖 AE Basic 的 `para_check` 配置和 AE.CPP 文案；ToneMap 的 CA-LTM 子标签还会切换源码卡片当前文件，直接复用当前文件跳转会把 Tone.cpp 对比项定位到 CA-LTM.cpp。
- 仓库没有可核对这五个字段实际数值的 Tone.cpp 样本。完整 `npm run rust:test` 在当前构建产物上出现 E0460/E0463 crate 解析错误，未得到集成测试结果。

**闭坑**

- 修改 Tone.cpp 对比项时同时检查 `Isp6s.toml`、`isp6s_schema.rs`、`cppParser.ts` 和 `ParaCheckMode.tsx`；字段路径必须精确相等，缺失字段显示占位符，不得匹配下级路径。核对 CA-LTM 子标签下的对比表跳转仍落在 Tone.cpp 草稿。

**验证**

- `npm run typecheck`、`npm run build`、`cargo test --manifest-path src-tauri/Cargo.toml --lib`、`git diff --check` 通过；Rust 库测试 16 通过、1 忽略。`npm run rust:test` 因上述 crate 解析错误失败；尚未在 Tauri 窗口实测迁移后的标签、跳转和真实 Tone.cpp 字段值。

### 2026-11-02：源代码卡片隐藏按钮移至映射按钮右侧

**亮点**

- `src/views/mtk/isp6s/ImagePane/ImagePane.tsx` 的标题栏按钮顺序改为图表映射、源码映射、隐藏源代码；复用原有 `WorkspaceHideButton`，按钮样式、提示和折叠入口保持一致。

**痛点**

- 原隐藏入口位于映射按钮组左侧，与预期的标题栏末尾操作位置不符。

**闭坑**

- 后续调整 `TABS` 或标题栏操作时，检查隐藏按钮仍位于 `TABS.map(...)` 之后。

**验证**

- `npm run typecheck`、`git diff --check` 通过；桌面 Tauri 窗口位置未实测。

### 2026-11-02：隐藏与显示卡片使用双向方向过渡

**亮点**

- `src/views/mtk/isp6s/usePanelCollapseTransition.ts` 将卡片状态扩展为 `collapsing`、`expanding` 和 `idle`；横向图片列表从左侧、源代码从右侧，纵向详情面板从底部进行内容位移、缩放和透明度过渡。
- `WorkspaceColumns.tsx` 的恢复按钮现在通过 `expand()` 设置布局，`Isp6sAeVisual.tsx` 的详情恢复也使用同一入口；内容在展开动画期间保持挂载，避免从零尺寸直接跳到完整尺寸。

**痛点**

- 之前隐藏路径有 `flex-grow` 过渡，恢复按钮直接调用 `setLayout`/`expand`，导致显示卡片瞬间出现，缺少从恢复按钮方向扩散的反馈。

**闭坑**

- 展开前必须先进入 `expanding` 状态并让初始样式完成一次绘制，再改变面板布局；折叠和展开期间不能提前卸载内容。`prefers-reduced-motion: reduce` 继续走无动画路径。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；桌面 Tauri 窗口动画观感未实测。

### 2026-11-02：修正图片列表与源代码卡片的过渡节奏

**亮点**

- `usePanelCollapseTransition.ts` 将原先隐藏时的 `0.06` 透明度改为更克制的参数，面板尺寸过渡统一为 300ms；横向两列最终采用内容宽度冻结与边缘裁切，避免整列透明度和缩放影响表格可读性。
- `WorkspaceColumns.tsx` 在展开初始阶段保留恢复图标作为视觉起点；点击隐藏或显示时固定被操作列的内容宽度，图片列表锚定左边、源代码锚定右边，由 `Panel` 的 `overflow: hidden` 从对应边缘裁切或展开。

**痛点**

- 旧样式会先把卡片几乎完全淡出，再开始面板收缩；显示时恢复图标立即消失，内容没有明确的扩散起点。横向两列还共用同一 `motion`，导致未被操作的一列也同时淡化和位移；对含表格的整列缩放会让文字发虚，内容随父级宽度逐帧重排。

**闭坑**

- 横向面板折叠动画以 `flex-grow` 和 `overflow: hidden` 为主，动画期间冻结目标列内容宽度并锚定在折叠边；不要对大表格整体做透明度或缩放动画，也不要让恢复按钮在展开第一帧消失。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；桌面 Tauri 窗口动画观感未实测。

### 2026-11-02：恢复图片详情隐藏图标的原有位置

**亮点**

- `src/views/mtk/isp6s/Isp6sAeVisual.tsx` 在详情标题栏保留原来的 `32×32` 右侧占位，内部居中放置共用的 `WorkspaceHideButton`；图标中心保持在原位置，悬浮颜色与折叠行为继续复用。

**痛点**

- 上次直接把 `28×28` 共用按钮设为 `ml-auto`，使图标中心相对原 `32×32` 按钮向右偏移 2px。

**闭坑**

- 替换标题栏按钮时同时核对原占位盒与图标中心，不只核对按钮本身的尺寸；详情标题栏末尾保持 `32×32` 占位。

**验证**

- 待运行类型检查与差异检查；桌面 Tauri 窗口位置未实测。

### 2026-11-02：三处卡片隐藏按钮统一悬浮态与折叠焦点

**亮点**

- `src/views/mtk/isp6s/WorkspaceColumns.tsx` 的 `WorkspaceHideButton` 供图片列表、源代码和图片详情三处复用；悬浮或键盘聚焦时图标切换为 `--colorBrandForeground1`，默认使用 `--colorNeutralForeground2`。
- `src/views/mtk/isp6s/usePanelCollapseTransition.ts` 为点击隐藏提供 200ms 的面板尺寸过渡，结束后才隐藏内容并聚焦恢复按钮；`Isp6sAeVisual.tsx` 的详情面板也复用此逻辑，减少动态效果设置下直接折叠。动画帧与兜底计时器在完成或卸载时清理。

**痛点**

- 详情隐藏入口原为固定颜色的原生按钮，和横向卡片的 Fluent 悬浮态不同；分割面板立即折叠并卸载详情内容时，焦点停留在消失的按钮上。

**闭坑**

- 分割面板的内容须保留到尺寸过渡完成，恢复按钮出现后再转移焦点；拖拽折叠仍沿用立即响应路径，不能让动画拖慢拖拽。检查 `transitionend` 未触发及减少动态效果两条路径。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；构建产物包含 `flex-grow`、`width`、`height` 的过渡样式。桌面 Tauri 窗口交互未验证。

### 2026-11-02：工作区标题栏图标按钮位置与尺寸统一

**亮点**

- `src/views/mtk/isp6s/TablePane/TablePane.tsx` 将图片列表隐藏入口放在操作组末尾；`src/views/mtk/isp6s/ImagePane/ImagePane.tsx` 将源码隐藏入口放在映射切换按钮之前，图表映射和源码映射固定为 28px 图标按钮，沿用 `HoverTooltip` 显示名称。

**痛点**

- 原映射按钮根据标题栏宽度切换文字，导致按钮宽度随工作区比例变化；图片列表隐藏入口位于操作组起始处，和右侧卡片隐藏入口的位置不一致。

**闭坑**

- 调整工作区标题栏时检查按钮顺序、窄列宽下的可见性，以及图标按钮的悬浮提示和 `aria-label`；不要重新引入依赖标题栏宽度的模式文字切换。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。桌面 Tauri 窗口交互未验证。

### 2026-10-29：图片列表与源代码卡片支持横向隐藏和恢复

**亮点**

- `src/views/mtk/isp6s/WorkspaceColumns.tsx` 统一 AE Basic 与 ToneMap 的横向分割器：两侧均可拖动折叠或点击标题栏按钮隐藏；折叠后在工作区边缘显示对应恢复图标。
- `Isp6sAeVisual.tsx` 复用现有展开比例保存入口，`workspaceSession.ts` 分工作区记录折叠方向；恢复时设置完整双列布局，折叠的 0/100 比例不写入展开比例。
- `TablePane/TablePane.tsx`、`ImagePane/ImagePane.tsx` 接入统一图标按钮，16 份翻译资源补齐提示。横向隐藏保留组件实例，避免清空源码草稿、撤销记录和批量计算结果。

**痛点**

- 左侧横向面板还包含详情/LCE 区，隐藏图片列表侧需要整体收起该列，并保留其纵向分割器状态。若隐藏时卸载图片列表或源码组件，会丢失组件内部的计算状态或未保存编辑。
- 原比例保存会将超界值钳制到展开边界；横向折叠产生的 0/100 布局必须先过滤，否则恢复值会被覆盖。隐藏的分割器也不能驱动顶部路径栏对齐。

**闭坑**

- 保持两侧 Panel 的 id、order 和组件实例稳定；恢复图标必须位于折叠面板外。校验分别隐藏左右侧、交替隐藏、切换 AE Basic/ToneMap 和恢复后再次拖动的行为。
- 折叠方向为工作区会话状态；比例沿用 AE Basic 的持久化配置和 ToneMap 的会话比例，不能在折叠时将 0/100 写回。

**验证**

- `npm run typecheck`、`npm run build`、`node --test scripts/workspace-persistence.test.mjs`（7 项）、`git diff --check` 通过；PowerShell 解析并核对 16 份 JSON，4 个新增翻译键全部存在。桌面窗口的拖拽、折叠恢复、草稿保持和深浅主题未实测。

### 2026-10-29：多开进程与临时资源隔离

**亮点**

- `src-tauri/src/lib.rs`、`src-tauri/Cargo.toml` 和 `src-tauri/Cargo.lock` 移除正式构建的单实例插件，重复启动时创建独立进程。
- `src-tauri/src/config/state_file.rs` 使用进程 ID、递增序号和 `create_new` 创建独立状态临时文件，再原子替换配置；`image_scan/mod.rs` 和 `commands/text_cmds.rs` 按进程隔离图片缓存与源码草稿。`.gitignore` 与 `.taurignore` 同步排除新临时文件。
- `src-tauri/tests/multi_instance.rs` 通过两个子进程并发保存配置、为同一源文件写入不同草稿和生成预览，检查内存状态独立、配置完整与缓存清理隔离。

**痛点**

- 原单实例插件仅在正式构建启用，导致开发环境可多开而安装包不可多开。移除插件后，原共用 `state.toml.tmp` 会被其他进程截断或移动，共用缩略图目录会被其他进程切换目录时删除，同名源码草稿会互相覆盖。
- 持久化仍使用共用 `state.toml` 的完整快照，最后完成的保存决定重启后的状态；不会在运行中的实例间同步配置。全局快捷键遇到已注册组合时沿用原有跳过逻辑。

**闭坑**

- 调整启动生命周期时同时检查正式与开发构建；临时资源必须检查是否跨进程共享。状态临时文件的命名调整须同步更新 Git 忽略和 Tauri 监听排除。
- 多开回归运行 `src-tauri/tests/multi_instance.rs`；托盘退出或重启应只作用于当前进程，不能扫描或终止其他 LUXE 进程。

**验证**

- `cargo check --locked --manifest-path src-tauri/Cargo.toml`、`npm run typecheck`、`npm run rust:test`、`git diff --check` 通过。Rust 全量回归包含双子进程并发保存、草稿隔离和预览缓存隔离；未在实际桌面窗口中验收双实例启动、托盘与快捷键交互。

### 2026-10-29：Apply 后保留热力图已选图片位置

**亮点**

- `src/views/mtk/isp6s/TablePane/TablePane.tsx` 用 `positionedHeatmapSelectionRef` 记录已经定位过的热力图选择；新命中集合仍定位首张，图片切换后 Apply 更新表格行时保留当前位置。

**痛点**

- 原定位 effect 同时依赖 `selectedHeatmapPaths` 和 `sortedRows`。Apply 重算分类使 `sortedRows` 引用变化，旧 effect 把列表重新滚到首张命中图片，即使命中集合与当前图片均未变化。

**闭坑**

- 修改图片表格的排序、分类或计算刷新时，检查滚动 effect 是否只在用户选择发生变化时定位；命中目标暂不在 `sortedRows` 时，保留稍后定位的机会。

**验证**

- `npm run typecheck` 通过；`git diff --check` 通过。未在 Tauri 窗口实测热力图命中、左右切换及 Apply 的完整鼠标流程。

### 2026-10-23：本地状态文档统一归档

**亮点**

- 将 `src-tauri/resources/README.md` 移至 `docs/config/LOCAL_STATE.md`，并更新 `README.md` 与 `docs/README.md` 的链接；实际 `state.toml` 路径不变。

**痛点**

- 原文中的“本目录”依赖文档与状态文件同目录；迁移后已改成明确的 `src-tauri/resources/state.toml`，避免误以为状态文件也迁入 `docs/`。

**闭坑**

- 移动专题文档时检查仓库内引用和相对路径；`src-tauri/tauri.conf.json` 的资源清单未包含此 Markdown 文件，无需更改打包配置。

**验证**

- `rg` 检查文档引用与打包资源清单，`Test-Path` 确认新文件存在且旧文件已移除，`git diff --check` 通过。未运行应用交互测试，因本次仅移动维护文档。

### 2026-10-23：DP 路径保存被小数分栏比例阻断

**亮点**

- `src-tauri/src/config/state_schema.rs` 将 MTK 的 `inner_splitter`、`outer_splitter` 定义为小数比例，并兼容旧 `state.toml` 中的整数比例。
- `src-tauri/src/config/state_file.rs` 验证一次 MTK 状态补丁同时包含小数比例与 DP 工具路径时，落盘和重读都保留原值。

**痛点**

- 拖入 DP 快捷方式后，前端成功解析并显示目标 `.exe` 路径；随后保存整个 `mtk` 状态时，分栏拖动产生的 `32.2005007422` 被 Rust 的 `Vec<u32>` 拒绝，导致同一补丁里的 `debug_parser_path` 也未写入。此前只测试整数比例，未覆盖真实拖拽值。

**闭坑**

- 持久化对象的每个字段都必须能接收 UI 实际产生的数值类型；修改 `Mtk` 字段时同时覆盖旧 TOML、JSON 补丁和磁盘重读。运行中的旧 Tauri 可执行文件须重新编译并重启才会使用新的 Rust 契约。

**验证**

- `cargo test --manifest-path src-tauri/Cargo.toml --lib`（13 项通过、1 项忽略）、`npm run typecheck`、`node --test scripts/workspace-persistence.test.mjs`（7 项）和 `git diff --check` 通过。
- `npm run rust:test` 因运行中的 `target/debug/luxe-tauri.exe` 被占用，Cargo 无法替换文件而未完成；桌面窗口关闭重启的人工验收尚未执行。

### 2026-10-23：DP 解析工具路径未恢复

**亮点**

- `src/views/mtk/debugParserPath.ts` 统一 DP 工具的 `.exe` 检查；选择、拖入、启动校验和 EXIF 入口都使用同一规则，允许重命名的工具文件。
- `src/views/mtk/MtkView.tsx` 选择 DP 路径后显式提交 MTK 状态并等待 `flushStateNow()`，确保同一路径重试也会落盘；失败时展示错误详情。

**痛点**

- 原界面在调用保存逻辑前要求文件名恰好为 `DebugParser.exe`，后端实际只检查路径为文件；重命名的工具会被前端拒绝，无法写入状态。此前路径保存失败只写控制台，界面仍可能显示未落盘的路径。本机开发态 `state.toml` 中 DP 字段缺失，历史路径无法凭空恢复。

**闭坑**

- DP 文件名规则须与 `src-tauri/src/image_scan/mod.rs` 的执行条件一致；新路径应在关闭前完成持久化，旧状态没有 DP 字段时需重新选择一次。

**验证**

- `npm run typecheck`、`npm run build`、`node --test scripts/workspace-persistence.test.mjs`（7 项）和 `cargo test --manifest-path src-tauri/Cargo.toml --lib`（11 项通过、1 项忽略）通过。
- `cargo test --manifest-path src-tauri/Cargo.toml --test workspace_persistence` 因运行中的开发版占用 `target/debug/luxe-tauri.exe` 无法编译；Tauri 窗口中重新选择 DP 工具并关闭重启的人工验收未执行。

### 2026-10-23：MTK 工作区路径重启恢复

**亮点**

- `src/stores/mtkStore.ts` 在启动时一次性恢复 AE/Tone 参数路径和 DP 工具路径；图片目录进入扫描状态即写入 `mtk.image_workspaces`，同一目录重试保留已选图片。
- `src/views/mtk/MtkView.tsx` 按参数文件键分别校验并解析所有已保存路径，手动选择 AE/Tone 或 DP 文件时立即保存路径；路径暂时不可用时保留状态以供下次重试。启动恢复只校验 DP 工具，不自动执行它。

**痛点**

- 旧实现只有扫描出图片、解析成功后才持久化路径，关闭时尚在扫描或解析会丢失本次选择；参数文件恢复只处理当前标签，单一请求序号会让切换标签取消其他文件的恢复。
- 当前本机 `state.toml` 已包含存在的 AE/Tone 文件路径，但图片目录和所选图片当前不可访问；DP 路径未出现在该状态文件中，无法从不存在的记录恢复其具体路径。

**闭坑**

- 重启恢复不能在文件暂时不可访问时清除已保存路径；参数文件使用每个 `ISP|tab` 独立请求序号，异步结果应在路径被替换或页面卸载后失效。React effect 重新挂载时须清空恢复去重记录，否则新一轮解析会被跳过。
- 图片扫描失败须保留目录；同目录重试不得覆盖已保存的图片选择。校验 `scripts/workspace-persistence.test.mjs` 和实际桌面重启行为。

**验证**

- `npm run typecheck`、`node --test scripts/workspace-persistence.test.mjs` 通过；本机状态文件仅检查字段是否存在及路径可达性，未公开具体路径。
- Tauri 窗口关闭、重新启动和真实图片目录导入尚未人工验收。

### 2026-10-23：v0.2.8 发布准备与主页版本说明清理

**亮点**

- `src/views/HomeView.tsx` 移除主页更新卡片的内嵌“版本说明”，保留更新日志和近期更新入口。
- `src-tauri/tauri.conf.json` 作为唯一版本入口，同步 npm/Cargo 元数据；`src/data/changelog.json` 顶部新增 v0.2.8 记录，供应用内日志与 Release 说明共用。

**痛点**

- 运行中的 `src-tauri/target/debug/luxe-tauri.exe` 阻止完整 `npm run rust:test` 替换可执行文件，报 Windows 拒绝访问。
- 当前环境没有 `gh` 命令；正式安装包和 Release 依赖推送版本 tag 后的 GitHub Actions 工作流。
- 首次 v0.2.8 工作流在 `Test Rust` 失败；`src-tauri/tests/image_column_mapping.rs` 仍假设合并字段列表以 `FdMinCWR/B2D/B2M` 结尾，而当前 TOML 已按空景、人像分组。

**闭坑**

- 发版前核对 `npm run version:check`、变更日志首条版本和 `vX.Y.Z` tag 一致；推送后检查 CI、签名安装包和 `latest.json`，不要把 tag 推送当成 Release 已发布。
- 本地完整 Rust 测试需要先关闭占用 debug exe 的应用；CI 在独立环境重新运行。
- 映射顺序断言应检查 `image_table.scene` 的相邻 `B2D/B2M`，避免把两个分组的合并顺序误当作配置顺序。

**验证**

- `npm run version:check`、`npm run release:test`（27 项）、`npm run build`、列设置测试（7 项）、`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib`（11 项通过、1 项忽略）、`git diff --check` 均通过。
- `npm run rust:test` 因 debug exe 被占用而未完成；改用独立 `CARGO_TARGET_DIR` 运行完整 `cargo test --locked --manifest-path src-tauri/Cargo.toml`，修正断言后通过。
- GitHub Actions `Publish Windows release`（run 39902412756）通过；公开的 v0.2.8 Release 包含 NSIS、`.sig`、MSI、`latest.json` 和 `SHA256SUMS.txt`，清单版本为 0.2.8 且包含安装包代理地址与签名。
- Tauri 主页交互和安装升级尚未人工验收。

### 2026-10-23：列设置颜色阈值归入第七条

**亮点**

- `ColumnSettingsWindow.tsx` 将 `∆CWR`、`ΔEV`、`AEGain(new)` 三个共用阈值依次放入颜色规则；`columnSettings.css` 固定输入宽度、左对齐数字，并在右侧排列 Fluent 上下按钮。
- `imageTableColumnSettings.ts` 的 `stepThresholdDraft` 根据当前小数位数调整末位，保留显示精度；16 份翻译资源补齐按钮与无效输入提示。

**痛点**

- 原生数字输入框的步长与用户输入精度无关；旧资源未定义无效阈值提示键，输入错误时会显示键名。

**闭坑**

- 修改阈值输入时核对 `validThreshold` 与 `stepThresholdDraft` 接受相同的非负十进制格式，并检查零值减法及小数进位。
- Tauri 独立窗口中的实际排版和按钮交互仍需人工检查。

**验证**

- `npm run typecheck`、`npm run build`、`node --test src/views/mtk/isp6s/TablePane/imageTableColumnSettings.test.mjs` 通过；16 份翻译 JSON 已解析并检查相关 key。
- 未在 Tauri 独立窗口中人工验收。

### 2026-10-23：列设置规则面板分条排版

**亮点**

- `ColumnSettingsWindow.tsx` 将“添加与修改规则”逐条显示；`columnSettings.css` 为每条规则添加编号和语义令牌分隔线，技术字段、公式和数字使用等宽字体与浅色底。
- `zh_CN.json`、`zh_TW.json`、`en_US.json` 保留原有翻译 key，缩短对应说明；其他语言仍通过现有英文文案显示。

**痛点**

- 原面板只有段间空白，长公式与中文说明混排时不易扫描。翻译资源完整 key 集合已有差异：14 份语言文件缺少关闭窗口相关的 10 个 key，与本次规则面板无关。

**闭坑**

- 修改规则面板时检查 Tone 隐藏 AE 专属条目、深浅主题令牌、长公式换行，以及 16 份资源中的面板 key。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check`：通过。
- 16 份翻译 JSON 均可解析；完整 key 集合检查发现上述既有差异。
- Tauri 独立窗口中的视觉布局、主题和滚动交互：未验证。

### 2026-10-23：图片表格渲染错误修复

**亮点**

- `imageTableColumnSettings.ts` 的 `collectImageTableCustomColumns()` 只读取 `all`、`face`、`normal` 的自定义列；`TablePane.tsx` 使用该入口生成表格列。

**痛点**

- 模式级 `color_thresholds` 加入后，`Object.values(modeSettings)` 不再只包含列配置。旧代码读取阈值对象的 `.custom` 得到 `undefined`，后续访问 `.source` 使图片表格直接渲染失败。

**闭坑**

- 扩展 `ImageTableModeColumns` 时，检查所有整体遍历模式对象的代码；只遍历 `all`、`face`、`normal` 列配置。运行 `imageTableColumnSettings.test.mjs` 中的模式级元数据回归测试。

**验证**

- `node --test src/views/mtk/isp6s/TablePane/imageTableColumnSettings.test.mjs`：6 项通过。
- `npm run typecheck`、`npm run build`、`git diff --check`：通过。
- Tauri 窗口中点击图片表格并确认渲染：未验证。

### 2026-10-23：规则简化与图片表格阈值统一

**亮点**

- `.codex/rules/01-人设与开发准则.md` 至 `.codex/rules/08-数据库与状态管理规范.md` 保留断言、示例和违规特征，并将长句改为编号清晰、可直接检查的规则。
- `ImageTableModeColumns.color_thresholds` 作为每种表格模式的一份共享配置；`All`、`Face`、`Normal` 共用，Tone 继续读取 `All`。

**痛点**

- 原实现把 `color_thresholds` 放在三个 scope 下，与确认的共享阈值要求不一致；旧 Node 测试也仍按每个 tab 分别断言。
- `cargo test` 未完成：正在运行的 `src-tauri/target/debug/luxe-tauri.exe` 占用文件，导致 Rust 构建无法替换可执行文件。

**闭坑**

- 修改阈值字段时同步检查 `src/types/ipc.ts`、`imageTableColumnSettings.ts`、`ColumnSettingsWindow.tsx`、`TablePane.tsx` 和 `src-tauri/src/config/state_schema.rs`。
- 规则检查必须确认 `All / Face / Normal` 不各自保存阈值，Tone 只读取 `All`。

**验证**

- `npm run typecheck`：通过。
- `npm run build`：通过。
- `node --test src/views/mtk/isp6s/TablePane/imageTableColumnSettings.test.mjs`：5 项通过。
- `git diff --check`：通过。
- `cargo test --manifest-path src-tauri/Cargo.toml state_schema`：未通过，原因是运行中的 `luxe-tauri.exe` 文件占用；之后 `cargo test --manifest-path src-tauri/Cargo.toml --lib` 通过，11 项通过、1 项忽略。
- Tauri 窗口中的阈值编辑、筛选恢复和重启恢复：未验证。

### 2026-10-22：AEGain 成对公式与新值局部着色

**亮点**

- `imageTableCustomColumns.ts` 定义 AEGain(new) 的标准来源 `=FLinkTar_old / BackTar_old(FLinkTar_new / BackTar_new)`；`ColumnSettingsWindow.tsx` 在 All、Face 中显示该来源，并允许行内保存识别。
- `TablePane.tsx` 对标准来源保持 `旧比值(新比值)` 的两位小数显示；`imageTableMetrics.ts` 分离两段显示值，只对括号内的新值按 `新值 - 旧值`、±0.05 阈值应用正红负蓝，括号和旧值继承默认文字色。

**痛点**

- 通用四则运算解析器会将 `BackTar_old(...)` 误当成函数调用；成对显示公式须仅在内置 `aeGain` 列按明确约定识别，并在表格渲染的来源覆盖分支复用现有目标比值。
- AEGain(new) 的自定义来源若只返回单个数值，则不存在括号内新值，不能应用成对差值着色。

**闭坑**

- 修改 AEGain(new) 来源时同步核对 All、Face 默认来源、保存识别、`imageColumnSourceKeys()`、来源覆盖渲染和列设置帮助文案；运行 `imageTableCustomColumns.test.mjs`。
- 修改配色时运行 `imageTableMetrics.test.mjs`，核对正负 ±0.05 的等号边界及缺值回退。

**验证**

- `npm run typecheck`、`npm run build`、24 项表格相关 Node 测试、16 份翻译 JSON 校验：通过。
- 未验证：Tauri 窗口中公式编辑与新值局部着色的人工验收。

### 2026-10-22：AEGain 差值着色与 HS Middle Corr_B2M

**亮点**

- `imageTableMetrics.ts` 从 AEGain(new) 已显示的 `旧值(新值)` 提取差值，并消除两位小数相减的浮点边界误差；着色范围后来调整为仅括号内新值，见上方记录。
- `ChartMapMode.tsx` 使用 `AE_TAG_DRV6_CORR_B2M` 统一驱动 HS Middle Area 当前坐标、插值、热力图坐标及目标计算，坐标标签同步为 `Corr_B2M`。

**痛点**

- 只修改 HS 卡片取值仍会让表格计算器缺少新字段；`TablePane.tsx` 的 `FACE_LINK_TARGET_IMAGE_KEYS` 是图片 TOML 批量加载白名单，须同时加入 `AE_TAG_DRV6_CORR_B2M`。
- `AE_TAG_DRV6_B2M` 仍属于原图片列表映射列，不应因 HS Middle Area 换源而删除。

**闭坑**

- 修改 AEGain(new) 阈值时核对两位显示值的 `新值 - 旧值`、±0.05 等号边界、缺值状态及自定义来源分支；运行 `imageTableMetrics.test.mjs`。
- 修改 HS Middle Area 坐标键时同时检查 `ChartMapMode.tsx` 的卡片、热力图和 `loadFaceLinkTargetCalculator()`，以及 `TablePane.tsx` 的 TOML 字段白名单。

**验证**

- `npm run typecheck`、`npm run build`、23 项表格相关 Node 测试、16 份翻译 JSON 校验：通过。
- 未验证：Tauri 窗口中 AEGain(new) 实际着色与 HS Middle Area 图表坐标的人工验收。

### 2026-10-22：列来源识别与 ΔEV 三段显示

**亮点**

- `ColumnEditHistoryInput.tsx` 的历史按钮使用 Fluent `Input.contentAfter`，悬浮、按下和焦点背景沿用 `columnSettings.css` 的语义化主题令牌。
- `columnEditHistory.ts` 用模式、标签页、列 ID、编辑字段组合成存储键；列标题和来源的历史及收藏互不串用。
- `imageTableCustomColumns.ts` 在行内保存时检查公式语法、函数和字段名；`ColumnSettingsWindow.tsx` 显示识别结果，语法失败时恢复原来源，并在列头问号中说明输入规则。
- `imageTableMetrics.ts` 识别 `log2(CWR_new / CWR_old)`；`TablePane.tsx` 对 ΔEV 依次显示 Normal、BackTar、FLinkTar 三组值，各保留三位并分别按 ±0.005 着色。
- 独立列设置窗口在 `columnSettingsMain.tsx` 中加载当前语言；新增提示键已写入 16 份翻译 JSON，简繁中文提供对应文案，其他语言暂用英文。

**痛点**

- 原来源历史按编辑字段全局共享，无法保证某列的下拉项只属于该列；旧的全局历史无法可靠归属到具体列，因此新键不自动迁移旧记录。
- 仅按映射配置校验字段会误拒绝图片 TOML 中真实存在的自定义字段；未配置字段现在只验证语法并明确提示实际值取决于图片 TOML。
- 独立窗口原本没有初始化 i18n；仅增加翻译键不会生效。窗口其余既有文案仍为中文，非中文语言的新增提示暂用英文。
- `sourceOverride` 会绕开内置差值格式；等价的 ∆CWR 和 ΔEV 公式必须先识别再进入分段渲染，其他覆盖公式仍走普通求值。
- 判断新建列时不能直接比较 `pending?.id === row.custom?.id`：两者同时缺失会得到 `true`，导致仅修改内置列标题也触发来源校验和来源历史记录。

**闭坑**

- 修改公式语法时运行 `imageTableCustomColumns.test.mjs`；修改三段值及阈值时运行 `imageTableMetrics.test.mjs`，核对缺值显示 `-` 和每段独立着色。
- 修改历史键时运行 `columnEditHistory.test.mjs`，核对跨列、跨标签和标签/来源字段隔离。
- 只有点击窗口“完成”才将列设置写入 TOML；行内保存只更新预览。新来源的语法识别不保证每张图片都有该字段值。

**验证**

- `npm run build`、22 项表格相关 Node 测试、16 份 JSON 的 12 个新增翻译键检查、`git diff --check`：通过。
- `npm run tauri:dev`：复用已有 Vite，Rust 开发构建完成并启动应用进程。
- 未验证：桌面窗口中实际悬浮、下拉定位、问号面板和行内保存交互的人工验收。

### 2026-10-22：AE Basic 表格列设置与差值标识

**亮点**

- `TablePane.tsx` 根据缩略图列当前显示的 All、Face、Normal 状态打开对应设置标签；已有设置窗口通过 `COLUMN_SETTINGS_SCOPE_EVENT` 切换标签，新窗口通过 URL 的 `scope` 初始化。
- `imageTableMetrics.ts` 统一 ΔEV 的三位带符号格式与两列的正负阈值；混合列表逐行选择人像或空景 CWR 计算 ΔEV。
- `ColumnEditHistoryInput.tsx` 提供与 EXIF 搜索框相近的历史、收藏和移除操作；`columnEditHistory.ts` 将列名和关键字/公式历史分别保存在 localStorage。

**痛点**

- 缩略图标题显示 All 时，内部列范围在“空景 + 未识别图片”条件下可能是 Normal；设置窗口初始化应使用用户看到的缩略图状态。
- 之前 ΔEV 始终使用人像 CWR，空景行没有取 CWR(Normal)；∆CWR 的颜色曾按绝对值大于 2 统一标红。
- 列设置中改写内置差值列的公式会走 `sourceOverride` 分支；该分支也要解析数值并应用同一格式与阈值颜色。
- 下拉层若挂在 `document.body`，会失去独立窗口 `FluentProvider` 上的主题变量；下拉层需挂在 `column-settings-theme-root` 内。

**闭坑**

- 修改缩略图分类或筛选时，核对 `columnScopeForThumbnail()` 与已有窗口的标签切换事件。
- 改动差值公式时运行 `imageTableMetrics.test.mjs`，检查 ±0.005、±5 的边界以及混合列表逐行取值。
- 历史项只在保存编辑后记录实际改动；收藏、移除和独立字段持久化由 `columnEditHistory.test.mjs` 核对。

**验证**

- `npm run build`、`git diff --check`、表格列设置与历史相关 Node 测试：通过。
- `npm run tauri:dev`：复用现有 Vite 服务，Rust 开发构建完成并启动 `target/debug/luxe-tauri.exe`。
- 未验证：在桌面窗口中手动点击 All/Face/Normal、编辑历史下拉框和深浅主题视觉效果。

### 2026-10-22：Tauri 开发端口复用

**亮点**

- `src-tauri/tauri.conf.json` 的 `beforeDevCommand` 改由 `scripts/start-tauri-vite.mjs` 启动：端口 1420 空闲时启动 Vite，已有本项目 Vite 时复用，其他服务占用时报明原因。
- `scripts/start-tauri-vite.test.mjs` 用本地 HTTP 服务验证空闲、复用和冲突分支。

**痛点**

- Vite `strictPort: true` 与 Tauri `devUrl` 都锁定 1420；已有开发服务时重复执行 `npm run dev` 会报 `Port 1420 is already in use`。
- Vite 返回的入口路径可能带 `?t=` 时间戳；按原始 `index.html` 的完整脚本标签匹配会误判已有开发服务。

**闭坑**

- 调整开发端口时同时核对 `vite.config.ts` 的 `server.port`、`src-tauri/tauri.conf.json` 的 `devUrl` 和 `scripts/start-tauri-vite.mjs` 的探测地址。
- 验证服务复用时检查 Vite 实际返回的 HTML；不要只依据 `index.html` 源文件断言。

**验证**

- `node --test scripts/start-tauri-vite.test.mjs`：3 项通过；`npm run typecheck`、`git diff --check`：通过。
- 已有本项目 Vite 占用 1420 时，`npm run tauri:dev` 输出“复用现有开发服务器”，Rust 开发构建完成并运行 `target/debug/luxe-tauri.exe`。
- 未验证：端口空闲时的完整 Tauri 窗口启动；未手动验收窗口交互。

### 2026-10-22：独立表格列设置窗口

**亮点**

- 表格列设置使用独立 Tauri 窗口。打开入口在 src/views/mtk/isp6s/TablePane/TablePane.tsx，窗口组件在同目录的 ColumnSettingsWindow.tsx。
- 窗口位置基于当前显示器计算，定位逻辑在 columnSettingsPlacement.ts。
- isp6s 与 tone 的列设置写入 image_table_columns 不同分支；isp6s 的 All、Face、Normal 列状态独立保存。
- 表头和数据行共用 .column-settings-grid；控制列统一居中，减少滚动条出现后的列中心偏移。

**痛点**

- 表头位于滚动容器外、列表另有右侧内边距时，滚动条会使表头与数据列横向错位。
- ToneMap 只使用 all scope，复用带 Face、Normal 标签的窗口会暴露不适用的设置。
- 若关闭窗口前未等待 flushStateNow()，最近修改存在尚未落盘的风险；此处是由保存流程识别的风险，不代表已复现数据丢失。

**闭坑**

- 修改列布局时同时检查表头、数据行、滚动条和边框宽度。
- mode=tone 时隐藏 All、Face、Normal 标签，但仍读取和保存 tone.all。
- 等待 saveImageTableMode() 和 flushStateNow() 完成后再关闭窗口。

**验证**

- 对应改动曾通过 npm run typecheck、npm run build、git diff --check；未在本次文档改动中重新执行 Tauri 窗口验收。

### 2026-10-22：更新链路与 Star 构建

**亮点**

- src-tauri/tauri.conf.json 的更新端点和 scripts/prepare-release.mjs 生成的安装包地址使用 gh-proxy.com。
- .github/workflows/star-release.yml 限制仓库所有者的 Star 事件触发发布，并处理已签名更新资产。

**痛点**

- latest.json、NSIS 包、签名文件与 Release 资产必须一致；只改客户端端点不能修复清单里的安装包地址。
- Star 是公开事件，发布权限和签名密钥不能暴露给任意触发者。

**闭坑**

- 更新改动核对 src/services/updateCheck.ts、src-tauri/tauri.conf.json、scripts/prepare-release.mjs 和发布工作流。
- 修改清单生成逻辑后运行 npm run release:test，并确认签名文件存在。

**验证**

- 本次只核对代码和现有测试入口；未重新运行发布测试或执行真实安装升级。

### 2026-10-22：图片与解析性能边界

**亮点**

- 前端统一通过 src/ipc/memory.ts 的 trimMemory() 触发清理；Rust 回收入口位于 src-tauri/src/memory_trim.rs。
- 图片列表和字段缓存已有预算；异步请求需隔离过期结果。

**痛点**

- 任务管理器的应用汇总值不能区分 Tauri 宿主、WebView2 browser、renderer 和 GPU 进程。
- 虚拟列表不能修复 React 渲染反馈循环，须先定位持续提交、布局或绘制的来源。

**闭坑**

- 新增缓存说明容量、淘汰条件和清理入口；卸载时释放 Blob URL、Canvas 与观察器。
- 性能结论使用相同构建模式和数据集的分进程采样，参照 docs/performance/MEMORY_RECOVERY.md。

**验证**

- 本次为既有维护约定的归档；未进行新的性能采样。

### 2026-10-22：项目规范接入

**亮点**

- 根目录 AGENTS.md 作为后续修改的统一入口，按改动范围指向 .codex/rules/ 的八份规则。
- 本账本记录实现亮点、实际痛点与闭坑条件，docs/README.md 提供固定索引。

**痛点**

- 原 AGENTS.md 只有项目概况与通用约定，未将具体规则文件映射到改动类型，也没有持续记录可复用经验的位置。
- 规则中的版本号会随依赖升级过期，需要同时核对 package-lock.json、Cargo.lock 和规范文档。

**闭坑**

- 修改代码前先读 AGENTS.md 和相关规则；若断言与代码冲突，在同一改动中核对并修正规则。
- 只记录实际发生的行为和验证结果；未实测的窗口或性能行为必须明确标注。

**验证**

- 已检查规则文件存在、AGENTS.md 与 docs/README.md 的指向；运行 git diff --check 通过。

### 2026-10-22：表格列置顶与实时预览

**亮点**

- src/views/mtk/isp6s/TablePane/ColumnSettingsWindow.tsx 用 Fluent Pin 图标标识置顶状态；新置顶列追加到已置顶列之后，拖拽调整分组内顺序。
- image_table_columns 的每个 scope 新增 pinned 列表，Rust 以 serde 默认值兼容旧 TOML；主表格固定 idx、缩略图和文件名列仍保留在左侧。
- 设置窗口通过预览事件即时更新主表格；关闭未保存窗口时从已落盘配置恢复，完成后再关闭窗口。

**痛点**

- 前端热更新不会重建正在运行的 Tauri 宿主。当前源码已注册 save_image_table_mode，但旧宿主仍会返回 Command not found；本地运行的 luxe-tauri.exe 也会锁住完整 Rust 测试要替换的可执行文件。
- 使用旧宿主的通用 save_state_section 命令作回退有静默丢失新 pinned 字段的风险，因此保存失败应提示完整重启开发应用。

**闭坑**

- 新增 Tauri 命令或 capability 后，必须完全退出并重新运行 npm run tauri:dev；只刷新 WebView 不足以更新 Rust 命令。
- 预览、保存、取消需使用不同事件；未保存关闭恢复 TOML，已保存关闭保留主表格状态。
- 置顶排序只作用于可调整业务列，不得将列移到 idx、缩略图和文件名固定列之前。

**验证**

- npm run typecheck、npm run build、Node 列设置测试、npm run release:test 与 cargo test --manifest-path src-tauri/Cargo.toml --lib 已通过。
- 完整 npm run rust:test 因正在运行的 src-tauri/target/debug/luxe-tauri.exe 被系统占用而未通过；未执行 Tauri 窗口人工验收。

### 2026-10-23：标题栏更新预览与进度同步

**亮点**

- `src/data/changelog.json` 继续作为开发者维护版本内容的唯一文件；发布脚本将其写入 `latest.json`，`src/services/updateNotes.ts` 将本地条目或远端说明整理为标题栏预览。
- `src/components/shell/TitleBar.tsx` 的预览可直接调用 `installAvailableUpdate()`；标题栏与 `src/views/HomeView.tsx` 读取同一 `updateStore` 进度，手动检查统一走 `runUpdateCheck()`。

**痛点**

- 旧预览只截取更新说明前四行，按钮会跳转主页；远端新版本的内容不一定存在于已安装包的本地 JSON，需要读取 updater 返回的发布说明。
- 手动重查若在关闭旧 updater 句柄后才标记 `checking`，同时点击两个入口可能发起重复检查。

**闭坑**

- 下一版发布前在 `src/data/changelog.json` 新增对应版本条目，并运行 `npm run release:test`；不得另建标题栏专用说明文件。
- 更新检查先切换共享状态再关闭旧句柄；下载与安装必须继续通过 Tauri updater 执行，不能绕过签名校验。

**验证**

- `npm run typecheck`、`npm run build`、`npm run release:test` 均通过；`git diff --check` 通过。
- `npm run tauri:dev` 启动了 Vite，但 Rust 无法替换被现有 `luxe-tauri.exe` 占用的调试可执行文件，命令以错误码 1 退出；未在真实 Tauri 窗口完成悬浮、按钮焦点和下载进度人工验收，也未执行实际更新安装。

### 2026-10-23：更新记录改为逐条内容

**亮点**

- `src/data/changelog.json` 的 14 个版本、53 条记录改为每条只维护 `type` 和 `content`；`UpdateNoteList` 让标题栏与近期更新弹窗共用类别标签和正文排版。
- `scripts/release-notes.mjs` 直接生成逐条带类别的发布说明，远端更新预览通过 `src/services/updateNotes.ts` 读取；旧版分组发布说明仍可解析。

**痛点**

- 旧格式的 `sections/title/desc` 使一条更新要维护多个标题层级；发布脚本、测试和两个界面都依赖该结构，迁移时必须一起更新。
- 编辑期间近期更新弹窗出现了新的未提交布局改动；保留该布局并接入新列表组件。

**闭坑**

- 新版本在 `changelog.json` 顶部新增版本对象；每条 `items` 只写 `type` 和完整的 `content`，类别限定为新增、优化、修复。
- 修改记录格式时运行 `npm run release:test`，核对 `latest.json` 中每条内容与应用内显示的数据一致。

**验证**

- 已核对迁移前后均为 14 个版本、53 条记录；`npm run typecheck`、`npm run build`、`npm run release:test`、`git diff --check` 均通过。
- 本次未在 Tauri 窗口中人工检查更新弹窗及标题栏预览，也未执行真实安装更新。

### 2026-10-23：近期更新列表与覆盖入口清理

**亮点**

- `src/components/common/UpdateLogDialog.tsx` 按版本展示无卡片列表，复用 `UpdateNoteList` 显示每条记录的类别标签和正文；所有版本在弹窗内直接滚动查看。
- `src/views/HomeView.tsx` 移除“覆盖更新”按钮、确认弹窗与对应处理函数，保留正常的检查和安装入口。

**痛点**

- 旧弹窗按分类嵌套卡片和标题，与逐条维护的 `type`、`content` 数据格式不一致；覆盖更新还维护了独立确认状态。

**闭坑**

- 更新列表与标题栏预览统一使用 `UpdateNoteList`；移除入口时同时删除相关状态、处理函数和确认弹窗，并搜索残留引用。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；`rg` 搜索未发现“覆盖更新”相关代码残留。
- 未在 Tauri 窗口实测弹窗滚动、深浅主题和窄窗口布局。

### 2026-10-23：更新状态分隔与弹窗背景透出

**亮点**

- `src/views/HomeView.tsx` 将检查结果移到独立通栏区域，上下均由主题边框分隔；`src/components/common/UpdateLogDialog.tsx` 将近期更新弹窗宽度限制为 640px。
- `src/styles/globals.css` 降低更新弹窗遮罩不透明度并去掉模糊，打开时仍可辨认后方主界面。

**痛点**

- 原检查结果放在版本信息容器内，无法用通栏边框对齐下方操作区；原遮罩在浅色模式下不透明度为 0.54 且模糊 8px。

**闭坑**

- 需要全宽分隔线时，将状态行放在卡片主行之外；弹窗遮罩使用局部 `.luxe-update-log-backdrop` 样式，避免影响其他对话框。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；未在新构建的 Tauri 窗口中实测弹窗透明度和窄窗口布局。

### 2026-10-23：主页版本号提示

**亮点**

- `src/views/HomeView.tsx` 将“关于”区域的版本号单独以等宽数字样式显示，悬浮和键盘聚焦时提供轻微位移、主题色高亮与 Fluent 提示。
- `src-tauri/resources/translations/` 的 16 份语言资源统一提供含版本号的“当前版本”提示。

**痛点**

- 原版本号与“版本”标签共用一段灰色文字，缺少可辨识的层级和当前版本提示。

**闭坑**

- 数字版本使用 `CURRENT_VERSION` 单一来源；提示文案通过 i18n 插值，不在视图中拼接固定语言字符串。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；16 份翻译 JSON 均可解析且包含插值键。
- 未在新构建的 Tauri 窗口中实测悬浮动画、提示位置及键盘焦点。

### 2026-10-23：开发窗口白屏与单实例启动

**亮点**

- `src-tauri/src/lib.rs` 仅在正式构建启用单实例插件；开发构建再次启动时可以保留新进程及其 Vite 服务。

**痛点**

- 已运行的开发进程仍持有旧 WebView；再次执行 `tauri dev` 时，新进程被单实例插件结束，CLI 随之退出，旧窗口无法从此前的页面加载失败中恢复。
- 现有 `luxe-tauri.exe` 占用调试可执行文件，完整 `npm run rust:test` 无法替换该文件；全仓库 `cargo fmt --check` 报告了大量既有格式差异。

**闭坑**

- 开发白屏先检查 `localhost:1420`、旧 `luxe-tauri.exe` 和 Vite 模块响应；修改 Rust 后先正常关闭旧开发进程，再启动新构建，避免 Windows 文件占用。
- 多个开发实例会访问同一份本地状态，调试完成后关闭多余窗口；正式构建仍保持单实例。

**验证**

- `npm run typecheck`、`npm run build`、`npm run rust:test`、`git diff --check` 通过；Rust 测试有 2 项按原设置忽略。
- `npm run tauri:dev` 已成功编译，Vite 的入口和主页模块均返回 HTTP 200；第二次启动时两个开发实例均保持运行，未被单实例回调退出。未目视核对窗口画面。
- 首次运行 `npm run rust:test` 时旧进程占用 `target/debug/luxe-tauri.exe`；旧进程退出后重跑通过。`cargo fmt --check` 报告既有全仓库格式差异，未执行全仓库格式化。

### 2026-10-23：开发地址 IPv4/IPv6 对齐与白屏排查

**亮点**

- `src-tauri/tauri.conf.json`、`vite.config.ts` 与 `scripts/start-tauri-vite.mjs` 统一使用 `127.0.0.1:1420`；`scripts/start-tauri-vite.test.mjs` 检查三处地址契约。
- `index.html` 在 React 首次渲染前显示加载状态；`src-tauri/src/lib.rs` 在开发窗口持续隐藏时记录当前 URL 并显示窗口，便于定位启动失败。

**痛点**

- 旧配置以 `localhost` 连接，但实测 Vite 只在 `[::1]:1420` 响应，`127.0.0.1:1420` 拒绝连接；此前仅检查 `localhost` 的 HTTP 200，不能证明 WebView2 选择的地址可用。
- WebView2 共享用户数据目录时曾报 `0x800700AA` 资源占用；该错误发生于调试端口实验，不能直接归为原白屏根因。

**闭坑**

- 开发白屏时分别检查 `127.0.0.1:1420`、`[::1]:1420` 与 Tauri 的 `devUrl`，并以同一显式地址配置 Vite 监听和启动探测。
- Rust 侧的开发兜底日志只用于暴露未完成的前端启动；不可将 HTTP 200 或编译通过视为 WebView 画面验收。

**验证**

- `node --test scripts/start-tauri-vite.test.mjs`（4 项通过）、`npm run typecheck`、`npm run build`、`cargo test --manifest-path src-tauri/Cargo.toml --lib`（13 项通过、1 项忽略）及 `git diff --check` 通过；修改后 `http://127.0.0.1:1420` 返回 HTTP 200。
- `npm run tauri:dev` 编译并启动了调试进程；当时未能读取 WebView 画面，后续确认白屏仍存在，根因见下条。

### 2026-10-23：Fluent Tooltip 门户覆盖主界面

**亮点**

- `src/App.tsx` 与 `src/columnSettingsMain.tsx` 的根 `FluentProvider` 设置 `applyStylesToPortals={false}`，让 Tooltip、Dialog 等门户继承主题变量，但不复制根容器的 `h-full` 与背景样式。
- `index.html` 引用现有的 `src/assets/luxe-logo.png` 作为网页图标，消除开发服务器的 `/favicon.ico` 404。

**痛点**

- FluentProvider 默认将根节点完整类名复制到 `body` 下的 `data-portal-node`。版本号 Tooltip 打开时，门户同时获得 `h-full`、白色主题背景和 `z-index: 1000000`，以 796×624 的白色层覆盖了实际已渲染的首页。
- React Router future flag、React DevTools 和 Tauri 热重载 callback 提示均未导致此次白屏；仅凭控制台消息无法定位覆盖层。

**闭坑**

- 根 FluentProvider 使用填满窗口的布局类时，必须检查门户是否继承该类；白屏但无渲染异常时，先对比 `#root.innerText`、`document.elementsFromPoint()` 和 `[data-portal-node]` 的尺寸及背景。
- 不要将开发地址可达或构建通过当作界面可见的证明；需要检查实际 WebView DOM 与覆盖层。

**验证**

- 在现有 Tauri 开发窗口临时采样：修复前 `#root` 已含完整首页内容，Tooltip 门户为 796×624、白色背景且位于最上层；修复后门户为 796×0、透明背景，窗口中心重新命中首页按钮。采样代码与本地监听器已移除。
- `npm run typecheck`、`npm run build` 通过；构建后的 `dist/index.html` 引用了打包后的 PNG 图标。未在全新启动的 Tauri 进程中目视验收。

### 2026-10-24：bcompare 表格铺满与跨 AE/Tone 图片选择同步

**亮点**

- `src/views/mtk/isp6s/ImagePane/ParaCheckMode.tsx` 移除详情页上下内边距，bcompare 卡片顶部改为直角；数据行使用主题背景交替显示，图片 3A 与参数文件列保持同一行色带。
- `src/stores/mtkStore.ts` 增加按工作区的临时图片选中路径；`src/stores/isp6sVisualStore.ts` 提供同步开关。开启时 AE Basic/ToneMap 互相传播选中路径，关闭时各自保留选中项和对应 TOML 数据。
- `src/views/mtk/isp6s/TablePane/TablePane.tsx` 在图片列表标题栏提供链路图标按钮，并通过 `aria-pressed`、标题和禁用链路图标表达当前状态。

**痛点**

- 两个页面原先共用 `imageDir.current` 和 `imageDir.tomlData`，无法在关闭同步后保留两个不同的当前图片；只增加按钮而不拆分工作区选中态会导致页面仍互相覆盖。

**闭坑**

- 共享目录和扫描结果继续复用，当前图片通过 `imageSelection[ISP6S|tab]` 隔离；切换独立选中项时重新读取该图片 TOML，避免右侧参数卡片显示另一页面的数据。
- 同步开关只影响 ISP6S 的 AE Basic/ToneMap，不改变图片目录持久化和现有热力图多选集合。

**验证**

- `npm run typecheck` 通过。
- `node --test src/views/mtk/isp6s/TablePane/*.test.mjs` 通过（27 项）。
- `git diff --check` 通过；未在 Tauri 窗口中手动验收 bcompare 角位、行色带及开关跨页面点击效果。

### 2026-10-24：跨 AE/Tone 图片选中行恢复

**亮点**

- `Isp6sAeVisual.tsx` 以 `imageSelection[ISP6S|tab]` 为选中路径来源；`workspaceSession.ts` 额外记录滚动位置对应的图片路径。进入另一页面时，若同步后的图片与旧滚动位置不匹配，表格定位到新选中行。
- `TablePane.tsx` 在当前图片索引变化后解除旧滚动位置保护，让虚拟列表把新选中行滚入可见区域。

**痛点**

- 原恢复逻辑在页面重挂载时调用 `onPickImage`，将旧 `session.imagePath` 写回共享选中态；即使路径已同步，虚拟列表仍可能恢复旧滚动位置，选中行处于可视区域外。

**闭坑**

- 恢复页面时先匹配工作区选中路径；滚动位置只有在对应同一张图片时才能复用。切换图片目录时同时清除旧滚动路径，避免跨目录定位错误。

**验证**

- `npm run typecheck`、`npm run build`、`node --test src/views/mtk/isp6s/TablePane/*.test.mjs`（27 项）和 `git diff --check` 通过。
- 未在 Tauri 窗口中手动验证跨页面选中、筛选状态和长列表滚动效果。

### 2026-10-24：AE Basic 与 ToneMap 图片列表滚动同步

**亮点**

- `src/views/mtk/isp6s/Isp6sAeVisual.tsx` 在选中图片、开启同步和列表滚动时，把当前表格的纵向与横向位置写入另一工作区的 `workspaceSession`；切页时沿用已有的滚动恢复入口。

**痛点**

- 此前只同步了选中路径，目标页仍使用自己的旧滚动位置；即使目标行已选中，两页看到的列表区域也可能不同。

**闭坑**

- 只在同步开关开启且目标工作区选中同一图片时传播后续滚动；关闭开关后，各页继续维护独立滚动位置。跨页滚动快照同时绑定图片路径和目录，避免复用旧图片的偏移量。

**验证**

- `npm run typecheck`、`npm run build`、`node --test src/views/mtk/isp6s/TablePane/*.test.mjs`（27 项）和 `git diff --check` 通过。
- 未在 Tauri 窗口中手动验证长列表、不同筛选和横向滚动的跨页效果。

### 2026-10-24：bcompare 标题栏与表格边框对齐

**亮点**

- `src/views/mtk/isp6s/ImagePane/ParaCheckMode.tsx` 将 AE.CPP 标题栏改为与 EXIF 搜索栏相同的 `var(--colorNeutralBackground1)`，高度由 36px 调整为 32px；保存按钮改用 Fluent UI 的紧凑图标按钮，保留未保存标记和禁用状态。
- bcompare 表格补齐上、左外沿，右、下外沿继续由单元格边框组成；详情面板在 bcompare 模式下启用底部圆角，子内容以 7px 圆角贴合父面板的 8px 圆角。
- 保存按钮调整为 32×32px，与详情标题栏右侧的隐藏按钮共用 32px 高度和 8px 右侧留白，两者中心落在同一竖线上。

**痛点**

- 原标题栏使用混合品牌色，且保存按钮自绘边框占据较多高度；表格只绘制单元格右、下边线，外沿依赖另一层卡片边框，底部角位与详情面板的直角不一致。
- 紧凑保存按钮原为 28px，隐藏按钮为 32px；即使两栏右侧留白相同，按钮中心仍有 2px 横向偏差。

**闭坑**

- 表格外沿与单元格线分别由表格上/左边框、单元格右/下边框负责；父面板负责最外层圆角与裁切，避免在 bcompare 子卡片重复绘制一圈边框。
- 上下标题栏的图标按钮对齐时，同时核对按钮宽度与容器右侧留白；只比较图标本身的尺寸不足以判断中心是否对齐。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过。
- 保存按钮对齐调整后重新运行 `npm run typecheck`，通过。
- 未在 Tauri 窗口中目视检查深浅主题、保存按钮悬浮态和底部圆角。

### 2026-10-24：ToneMap 独立导入 CA-LTM.cpp

**亮点**

- `IspSelectBar.tsx` 在 ISP6S ToneMap 右侧路径槽选择或拖入 CA-LTM.cpp；AE Basic 的 DP 解析工具入口保持可用。
- `MtkView.tsx` 复用 `cpp_paths` 的独立键 `ISP6S|CA-LTM` 和现有 CPP 解析流程；`ToneChartMapMode.tsx` 根据该文件的解析树分组显示字段。

**痛点**

- CA-LTM 标签此前从 Tone.cpp 中寻找注释，无法读取独立文件；直接复用 Tone.cpp 的源码跳转会使用错误的行号和文件。
- 当前仓库没有 CA-LTM.cpp 样本，无法核对具体参数结构与展示名称。

**闭坑**

- CA-LTM 字段与 Tone.cpp 其他标签的数据分开；独立文件中的字段不提供指向 Tone.cpp 的源码跳转。文件未导入、解析中及解析失败时分别显示状态。
- 新路径仍由现有 `cpp_paths` 持久化，旧 TOML 缺少该键时按未导入处理。

**验证**

- `npm run typecheck` 通过；持久化测试加入独立键。其余构建与测试结果见本次交付说明。
- 未在 Tauri 窗口中手动验证文件选择、拖入、重启恢复和 CA-LTM 参数展示。

### 2026-10-24：源码路径栏显示文件名与 CA-LTM 源码映射

**亮点**

- `ParamMapMode.tsx` 的路径栏在压缩目录后固定显示当前参数文件名，悬浮可查看完整路径。
- `ImagePane.tsx` 以同一套草稿处理逻辑分别维护 Tone.cpp 与 CA-LTM.cpp；ToneMap 的 CA-LTM 标签切换到 CA-LTM.cpp 源码映射，其余标签继续使用 Tone.cpp。
- `ToneChartMapMode.tsx` 的 CA-LTM 参数段和字段恢复源码跳转，跳转目标随标签指向 CA-LTM.cpp。

**痛点**

- 原路径栏只取目录片段，文件名被丢弃；原源码映射始终使用 Tone.cpp，即使 CA-LTM 标签展示了独立文件的解析结果，跳转行号也会落在错误文件。

**闭坑**

- 源码草稿、临时解析文件、撤销重做和保存操作按实际文件隔离；AE Basic 的 bcompare 仍绑定原有 AE.cpp 草稿。
- 跨文件跳转携带目标路径，旧标签的跳转范围不会应用到另一份源码。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过。
- 未在 Tauri 窗口中手动验证窄窗口路径显示、CA-LTM 跳转定位和两个文件的实际保存。

### 2026-10-24：ToneMap LCE 表格与 Ratio LV 表头

**亮点**

- `src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx` 的 Ratio 横轴按 `LV(Base10)` 第一行当前值除以 10 显示；参数草稿修改该行时，表头随显示值更新。
- LCE 的 Ratio、Target、Prob、Strength 和 Face 网格统一使用主题表头、单层表格边线与轻量选中态；Ratio 网格行在与 Cal 并排时填满卡片高度。

**痛点**

- Ratio 横轴先前使用列索引，`30/50/80/120` 错标为 `LV0/LV1/LV2/LV3`；Ratio 外层虽拉伸，内部网格仍为固定高度，底部留下空白。

**闭坑**

- 插值仍使用源码的 `LV(Base10)` 原值与图片 LV 比较，仅表头除以 10；不得把显示单位写回参数或用于插值。
- 表头和数据列共用同一网格；Ratio 只在填充模式下按卡片可用高度分配数据行。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。
- 未在 Tauri 窗口中目视验证不同窗口宽度和深浅主题下的 Ratio 高度与 LV 表头。

### 2026-10-24：ToneMap LCE 卡片与表格对齐 FDTH 样式

**亮点**

- `src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx` 集中定义 LCE 卡片、标题栏和网格配色，沿用 AE Basic FDTH 所用的语义令牌；Target、Prob、Strength、Face 与 Cal 保持一致。
- LCE 网格使用与 FDTH 相同的浅绿轴表头、外框和高亮交叉单元格样式，原有参数编辑、保存、热力图和源码跳转仍由原组件处理。

**痛点**

- LCE 原有表头为中性灰色且边框较轻，与同项目 FDTH 的卡片层级、轴表头和网格外框不一致；深浅主题需要复用现有变量，不能固定截图中的 RGB 色值。

**闭坑**

- 修改 LCE 网格视觉样式时检查 `src/styles/globals.css` 的 `--hs-weight-bv-bg`、`--normal-sheet-palegreen-fg` 和 `--normal-sheet-line`，同时核对浅色和深色主题。
- 保持 Ratio 表头显示值与插值输入分离；网格标题和数据行继续共用一个 CSS Grid，避免横向滚动时错列。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 均通过。
- 尚未在 Tauri 窗口目视检查窄窗口和深浅主题。

### 2026-10-24：LCE 普通选中态不显示黑色描边

**亮点**

- `ToneNumberCell` 仅在开启热力图时对命中单元格显示内阴影边框；普通模式继续通过背景色和文字色标识选中项。

**痛点**

- FDTH 样式同步后，LCE 单元格无条件显示黑色边框，普通模式下视觉过重。

**闭坑**

- 调整 LCE 选中样式时区分 `heat` 是否存在，避免热力图的命中边框泄漏到普通模式。

**验证**

- `npm run typecheck`、`git diff --check` 均通过。
- 未在 Tauri 窗口目视验证两种模式。

### 2026-10-24：笛卡尔热力图命中描边跟随主题

**亮点**

- `ChartMapMode.tsx` 的 Face/Face_FLT 与 HS Area 共用热力图样式、`ToneChartMapMode.tsx` 的 LCE 命中样式统一以 `--colorBrandStroke1` 绘制选中描边，随当前主题变化。

**痛点**

- 命中描边原先使用 `--colorNeutralForeground1`，在浅色主题中接近黑色，压过热力图色阶。

**闭坑**

- 更改笛卡尔热力图选中态时同时核对 `faceBvDrHeatCellStyle` 和 `ToneNumberCell`；LCE 普通模式仍不得显示命中描边。

**验证**

- `npm run typecheck`、`git diff --check` 均通过。
- 未在 Tauri 窗口核对浅色和深色主题下的命中描边。

### 2026-10-24：v0.2.10 发布

**亮点**

- 从 `v0.2.8..HEAD` 的历史提交整理 `src/data/changelog.json` 首条内容，并以 `src-tauri/tauri.conf.json` 为版本源同步 npm 和 Cargo 元数据。
- `v0.2.10` 标签触发 `.github/workflows/release.yml`，由 CI 检查签名、构建 NSIS/MSI、生成 `latest.json` 并发布。

**痛点**

- 本机缺少 `gh` 命令；发布是否完成必须以 GitHub Actions 运行结果及公开 Release 资产为准，不能以标签推送成功代替。

**闭坑**

- 标签前核对 `npm run version:check`、`npm run release:test`、变更日志版本与工作区状态；标签后核对工作流、五个资产及更新清单版本。

**验证**

- `npm run version:check`、`npm run release:test`（27 项）、`npm run build`、`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib`（13 项通过、1 项忽略）和 `git diff --check` 均通过。
- 本机完整 `cargo test --locked --manifest-path src-tauri/Cargo.toml` 因运行中的 `src-tauri/target/debug/luxe-tauri.exe` 被占用而无法替换可执行文件；GitHub Actions 将在独立环境重新运行。
- GitHub Actions `Publish Windows release`（run 40085363348）成功；公开的 `v0.2.10` Release 包含 NSIS、`.sig`、MSI、`latest.json` 和 `SHA256SUMS.txt` 五项资产。
- 发布工作流完成了独立环境的完整 Rust 测试与安装包校验；本机未执行真实安装升级。

### 2026-10-26：LCE 表格居中与源码路径层级

**亮点**

- `ToneChartMapMode.tsx` 的 LCE 数值输入格、行标签和横轴表头统一居中，Ratio、Target、Prob、Strength 和 Face 共用该样式。
- `ParamMapMode.tsx` 的共用源码路径栏移除整栏原生悬浮提示，保留完整路径的无障碍名称；将直接父文件夹加粗，并为路径使用 Cascadia Code/Consolas 等宽字体栈。

**痛点**

- 原路径栏只有一段可截断的目录文字，无法突出最接近文件的文件夹；整栏 `title` 会在鼠标悬浮时遮挡源码区域。

**闭坑**

- 更改源码映射路径栏时检查 AE Basic、ToneMap 和 CA-LTM 共用的 `SourcePathBreadcrumb`，并核对较长路径下父目录与文件名的截断。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 均通过。
- 未在 Tauri 窗口目视核对窄窗口下的路径截断与 LCE 表格对齐。

### 2026-10-26：Face_LCE 补齐 L0 数据行

**亮点**

- `src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx` 将 `Face_LCE` 的行路径扩展为 `[0][0][0][4][0]` 至 `[0][0][0][4][15]`，L0 通过现有字段提取、编辑、保存、热力图和源码跳转链路读取 `.0` 至 `.18` 数值。
- 原 L1 的说明提示继续关联 L1；`src-tauri/tests/tone_cpp_paths.rs` 对可用的真实 TONE.cpp 样本增加 L0 的 19 列断言。

**痛点**

- 原路径列表从 `[4][1]` 开始，导致 L0 被整体遗漏；行名和第一行说明提示均依赖列表索引，增加首行时需要同步调整。

**闭坑**

- 新增 LCE 行时核对路径、行名、说明提示与解析字段数是否一一对应；L0 的 19 个字段仍由同一表格网格显示，不另建数据副本。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 均通过。
- `cargo test --locked --manifest-path src-tauri/Cargo.toml --test tone_cpp_paths` 因运行中的 `src-tauri/target/debug/luxe-tauri.exe` 被占用，在编译阶段报“拒绝访问 (os error 5)”，未执行到测试；没有结束正在运行的程序。
- 项目根目录没有 `TONE.cpp` 样本，无法核验真实 L0 的 19 列数据；未在 Tauri 窗口目视核对表格效果。

### 2026-10-26：Face_LCE L0 独立列结构

**亮点**

- `src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx` 将 L0 单独显示为两组 `LV0、LV2、...、LV16` 与末尾 `rsv`；列值按 `[0][0][0][4][0].0` 至 `.18` 精确匹配，缺失字段不会使后续列错位。
- L0 的热力图按步长为 2 的 LV 列同时映射到两组，`rsv` 始终显示源码值；L1-L15 继续使用原有 LV0-LV18 表格与命中逻辑。Face_LCE 的保存及源码跳转仍覆盖全部行。

**痛点**

- L0 虽有 19 个字段，但字段含义不是连续的 19 个 LV；直接复用普通行表头会错标第二组和 `rsv`。

**闭坑**

- 后续调整 Face_LCE 时分别核对 L0 的 `.0-.8`、`.9-.17`、`.18` 和普通行的 LV0-LV18；保存按钮的脏状态必须包含 L0。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 均通过。
- 项目根目录没有 `TONE.cpp` 样本，未核验真实数值或 Tauri 窗口显示。

### 2026-10-27：Face_FLT EXIF 权重来源与 Cal_FLT 对齐

**亮点**

- `ChartMapMode.tsx` 的 FDSZ_RA 标题栏提供来源切换按钮；EXIF 公式可选图片关键字 `AE_TAG_FLT_FDSZ_RA` 或源码表格的参数插值，选择通过 `isp6s_ae_visual.chart_face_flt_exif_use_parameter_fdsz_ra` 保存。
- `TablePane.tsx` 为所有图片使用同一来源选择重新计算 Face Link Target EXIF 值；切换会更新计算器标识，使列表派生结果及列宽缓存重新计算。`src-tauri/resources/face_table.toml` 的 `Cal_FLT` 改为 `FLT.Link_FACE_CWR`。

**痛点**

- 原 EXIF 权重直接取图片关键字，参数计算权重来自源码表格，两者不同但界面未提供来源选择；若只改当前卡片，图片列表仍会按旧来源计算。

**闭坑**

- 后续调整 FDSZ_RA 时检查当前卡片、`loadFaceLinkTargetCalculator`、列表的批量与可见行计算；仅 EXIF 权重应受来源选择影响，参数插值仍使用源码表格结果。旧 `state.toml` 缺少新字段时默认使用图片关键字。

**验证**

- `npm run typecheck`、`npm run build` 通过；`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib` 通过（15 项通过、1 项忽略），覆盖状态默认值与回读，以及 `Cal_FLT` 公式来源。
- `npm run rust:test` 未通过：集成测试编译遇到 Windows 页文件不足（os error 1455），随后运行中的 `luxe-tauri.exe` 被占用，无法替换（os error 5）；未结束用户程序。
- 16 份语言 JSON 均能解析，新增文案键均存在；未在 Tauri 窗口目视验证按钮与图片列表交互。

### 2026-10-27：Face_LCE L0 与普通行对齐

**亮点**

- `src/views/mtk/isp6s/ImagePane/ToneChartMapMode.tsx` 将 `i4LCEfaceTbL0` 放到跨三行的左侧标签单元格；L0 与 L1-L15 共用 `128px + 19` 列的网格宽度，保留两组 LV 标题与 `rsv` 列。

**痛点**

- L0 原先使用单独的行名条和 19 等分列，下方表格另有 128px 标签列，导致列边界无法对齐。

**闭坑**

- 调整 L0 样式时检查首列宽度、三行合并位置和各组 9/9/1 列排列；字段路径 `[0][0][0][4][0].0` 至 `.18`、LV 命中与插值逻辑不得随布局变更。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 均通过；尚未在 Tauri 窗口目视核对布局。

### 2026-10-27：列设置规则定位与多字段来源

**亮点**

- `ColumnSettingsWindow.tsx` 打开规则详情时将列表滚动容器定位到顶部；规则区补充多个 TOML 字段的显示与计算示例。
- `imageTableCustomColumns.ts` 增加 `=join(字段1, 字段2)` 与 `=list(字段1, 字段2)`：前者用逗号连接，后者额外包裹方括号。字段重复出现时按填写顺序重复显示；16 份语言资源均提供规则说明。

**痛点**

- 规则详情渲染在可滚动列表顶部，滚动到底部再展开时保持原滚动位置，导致详情不在可视区；原有解析器仅处理单字段或数值表达式，无法按原样组合多个字段值。

**闭坑**

- 调整列设置帮助时检查实际滚动容器 `listRef`，并核对新增语法在保存识别、字段预取、表格显示三个入口一致；`join`/`list` 只接受 TOML 字段名，数值计算继续使用原有四则运算公式。

**验证**

- `node --test src/views/mtk/isp6s/TablePane/imageTableCustomColumns.test.mjs`、`npm run typecheck`、`npm run build`、`git diff --check` 通过；16 份语言 JSON 均可解析且包含新键。
- 未在 Tauri 窗口手动核对滚动与规则展示。

### 2026-10-27：列设置 join 自定义分隔符

**亮点**

- `imageTableCustomColumns.ts` 的 `join` 可把带引号的文字当作分隔内容，例如 `=join(A, "-", B)` 显示 `值A-值B`，`=join(A, "|", B)` 显示 `值A|值B`；无文字参数的旧规则继续用逗号加空格连接。字段预取只提取 TOML 字段名，不把分隔文字当字段。

**痛点**

- 原解析器只识别标识符、数字和算术符号，带引号的分隔符在保存校验阶段就会被拒绝；只改显示逻辑无法使规则生效。

**闭坑**

- 新增列公式语法时同步检查保存识别、字段预取和表格显示；`list` 仍只接受 TOML 字段，`join` 使用引号文字时按原样连接，无引号文字时沿用默认逗号分隔。

**验证**

- `node --test src/views/mtk/isp6s/TablePane/imageTableCustomColumns.test.mjs` 7 项通过，`npm run typecheck` 通过；16 份语言 JSON 可解析且包含更新的规则说明。未在 Tauri 窗口目视核对。

### 2026-10-27：列设置支持嵌套拼接

**亮点**

- `imageTableCustomColumns.ts` 使用同一递归解析结果完成保存校验、字段提取和显示，支持 `=list(join(Normal_old,"|",Normal_new),BackTar_new,FLinkTar_new)`；字段别名继续由 `TablePane.tsx` 的 `imageTableFormulaAlias` 解析。

**痛点**

- 先前 `join`/`list` 只接受直接字段或文字参数，外层 `list` 遇到内层 `join(...)` 即拒绝保存；即使单独放行校验，字段预取与显示也会遗漏嵌套字段。

**闭坑**

- 调整复合规则时同步验证嵌套的保存识别、字段预取、未知字段提示和显示结果；`list` 仍不接受直接文字参数，算术表达式仍走原有数值公式解析。

**验证**

- `node --test src/views/mtk/isp6s/TablePane/imageTableCustomColumns.test.mjs` 8 项、`npm run typecheck`、`npm run build` 和 `git diff --check` 均通过；16 份语言 JSON 可解析且包含嵌套示例。
- 尚未在 Tauri 窗口目视验证。

### 2026-10-27：列设置帮助文案精简

**亮点**

- `ColumnSettingsWindow.tsx` 将 `ΔCWR` 与 `ΔEV` 的说明合为第 4 条，帮助区从 9 条缩为 8 条；16 份语言资源同步缩短字段、拼接、别名和保存说明。

**痛点**

- 新增 `join/list` 示例后，第 3 条过长；`ΔCWR` 和 `ΔEV` 分占两条，重复解释同一组 `Normal|BackTar|FLinkTar` 顺序。

**闭坑**

- 精简规则时保留默认逗号、自定义分隔符、嵌套写法、旧新值别名及差值精度等行为要点；删除展示项时同时清理 16 份资源中的旧键。

**验证**

- `npm run typecheck`、`npm run build` 通过；16 份语言 JSON 均可解析，合并规则包含 `log2`，旧 `column_source_help_ev` 键无剩余引用。未在 Tauri 窗口目视核对帮助区排版。

### 2026-10-27：首次解析后刷新图片详情数据

**亮点**

- `Isp6sAeVisual.tsx` 在解析完成并重扫图片目录后，将当前图片新生成的 TOML 数据同步到详情面板与会话缓存；配对的 AE Basic/ToneMap 页面清除旧会话缓存，并在目录条目更新时重新读取。

**痛点**

- 初次导入时同名 TOML 不存在，`selectedTomlData` 首次读取失败后保持空对象。解析完成虽更新了共享 `imageDir.tomlData`，Normal、Face、LCE、bcompare 仍读取独立的 `selectedTomlData`；原 effect 只监听图片和目录路径，路径未变时不会重读。EXIF 标签自行按路径加载文件，因此切换过去能看到数据。

**闭坑**

- 生成或重写同路径 TOML 后，同时更新详情数据、失效配对页面缓存并隔离解析前的异步读取；读取失败时不得把空结果永久缓存。目录切换后不得提交旧目录的解析结果。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。未在 Tauri 窗口用真实 DP 解析工具及图片目录复现并目视核对全部详情标签。

### 2026-10-27：热力图命中边框与图片列表列分隔线

**亮点**

- `ChartMapMode.tsx` 与 `ToneChartMapMode.tsx` 的笛卡尔热力图命中项统一使用 1px 主题色内描边；`TablePane.tsx` 在图片列表选中行使用 1px 主题混合色列分隔线，保持原有选中行外框。

**痛点**

- Face BV/DR、HS Area 与 Tone LCE 的热力图命中边框原为 2px；FaceProb、FDSZ_RA、FDDR_RA、base_exp_tbl 开启热力图时只有命中配色。图片列表选中行仍用中性色列线，选中背景降低了竖线对比度。

**闭坑**

- 新增笛卡尔热力图表格时同时检查参数值和命中数两种显示状态；命中描边只在热力图开启时出现，并使用主题色令牌。图片列表列分隔线只增强当前选中行，不能改变普通行和选中外框。

**验证**

- `npm run typecheck` 和 `git diff --check` 通过。未在 Tauri 窗口目视核对不同主题下的线条对比度。

### 2026-10-27：图片列表悬浮预览适配图片比例

**亮点**

- `TablePane.tsx` 的悬浮预览使用全局深浅主题背景令牌，预览框随图片原始比例收紧，并限制最大宽高与屏幕边界。

**痛点**

- 预览通过 Portal 挂在 `document.body`，`App.tsx` 禁用了 Fluent 令牌向 Portal 透传；原背景 `--colorNeutralBackground1` 在预览节点处未定义，导致列表内容从空白区域透出。固定 208px 正方形也给竖幅图片留下多余空间。

**闭坑**

- 后续在 `document.body` 下创建 Portal 时，先检查主题变量是否能在该节点解析；图片预览同时限制宽高，并让容器跟随图片比例，避免固定正方形。

**验证**

- `npm run typecheck` 通过；未在 Tauri 窗口目视核对横幅、竖幅图片及深浅主题。

### 2026-10-27：关于页版本与更新结果核对

**亮点**

- `useShellBootstrap.ts` 和 `updateCheck.ts` 从 Tauri 运行时读取当前安装版本；首页、设置页与近期更新共用该值。updater 返回无更新时，`updateCheck.ts` 再读取带时间参数的 `latest.json` 核对远端版本；若远端更高，首页与标题栏提供对应 Release 页入口。

**痛点**

- 原页面只使用编译进前端的版本号。截图中的 v0.2.8 说明当前窗口加载的是旧前端资源；更新插件返回 `null` 时，界面未核对远端清单就把这个值写成“最新版本”。公开 v0.2.10 Release 及代理清单已核实为 v0.2.10，但截图时 updater 为何返回 `null` 仍需在该旧窗口查看运行时日志才能确认。

**闭坑**

- 当前安装版本以 Tauri `getVersion()` 为准；`check()` 返回 `null` 不能单独证明远端没有新版本。自动安装仍须通过 Tauri updater 及签名验证，清单版本高于运行时版本但无安装对象时只提供官方 Release 链接。

**验证**

- GitHub API 最新 Release 为 v0.2.10，代理 `latest.json` 的版本也为 0.2.10；`npm run typecheck` 通过。尚未在用户截图对应的旧程序窗口复现 updater 返回值，也未实际安装升级。

### 2026-10-27：图片列表列宽持久化与自适应测量

**亮点**

- `TablePane.tsx` 将手动列宽写入现有 `image_table_columns`，按 `isp6s/tone` 和 `all/face/normal` 作用域保存；自动宽度通过复用 Canvas 上下文并缓存最多 4096 个文本测量结果，减少重复测量。

**痛点**

- 手动宽度原来只存在 `TablePane` 本地 React 状态，组件卸载后消失；自动测量每次遇到重复文本都会调用 Canvas。

**闭坑**

- 维护 `ImageTableScopeColumns.widths` 时同步检查 TypeScript IPC 类型、Rust serde schema、旧 TOML 默认值与规范化逻辑。自动测量宽度只能作为后备，不能覆盖持久化的手动宽度。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过。Rust 测试命令因当前构建产物缺少 `luxe_tauri_lib` 及若干依赖的 rlib 格式而失败；尚未在 Tauri 窗口实际拖拽并切页验收。

- 补充验证：`cargo test --locked --manifest-path src-tauri/Cargo.toml --lib config::state_schema::image_table_column_tests` 与 `cargo test --locked --manifest-path src-tauri/Cargo.toml --lib config::state_file::image_table_mode_tests` 均通过；此前未限定 `--lib` 的测试命令触发了本地集成测试链接错误。

### 2026-10-27：整理并准备发布 v0.2.12

**亮点**

- 从 v0.2.10 到发布候选提交整理功能记录，排除仅记录上次发布验证的提交；更新 `src/data/changelog.json`，汇总 i4LCEfaceTbL0、表格规则拼接、图片选择与列宽、Face_FLT 数据源、详情页解析及更新检查改动。

**痛点**

- 工作区在版本发布前干净，应用版本此前仍为 0.2.10；本机完整 Rust 测试受 Windows 页面文件不足及目标可执行文件占用影响，未能完成。

**闭坑**

- 正式推送版本标签前确认 `tauri.conf.json`、npm/Cargo 清单与锁文件同步，更新记录中包含唯一且完整的版本项；标签推送会触发 Windows 发布工作流，由 runner 执行完整 Rust 测试、签名构建和 GitHub Release 发布。

**验证**

- `npm run version:check`、`npm run release:test`（27 项）、`npm run build`、`git diff --check` 通过。`cargo test --locked --manifest-path src-tauri/Cargo.toml` 在本机失败：并行构建遇到页面文件不足（OS error 1455），单线程重试遇到 `luxe-tauri.exe` 占用（OS error 5）。

### 2026-10-28：Apply image 左右键计算与变化标识

**亮点**

- `TablePane.tsx` 将 Apply 按钮左键绑定全量计算、右键绑定当前图片计算；单图模式只读取一个 TOML，并复用旧计算器保留其余行结果。
- 计算完成后只替换结果映射，变化行自动关闭 idx 与其他列排序，并使用主题警示色标记 idx 数字。

**痛点**

- 单图更新期间新旧计算器会短暂并存，必须保留旧计算器引用，否则未更新行会显示为空或被新参数重算。

**闭坑**

- 以后修改 Apply 链路需同时检查 `applyMode`、`applySingleIndex`、解析路径和 `visibleFaceValues` 的回退逻辑，禁止通过重建 `entries` 或 `tableReloadVersion` 刷新整表。

**验证**

- `npm run typecheck` 通过；`npm run build` 通过；`git diff --check` 通过。尚未在 Tauri 窗口实测鼠标右键交互。

### 2026-10-28：移除 idx 排序开关并保持计算结果局部更新

**亮点**

- `TablePane.tsx` 将 idx 列数字改为纯文本，删除其排序开关、持久化状态和提示；表头排序保留，计算结果变化时清空现有排序。
- 全量计算以旧计算器重算旧值作为缺失快照的比较基准，避免首次计算记录缺失时把所有行误标为变化；稳定行 key 使 React 仅更新变化单元格内容。

**痛点**

- 旧 idx 控制项通过 localStorage 记住开关状态；移除开关后需同时清掉读写逻辑，避免留下不可见但仍生效的排序门控。

**闭坑**

- 调整计算显示时保持图片行 `key={e.jpg_path}` 不变，勿修改 entries 顺序或增加整表 reload 状态；排序清除只处理 sortState、排序值和加载态。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测右键计算交互。

### 2026-10-28：避免 Apply 全量计算期间表格闪动

**亮点**

- `TablePane.tsx` 保留解析完成时的 `parsedTomls` 快照，直到新一轮批量解析全部成功后再一次性替换；请求期间继续以之前的 TOML 字段和旧计算器展示表格。
- 将当前显示计算器与本次 Apply 所请求的计算器分开；新计算器异步加载期间使用基线计算器，完成回调必须等待本次版本的计算器和解析数据都就绪。
- 计算差异不再清除排序及排序缓存，保持行顺序和滚动位置稳定。

**痛点**

- 之前 `applyAllVersion` 变化让旧计算器暂时不匹配，且解析 effect 立即执行 `setParsedTomls(null)`；列表分类、计算值和列宽依赖因此出现空值再恢复，形成闪动。差异时重置排序还可能改变可见行位置。

**闭坑**

- Apply 异步期间不要清空仍有效的解析快照；请求版本的完成判定与屏幕当前显示的回退计算器必须分开。改变计算值时保留行 key、排序态和滚动位置。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测实际闪动是否消失。

### 2026-10-28：Apply 时保持图片表格列设置缓存稳定

**亮点**

- `TablePane.tsx` 的图片类型分类和全量列宽测量缓存改为由图片数组、TOML 字段签名及数据版本判定，不再要求计算器函数对象引用相同；Apply 生成新计算器时保留列作用域和缓存宽度。

**痛点**

- 旧校验把 calculator 函数引用当作列缓存有效性条件。每次 Apply 的 `useMemo` 会生成不同函数对象，造成分类缓存临时失效，`columnScope` 切回 All 并切换手动宽度，随后分类完成又切回 Face/Normal，表现为整表横向闪动。

**闭坑**

- 派生 UI 缓存只依赖与数据内容相关的稳定签名；计算策略函数身份变化不应清空图片类型分类或列宽测量。手动宽度仍由既有作用域配置控制。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在用户的 Tauri 窗口再次实测 Apply 闪动。

### 2026-10-28：单图计算隔离全表派生数据

**亮点**

- `TablePane.tsx` 在单图 Apply 期间继续使用基线计算器做图片分类和列宽测量，单图的新计算器只用于当前行目标值；沿用已缓存的全表分类及宽度，不触发全量派生重算。

**痛点**

- 单图解析原本只加载一行，但图片分类 effect 仍会因计算器函数变化重新遍历并请求全表字段，造成其他行派生值短暂变化，看起来像整表数值闪烁。

**闭坑**

- 单图路径必须隔离“目标行更新”与“全表分类/测宽”计算器；检查所有依赖 apply 版本或 calculator 引用的全表 effect。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测单图数值刷新范围。

### 2026-10-28：单图 Apply 仅替换目标行结果

**亮点**

- `TablePane.tsx` 的单图 `allTargets` 现在只计算当前 TOML 路径；单图 Apply 跳过全表分类与列宽测量 effect。其他可见行优先使用计算前缓存结果，单图期间不再调用新计算器重算其数值。

**痛点**

- 单图解析虽只有一张图片，但旧 `allTargets` 仍遍历所有 entries；`visibleFaceValues` 也在父组件更新时重新生成并调用基线计算器，造成未选行数值派生重复、用户观察为闪动。

**闭坑**

- 单图计算需同时限定解析路径、目标结果映射和派生缓存更新范围；不能只限制 TOML IPC 请求。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口验证未选行不闪动。

### 2026-11-04：图片表格排序取消与多选层级、散点轴样式

**亮点**

- `TablePane.tsx` 仅在当前排序列标题上提供取消排序动作；方向按钮继续负责正序/逆序。当前图片行使用较深的品牌背景，多选图片行使用较浅的品牌混色，sticky 单元格沿用对应行背景。
- `ChartMapMode.tsx` 为散点模式的 DR/BV 轴标题添加专属标记；`globals.css` 将该标记从数据格淡化和虚线规则中排除，轴标题保持默认样式。

**痛点**

- 原表格行选择状态共用单一背景色，当前图片与范围/热图多选的层级不易辨识；散点 CSS 规则按所有直接子元素应用，连带改变了坐标轴标题的显示。

**闭坑**

- 维护散点表格选择器时，数据格视觉效果不得隐式覆盖 DR/BV 表头；增删行选择状态时，sticky 单元格背景必须与行级选择优先级一致。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过。尚未在 Tauri 窗口实测列标题取消排序、颜色层级和散点轴样式。

### 2026-11-04：散点悬浮显示 BV/DR 数值

**亮点**

- `ChartMapMode.tsx` 在表格区域复用散点最近点命中逻辑，悬浮命中时显示 BV/DR 浮层并在 Canvas 中绘制品牌色环；移出图表、关闭散点或点集变化后清除悬浮状态。
- `globals.css` 使用 Fluent 主题令牌绘制提示边框、文字、背景和阴影，提供短淡入效果并遵守 `prefers-reduced-motion`。

**痛点**

- 散点坐标映射到表格轴的连续位置，相同或相近 BV/DR 值会真实重叠；原悬浮和点击分别使用 8 CSS px 命中循环，等距时优先返回数组靠前但绘制在下层的点，10px 外环也会包住邻近散点。

**闭坑**

- 修改 Canvas 提示时维持图层不拦截单元格编辑和点击路径；悬浮与点击共用 7px 最近点判定，等距点按绘制层级优先命中顶层；悬浮外环应明显小于邻近点距离。悬浮点离开、数据失效或功能关闭后必须释放 React 引用，并保留 ResizeObserver 卸载清理。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；尚未在 Tauri 窗口实测悬浮命中、边缘提示定位和主题动效。

### 2026-11-04：多选图片右键切换当前项并收敛散点悬浮标识

**亮点**

- `TablePane.tsx` 在多选集合内的图片行响应右键时调用 `onPick(index, { preserveHeatmapSelection: true })`，只切换当前图片；表格单元格的输入框、按钮仍保留自己的右键行为。
- `ChartMapMode.tsx` 使用统一最近点命中结果，其他散点先绘制，悬浮点及单个小环最后绘制；每次悬浮只生成一个 hover 环。

**痛点**

- 图片切换默认会清理热力图集合，直接调用普通选择流程会丢失多选；重叠散点若在循环中混合绘制悬浮装饰，标识可能被后绘制的点覆盖，视觉上像多个目标。

**闭坑**

- 多选状态下切换当前图片要走 `preserveHeatmapSelection` 路径，不要通过替换 `selectedHeatmapPaths` 来设置焦点；Canvas 悬浮装饰按单一命中对象绘制一次并置于点集顶层。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；尚未在 Tauri 窗口实测右键保留多选和重叠散点单环。

### 2026-11-04：区分散点图中的当前图片与其他多选图片

**亮点**

- `ImagePane.tsx` 将当前图片的 TOML 路径传给 `ChartMapMode.tsx`；散点在原有多选品牌色上增加当前图片状态，当前点以 Fluent 黄色系语义令牌描边并略微增大，其他已选点保持原颜色。
- 悬浮点仍置于绘制顶层；当前点同时悬浮时复用同一描边圆周，避免叠出两个相似高亮环。

**痛点**

- 散点模型先前只有多选布尔值，没有接收当前图片路径，因此当前图片与其他多选图片显示相同品牌色。

**闭坑**

- 多选散点要分别表达“集合成员”和“当前焦点”；切换当前图片后应只更新当前标记，不改变多选集合，且主题区分必须使用语义令牌。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 通过；尚未在 Tauri 窗口实测当前点颜色对比度和多选切换。

### 2026-11-04：统一散点图与笛卡尔热力颜色

**亮点**

- `ChartMapMode.tsx` 的 Face 散点复用 `--face-heat-high` 颜色令牌，普通点与多选点使用 `#AAC7BE`，通过点径和当前图片描边区分状态；Face、BV/DR、Tone 与 MainT 热力格统一使用该色相。
- `globals.css` 为深浅主题配置同色系强度低值和指定高值；高强度单元格切换深色文字以保持可读性。

**痛点**

- 同一浅青绿色在深色与浅色背景上的对比不同，不能让深色主题高强度格继续使用白字。

**闭坑**

- 调整图表颜色时同步检查 Face/Tone 热力渲染器和 MainT 笛卡尔热力格；核对深浅主题文本对比，并保留当前图片与多选点的既有状态标识。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 均通过；未在 Tauri 窗口实测深浅主题视觉效果。

### 2026-11-04：按主题回调散点与笛卡尔图配色

**亮点**

- `ChartMapMode.tsx` 的散点使用 Fluent `--colorPaletteYellowForeground2`；当前图片描边改用主题品牌色，继续与普通及多选点区分。
- `globals.css` 恢复 Face/Tone 热力图原有深浅主题渐变；MainT 笛卡尔热力图恢复 `#f59e0b` 橙色强度渐变。

**痛点**

- 将不同用途的图表统一到同一青绿色会覆盖现有主题色表达，用户反馈 MainT 图表的橙色与主题更匹配。

**闭坑**

- 按图表类型分别沿用已建立的主题色；调整散点主色时重新检查当前图片描边与点色的区分。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 均通过；未在 Tauri 窗口实测散点黄色在深浅主题下的表现。

### 2026-11-04：区分黄色普通散点与主题色选中散点

**亮点**

- `ChartMapMode.tsx` 按 `point.selected` 分别使用 Fluent 黄色令牌和 `--colorBrandForeground1`；悬浮重绘使用相同分支，避免悬浮时颜色状态跳变。当前图片继续使用黄色描边单独提示。

**痛点**

- 选中状态只增大点径时，在多选图片较多的情况下不够醒目；黄色与品牌色分层后能够同时表达普通点、已选点和当前图片。

**闭坑**

- 修改 Canvas 散点状态色时同时检查普通绘制和悬浮重绘分支，并确保当前图片描边不与选中填充色重复。

**验证**

- `npm run typecheck`、`git diff --check` 通过；未在 Tauri 窗口实测不同主题的选中点对比度。

### 2026-11-04：为 ns_fd_th_tbl 复刻 Face BV/DR 散点图

**亮点**

- `ChartMapMode.tsx` 将 `FaceBvDrTableCard` 的散点按钮可见条件从仅 `fdTh` 扩展为 `fdTh` 与 `nsFdTh`；NS 表直接复用已有轴定位、最近点悬浮、点击选图、多选和颜色标识逻辑。
- NS 表继续使用自身 `source` 的 BV/DR 轴和 `FaceFbtTableKey` 对应的持久化开关键，不会覆盖 `fd_th_tbl` 的散点状态。

**痛点**

- 散点渲染与交互已经封装在通用卡片中，原先仅由标题栏条件隐藏，容易造成 NS 表功能缺失而误以为需要复制一套 Canvas 逻辑。

**闭坑**

- 后续新增同类 Face BV/DR 表时，先检查 `canShowScatter`、`eligibleHeatmapPoints` 和独立 `heatmapKey`，避免重复创建 Canvas 监听器或复用错误的轴数据。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 均通过；未在 Tauri 窗口手动点击 NS 表散点按钮和散点选图。

### 2026-11-05：FaceProb 参数插值与 Face 页面曲线展示

**亮点**

- `ChartMapMode.tsx` 从 AE 参数路径 `[0][4][1][3].0/.1` 和 `[0][4][1][5].0/.1` 加载 `face_sts_sz`、`face_sts_loc` 轴端点；使用当前图片的 `AE_TAG_FACE_STS_SIZE`、`AE_TAG_FACE_STS_LOC` 对 FaceProb 表格四个插值结果进行线性插值，并按 `sz_prob * loc_prob / 1024` 计算参数 FaceProb。
- FaceProb 标题栏显示四个 BV 插值结果和最终参数值，卡片下方增加 SZ Prob、LOC Prob 曲线，Back Scene Target 的 Calculation 行复用同一参数计算结果。
- 两张曲线图使用独立的视觉轴布局：真实端点仍用于计算，`sz` 端点增加水平留白、`loc` 端点收紧间距；坐标轴增加箭头，当前输入使用紫色引导线和读数。源代码草稿同步覆盖 `faceStsSize/faceStsLoc` 轴字段，表格或参数修改后立即重新计算标题和 Calculation 行。

**痛点**

- FaceProb 表格的 BV 行仅用于选择列，`interpolateFaceProbRows` 返回的数组从 `sz_small` 开始；此前按包含 BV 行的下标读取，导致 SZ/LOC 端点错位。轴端点逆序时也需要按归一化比例插值，不能直接使用大小比较截断。
- 曲线 SVG 原先复用了带 `minHeight` 的通用样式，导致视图比例和文字位置被拉伸；改为独立自适应高度后，箭头和标签按同一 viewBox 定位。

**闭坑**

- 修改 FaceProb 插值时必须确认 `rows.slice(1)` 的返回约定：下标 `0/1` 为 SZ，`2/3` 为 LOC；图表折线端点必须使用真实 `x0/x1`，并对逆序或超范围输入统一夹紧比例。
- 修改 FaceProb 或参数源字段后，必须同时更新 `FaceFbtSource.fields` 和对应 `faceStsSize/faceStsLoc` 对象，否则草稿文本变化不会触发最终值和曲线端点刷新。
- 仅 `npm run build` 不能证明 Tauri 页面交互已验收，后续需在 Face 页面核对曲线、标题读数和 Calculation 行。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过（Vite 6.4.3，2214 个模块完成构建）。
- `git diff --check` 通过。
- 未在 Tauri 窗口中手动验证 FaceProb 曲线和 Back Scene Target 交互。

### 2026-11-05：FaceProb 边界命中与概率曲线可读性

**亮点**

- FaceProb 标题栏补充 `AE_TAG_FACE_PROB` 和当前 `bv`，曲线当前点下方显示完整的 `AE_TAG_FACE_STS_SIZE`/`AE_TAG_FACE_STS_LOC` 关键字和值。
- BV 超过表格范围时只标识最近边界列；范围内仍标识插值使用的两列。Loc Prob 统一使用标题大小写，移除纵轴 `prob` 文本并细化坐标轴线。

**痛点**

- `boundsForTableAxis` 本身已对越界值返回单列，但 FaceProb 专用的视觉命中函数又无条件补了相邻列，造成越界时错误高亮两列。

**闭坑**

- 调整命中显示时要区分“插值计算点”和“越界边界点”：只有严格位于首尾之间才补充第二列；完整关键字标签需单独预留底部空间，避免与端点数值重叠。

**验证**

- `npm run typecheck` 通过。
- 本轮追加的 EXIF 展示及概率图排版尚未单独执行构建；尚未在 Tauri 窗口手动验收视觉布局。

### 2026-11-05：FaceProb EXIF 字段与曲线端点标注

**亮点**

- Back Scene Target 的 EXIF 混合权重明确读取 `AE_TAG_FACE_PROB`；FaceProb 卡片标题只展示该关键字和 BV，避免重复的 EXIF 数值。
- FDDR_RA 标题把 FDDR 与插值 RA 以字段名、主题色数值和分隔符并排显示；SZ/Loc Prob 标题展示对应 EXIF 关键字和数值。
- 两条概率曲线为两个端点增加水平、垂直虚线投影，当前点使用短轴名和值；通过纵向留白降低 1024 概率点贴近箭头的问题，并让曲线区域贴合卡片边缘。

**痛点**

- 图表底部需要同时放端点刻度和当前坐标提示；完整 EXIF 关键字放在 SVG 内会与刻度重叠，因此完整关键字应放在卡片标题栏，SVG 保留短轴标签。

**闭坑**

- 核对 EXIF 公式权重时使用明确的 `AE_TAG_FACE_PROB` 字段，避免复用 `FACE_PROB_KEYS` 中的兼容别名导致展示和计算来源不一致。
- SVG 改动后检查端点投影线、当前点标签和曲线区域缩放，完整关键字不可挤进坐标刻度区。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 和 `git diff --check` 在本次最终改动后执行。
- 未在 Tauri 窗口中手动验收图表排版。

### 2026-11-05：FaceProb 公式栏与图表读数防裁切

**亮点**

- FaceProb 标题栏右侧仅保留最终结果；标题下新增两行公式信息，第一行显示 BV 插值的四项结果，第二行显示 `sz_prob × loc_prob / 1024` 的代入与最终值。
- SZ Prob 与 Loc Prob 图表卡片间增加间距；概率结果靠标题栏右侧显示。SVG 的 P 标签根据文字长度计算安全范围并夹在绘图区内，顶部空间不足时改放到点下方，避免边缘裁切。

**痛点**

- 当前图点会因轴输入超界而贴近图表边缘，文本若继续以点为中心锚定就会越过 SVG 视口；纵轴数值接近上界时，固定向上放置也会与箭头区域冲突。

**闭坑**

- 给 SVG 数据点添加文字时应估算标签宽度并限制锚点范围；标签靠近顶部时需切换到点下方。公式展示与标题结果应保持单一数据源，避免双处格式数值不一致。

**验证**

- `npm run typecheck`、`npm run build`、`git diff --check` 在本次改动后执行。
- 未在 Tauri 窗口手动验收当前图片点的极值与图表标签位置。

### 2026-11-05：FaceProb 曲线标签留白与参数轴值表

**亮点**

- `FaceProbabilityCurveChart` 为 x 轴下方的当前图片坐标标签增加 SVG 底部留白，避免基线贴近 viewBox 边界后被 SVG 或父卡片裁切。
- SZ/Loc 曲线右侧增加参数轴值与插值概率表；横坐标单元格沿用 `EditableNumberTableCell`、参数草稿更新和源码跳转，纵坐标 Prob 单元格只读并使用主题品牌背景色。
- 两张曲线的绘图区略向左收，右侧表格有独立网格列，不覆盖曲线和标签。

**痛点**

- 原曲线高度为 210，x 轴下方提示文字基线位于 `axisY + 36`，底部视口只剩约 9px；`faceProbabilityCurveCardStyle` 的 `overflow: hidden` 会裁掉字体下沿。
- 轴端点数值来自 `FaceProbabilityAxis.fields`，而不是直接从曲线展示文本生成；新增可编辑值必须同时更新 axis 数字、源字段和源码草稿，否则插值点不会实时变化。

**闭坑**

- SVG 文字应给字体下沿留出实际空白，不能仅把 baseline 放在 viewBox 的最后几像素内；父级 `overflow: hidden` 时尤其要核对。
- 参数轴数值修改必须经 `replaceSourceFieldInSourceText` 写回草稿，并调用 `updateFaceFbtProbabilityAxisField` 更新内存轴；右键跳转需携带字段路径和行号。
- Prob 结果直接取 FaceProb 表格插值值，禁止将只读显示单元格接入编辑回调。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；尚未在 Tauri 窗口人工核对窄窗口排版、右键源码定位和极端坐标标签。

### 2026-11-05：FaceProb 主表下移与曲线读数独立布局

**亮点**

- `FaceProbTableCard` 将 BV 概率主表放在 SZ/Loc 曲线区域之后，避免主表占据卡片中段并挤压图表标题。
- 两张曲线之间新增独立窄栏，SZ_Small2Big 与 Loc_Near2Far 参数/概率表纵向排列；曲线各自占据左右栏，不再把表格挤在图表右上角。
- 当前图片坐标读数从 SVG 内移到图表下方独立的 HTML 读数区，避免 SVG viewBox 和图表卡片裁边截断；纵轴 P 读数调整为与横轴标题相同的 13px。

**痛点**

- 将参数表放在图表右上角会缩窄绘图区，并与曲线点标签争用空间；截图中主表紧邻图表标题，也让两个区域视觉上相互覆盖。
- 仅扩大 SVG viewBox 无法保证不同实际宽度下的点坐标提示都不和端点刻度重叠。

**闭坑**

- 同一卡片同时展示宽表和多张曲线时，按“公式、曲线和关联参数、主数据表”的顺序布置；共享参数表放独立列，不叠放在绘图区上。
- 需要确保显示的坐标读数不应依赖 SVG 文本边界；用独立 DOM 行承载，并按当前点水平坐标定位。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工验收实际宽度、点标签与参数编辑交互。

### 2026-11-05：FaceProb 当前点读数与双轴表格边界

**亮点**

- 当前图片的横坐标标签直接放在散点正下方，P 值放在点上方；两者按绘图区边界限制，并使用浅底描边确保虚线背景下可读。
- 当前点靠近横轴标题时，垂直投影线向左偏移 18 SVG 单位，点本身仍保持按参数计算出的实际位置。
- SZ/Loc 参数表使用一致的 100px 行标题列和共享数值列模板，表头禁止折行；中央参数栏加宽至 230–250px。

**痛点**

- 图表外部坐标胶囊虽然避开裁切，但在 SVG 下方形成额外视觉层，和散点的几何位置关联不够直接。
- 中央栏过窄时，`SZ_Small2Big` 和 `Loc_Near2Far` 会被折成多行，使两张 2×2 表格高度和边界不一致。

**闭坑**

- 当前点坐标标签须按真实散点 x/y 定位，并分别限制 x、y 边界；接近轴标题时仅偏移投影线，不能移动真实数据点。
- 并排的小型参数表应共用同一个 grid 列模板，对长标签明确设置不换行和足够标签列宽。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工核对两轴极值下的标签边界。

### 2026-11-05：FaceProb 超界散点投影对齐

**亮点**

- 当当前 x 值靠近横轴标题、投影线需要左移时，散点圆标、P 值和水平/垂直投影线统一使用偏移后的绘制坐标，避免投影交点与点标记分离。
- `sz/loc` 当前值标签固定在横轴上方内侧，保持其与横轴的间距；FaceProb 最终结果移除 hover title，避免重复悬浮预览。

**痛点**

- 只移动投影虚线会让真实点标记留在旧位置，用户看到的点与虚线交点不一致。

**闭坑**

- 图表为避让轴标题调整点的展示位置时，要同步当前点标记、投影线和 P 标签的绘制 x 坐标；插值计算继续使用原参数值。
- 点的横坐标文本与绘图区边界冲突时，先限制标签 x，再将标签放在轴线内侧并留出刻度文本间距。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工复核超界散点显示。

### 2026-11-05：FaceProb 端点间距与零值原点

**亮点**

- SZ 概率图视觉端点比例缩至 0.28–0.70，Loc 概率图扩展到 0.22–0.78，使 LOC 端点间距大于 SZ 端点间距；真实参数插值逻辑不变。
- 曲线横坐标值为 0 时映射到坐标轴原点；轴中间栏新增“参数表格映射”主题标题，行标题采用浅品牌色，可编辑参数格维持默认底色，表格字号与标签列宽增加并禁止换行。
- SZ 图表靠近右侧轴标题时，将当前点及其投影整体向左移 32 SVG 单位。

**痛点**

- 通用的轴端点比例会使 SZ 端点间距视觉上大于 Loc；统一的轻微原点夹紧会使 0 值显示在轴线右侧，而非原点。
- 窄参数表下长行标题折行，表格行高不一；参数输入格沿用绿色轴标题底色会使可编辑单元格被误认为静态表头。

**闭坑**

- 若图轴采用视觉比例映射，分别核对各轴端点间距与业务期望；坐标值 0 若代表图表原点，需在视觉映射中显式归零。
- 参数表必须区分行标题、可编辑输入和只读结果：仅行标题用主题品牌浅底，可编辑格用中性底色，只读结果用独立浅品牌色。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工检查端点比例和零点落位。

### 2026-11-05：参数表格映射标题与折叠控制

**亮点**

- 中间参数映射栏标题使用与 SZ/Loc 曲线标题栏一致的主题背景、边框和 38px 盒高，右侧提供带 aria 状态的折叠/展开按钮。
- 折叠仅隐藏中间两张参数映射表，不影响左右图表和底部 FaceProb 主表。
- SZ/Loc 参数表行标题使用明确的 `#E1F5D1`，Prob 单元格的悬浮提示显示对应 `sz_small`、`sz_big`、`loc_near` 或 `loc_far` 及插值值。

**痛点**

- 中间栏的标题此前是无按钮的独立小标签，视觉上没有和两侧曲线标题栏对齐，也无法单独收起映射表。
- Prob 单元格悬浮只显示数字，无法判断该数值对应四项插值结果中的哪一项。

**闭坑**

- 中间工具栏标题应复用左右卡片标题栏的高度与主题样式，折叠按钮必须带有可读名称及 `aria-expanded` 状态。
- 概率值工具提示应包含映射键名与数值，不能仅显示数值。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工验收折叠按钮和鼠标提示。

### 2026-11-05：参数映射标题顶对齐与联合折叠

**亮点**

- 参数映射栏使用独立的 38px 顶部标题条，与两侧 `faceProbabilityCurveHeaderStyle` 的实际盒高一致；映射区域背景改回 `colorNeutralBackground1`。
- 同一折叠状态控制两侧曲线绘图区和中间映射表格，折叠后保留 SZ Prob、参数表格映射、Loc Prob 三个标题条。
- 参数映射行标题延用 FaceProb 主表使用的 `#E1F5D1`，与 face_dr 行标签的浅绿底一致。

**痛点**

- 参数映射栏垂直居中时，标题相对两侧曲线标题栏下沉；仅折叠参数表格会留下两侧图表内容，折叠层级不一致。

**闭坑**

- 三栏并排图表的标题条都从容器顶边开始且盒高一致；中央栏不得使用垂直居中把标题推离顶部。
- 共享折叠按钮需隐藏所有并列内容面板，但保留三栏标题以提供明确的再次展开入口。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过，Vite 完成 2214 个模块构建。
- `git diff --check` 通过；未在 Tauri 窗口人工确认折叠后的三栏高度。

### 2026-11-05：FaceProb 曲线区域统一视觉层级

**亮点**

- SZ/Loc 曲线、中央轴值表收纳在同一圆角面板中，使用细分隔线表达三列关系；移除两张重复的独立卡片边框和 SVG 内重复标题。
- 中央轴值表改用中性表头与更浅的品牌色 Prob 背景，保留可编辑轴值和只读结果的颜色区分。
- 将当前图片坐标读数放在曲线下方紧邻的胶囊标签中，并缩短坐标轴下方空白，降低读数脱离曲线的观感。

**痛点**

- 独立卡片的边框、紫色标题背景和主面板边界叠加，产生多层框线；SVG 标题与 HTML 卡片标题重复，增加不必要的视觉噪声。
- 为解决 SVG 文字裁切保留过大的底部区域，会让坐标读数和坐标轴之间产生明显空洞。

**闭坑**

- 组合图表应只保留一个容器边界，通过内部细分隔线建立分区；图表标题由卡片头单点呈现。
- 坐标读数放到 SVG 外部后，应缩减 SVG 的底部空白，并给读数提供独立但紧邻的行，兼顾不裁切和视觉关联。

**验证**

- 本轮样式调整后运行 `npm run typecheck`、`npm run build` 和 `git diff --check`；桌面窗口人工验收待执行。
### 2026-11-05：FaceProb 映射卡片与图片列表计算输入贯通

**亮点**

- 中间参数映射区域改成与 SZ/Loc 曲线一致的独立卡片，标题更名为“参数插值结果映射”，并加入固定显示的保存按钮和联动折叠按钮；保存复用现有 `FaceTableSaveButton` 草稿入口。
- 图片列表 Face 目标计算读取图片元数据时，将 `AE_TAG_FACE_STS_SIZE` 和 `AE_TAG_FACE_STS_LOC` 纳入 `FACE_LINK_TARGET_IMAGE_KEYS`，使列表计算器能够使用与图表相同的插值横坐标并计算最新 Back Scene Target。

**痛点**

- 目标计算器已实现参数化 FaceProb 插值，但图片列表读取键集合漏掉尺寸和位置元数据，造成列表端计算输入缺失；只修正公式而未核对数据采集键集合不足以打通计算链路。

**闭坑**

- FaceProb 的 `sz_prob`、`loc_prob` 与 `BackTar_new` 必须统一依赖参数文件轴值和图片 `AE_TAG_FACE_STS_SIZE`、`AE_TAG_FACE_STS_LOC`；扩展公式计算时同时检查图片列表键集合、批量计算器和自定义列别名。
- 参数映射卡片保存沿用共享源码草稿回调，折叠状态同时控制两侧曲线和中间表格。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过；未在 Tauri 桌面窗口人工验收。

### 2026-11-05：FaceProb 卡片间距与自适应布局

**亮点**

- 三张 FaceProb 子卡片底部改为直角；中间映射卡片两侧及两张 2×2 映射表之间共用 6px 间距，并将映射表组垂直居中。
- SVG 曲线图以卡片宽度 `100%` 渲染，随容器宽度和分割器变化自适应；卡片标题栏固定单行并在窄宽度下裁切。
- 保存按钮的脏状态现在合并检查映射轴字段的草稿值与保存值，用户编辑轴参数后会高亮保存入口。

**痛点**

- 原保存按钮只以 FaceProb 主表的数据作为脏状态来源，独立映射轴字段编辑后无法提示待保存。

**闭坑**

- 新增共享源码中的可编辑轴字段时，必须将这些字段纳入卡片保存脏状态检查；响应式图表要基于 SVG viewBox 配合容器宽度，而不是固定像素宽度。

**验证**

- `npm run typecheck` 通过；本轮通过 `npm run build` 与 `git diff --check`；未进行 Tauri 窗口人工验收。

### 2026-11-05：参数映射卡片标题栏定位与保存状态修复

**亮点**

- 参数映射卡片拆分为固定 38px 标题栏和可伸展内容区；表格只在内容区垂直居中，避免标题受整体居中布局影响而下沉。
- 轴参数保存状态直接比较可编辑映射轴的当前 `field.value` 与源码保存版本的字段值，确保单元格提交后标题栏保存按钮及时启用。

**痛点**

- 此前将 `justify-content: center` 放在包含标题栏和表格的整卡 flex 容器，导致标题栏偏离顶部；保存提示依赖草稿文本读取，未及时反映组件内更新的轴字段值。

**闭坑**

- 垂直居中应只作用于卡片标题栏下方内容容器；编辑控件的待保存状态应比较当前编辑模型和持久化基线，不依赖异步草稿回调先行更新。

**验证**

- `npm run typecheck` 通过；本轮通过 `npm run build` 和 `git diff --check`；未在 Tauri 桌面窗口人工验收。

### 2026-11-05：FaceProb 等比例列宽、参数保存状态与公式字体统一

**亮点**

- 三列图表/参数卡片使用 `repeat(3, minmax(0, 1fr))`，移除中间列 270–290px 固定宽度约束，分割器缩窄时三列等比收缩。
- 参数映射保存按钮根据源码草稿与保存基线是否不同判断待保存状态，覆盖单元格失焦提交导致的本地模型与草稿更新时序差。
- FaceProb 公式栏复用 Back Scene Target 的公式字体族和字号。

**痛点**

- 中间列设置固定最小宽度后会阻止其随窄分割器继续缩小；保存状态只检查参数模型字段时，失焦提交中的草稿同步时序可能导致按钮仍显示禁用。

**闭坑**

- 可拖动分割器中的并列列轨道需使用 `minmax(0, 1fr)`，并检查子表格的最小内容宽度不会反向撑开轨道。
- 草稿保存按钮使用共享源码文本和已保存文本作为 dirty 基线，保存后基线同步更新即可清除提示。
- 新增公式栏应复用 `thresholdFormulaStyle` 字体族、字号，保持 Back Scene Target 与 FaceProb 读数一致。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过；未在 Tauri 窗口实测分割器拖动和参数保存交互。

### 2026-11-05：FaceProb 参数映射比例、即时保存提示与结果强调

**亮点**

- SZ/参数映射/Loc 三列改为 `4fr:2fr:4fr`；中间表格区单独管理表间距，并用内容区上下留白将上表顶部靠近曲线纵轴箭头、下表底部靠近横坐标轴。
- 参数轴表格的有效输入预览直接调用源码字段提交更新逻辑，逐次更新共享草稿文本，因此保存按钮在用户输入时立即启用。
- FaceProb 字样与最终数值突出显示，FaceProb 最终数值使用当前主题色；四项 BV 插值结果加粗。

**痛点**

- 轴表格之前只在输入提交/失焦时更新共享源码草稿，按钮脏状态读取共享草稿，导致必须先提交单元格才启用。
- 三列等分未满足两侧图表宽于参数区域的比例要求。

**闭坑**

- 即时保存状态依赖共享草稿时，表格的每次有效 `onPreview` 都必须写入同一草稿更新入口；保留提交回调以支持键盘确认及失焦。
- 三列比例使用 `minmax(0, 4fr) minmax(0, 2fr) minmax(0, 4fr)` 防止子内容撑开中间轨道；两张表间距由独立常量管理。

**验证**

- `npm run typecheck`、`npm run build` 和 `git diff --check` 通过；未在 Tauri 桌面窗口实测输入过程、图表轴对齐和主题色。

### 2026-11-05：FaceProb 概率图自适应与数值精度

**亮点**

- SZ Prob 和 Loc Prob 的 SVG 保持 `xMidYMid meet`，图表容器作为卡片剩余空间的弹性居中区域；分割器调整造成卡片宽高变化时，绘图区在中心按容器比例缩放。
- FaceProb 标题结果、BV 插值结果、公式参与值、概率图 P 读数和映射表 Prob 行统一格式化为小数点后一位；映射轴输入仍保留源码中的原始数值文本。
- 参数插值映射表的外框改用主题描边令牌并加强边界对比，区分表格边界与卡片背景。

**痛点**

- 图表 SVG 仅使用 `width: 100%` 和自动高度时，横向缩放受轨道宽度影响，不能充分利用参数卡片形成的可用高度。
- 通用数值格式会省略整数的小数位，与 FaceProb 公式中要求统一展示精度的阅读方式不一致。

**闭坑**

- 可缩放 SVG 应确认父级具有可分配的弹性空间，并设置 `preserveAspectRatio="xMidYMid meet"`；Tauri 窗口仍需人工检查宽高变化时的实际布局。
- 只对概率结果应用一位小数格式，映射轴坐标与可编辑源码文本保留原精度，避免显示精度改动污染参数数据。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过（Vite 6.4.3，2214 个模块完成构建）。
- 尚未在 Tauri 窗口手动拖动分割器核对图表居中缩放和表格边框的显示效果。

### 2026-11-05：ISP6S 表格源码跳转的滚动定位

**亮点**

- 各 ISP6S 表格的源码跳转共用 `SourceCodeView`；在该入口按目标行的中心像素计算纵向滚动位置，因此表格、参数检查及 Tone 参数跳转统一获得视口垂直居中的代码位置。
- 精确选择源码数值时，使用 textarea 的实际字体和 Canvas `measureText` 计算 token 横坐标；仅在 token 超出代码可视区域时改动 `scrollLeft`，已可见时保留现有横向位置。超长 token 无法完整显示时将其起点对齐可视代码区。

**痛点**

- 旧跳转逻辑固定使用 `(line - 6) * LINE_H`，把代码行置于视口上方附近，而非垂直中心；按 `(tokenStart - 12) * 7` 推测横向偏移，无法判断目标代码当前是否已完整可见。

**闭坑**

- 共享源码跳转的滚动逻辑必须放在 `SourceCodeView.tsx` 的统一入口，避免 ISP6S 各表格分别实现产生不同定位行为。
- 横向可见性判断须考虑固定宽度的 sticky gutter、代码区左 padding、可视 clientWidth 和实际字体宽度；输入中文或非等宽文本时不可用固定字符宽度估算。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过（Vite 6.4.3，2214 个模块）。
- `git diff --check` 通过。
- 尚未在 Tauri 窗口手动逐类验证 ISP6S 表格右键跳转的纵向居中与横向保留/滚动行为。

### 2026-11-05：FaceProb 映射数值列与概率图可用空间

**亮点**

- `FaceProbabilityAxisValuesTable` 将标签列从固定 `122px` 最小宽度改为可压缩的 `1.15fr`，两列数值各占 `1fr`；长行标题允许换行，收窄组件时优先保证参数输入和插值结果列的宽度。
- SZ/Loc 图表收紧 SVG 坐标轴留白，并分别扩大端点映射区间，增加曲线、端点和当前值标识在卡片中的占用面积。

**痛点**

- 中间卡片在 4:2:4 布局下本就窄于两侧图表，标签列固定最小宽度后挤压两个数值列，导致单元格显示省略号。
- 坐标轴边距和端点比例偏保守，图表绘图区没有充分利用可用宽度。

**闭坑**

- 三列比例布局中的窄列不能包含大于轨道实际宽度的固定 `min-width`；检查数据表首列文本换行和数字列最窄宽度。
- 扩大坐标绘图区需同步检查首尾标签、箭头及当前值提示是否裁切，SZ 与 Loc 可使用不同端点分布比例。

**验证**

- 尚未运行本轮代码验证；需执行 `npm run typecheck`、`npm run build` 和 `git diff --check`。
- 尚未在 Tauri 窗口核对窄屏下两张参数表数字完整性及曲线边缘显示。

**本轮边界修正（同日）**

- 参数映射表标题列不换行，改为 `2fr:1fr:1fr` 的标题/数值列比例；标题列在极窄卡片中单行省略，两个数值列继续均分剩余宽度。标题及表格字号分别收至 9px / 10px，减少标题对数值空间的占用。
- `npm run typecheck`、`npm run build`（2214 个模块）和 `git diff --check` 均通过；尚未在 Tauri 窗口检查极窄宽度下实际省略及数值可读性。

### 2026-11-06：语言资源收敛为五种并迁移旧索引

**亮点**

- 前端 `src/locales/index.ts`、Rust `LANGUAGE_LOCALES` 和设置选择器统一为 `zh_CN`、`zh_TW`、`en_US`、`ja_JP`、`tr_TR`；Rust 资源加载器只接受白名单文件。
- `StateStore::load` 在读取 TOML 后执行 `migrate_locale_index`：旧版土耳其语索引 11 映射到新索引 4，其他已删除语言回退简体中文，并写入 `locale_schema_version = 1`。

**痛点**

- 仅缩短语言数组会让旧索引 11 静默指向错误语言；资源目录中的旧 JSON 即使不显示在下拉框中仍会被打包。

**闭坑**

- 修改语言列表必须同时检查 `src/locales/index.ts`、`src-tauri/src/config/translations.rs`、`src-tauri/resources/translations/`、`src/types/ipc.ts` 和状态迁移测试。
- 语言资源集合必须与白名单完全相等；当前目录仅保留五个 JSON，非法及历史索引均回退到 0。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过（Vite 6.4.3，2214 个模块）。
- 独立 `CARGO_TARGET_DIR` 下的 `cargo test --locked --manifest-path src-tauri/Cargo.toml` 通过（19 个单元测试及全部集成测试通过，1 个性能测试 ignored）。
- `git diff --check` 通过；尚未进行 Tauri 窗口内语言切换和重启后的人工验收。

### 2026-11-09：首页平台与关于卡片接入多语言

**亮点**

- `src/views/HomeView.tsx` 的平台卡片以稳定翻译键描述标题和说明；分区标题、关于卡片的版本、更新操作、更新状态和进度辅助文本均由 `t()` 渲染。
- `src-tauri/resources/translations/{zh_CN,zh_TW,en_US,ja_JP,tr_TR}.json` 同步提供首页所需键，使现有 Rust 启动加载的翻译 bundle 可直接覆盖首页文案。

**痛点**

- 首页已经调用 `useTranslation()`，但卡片和更新信息仍有中文字面量，造成设置语言切换后首页中英文混杂。

**闭坑**

- 修改首页文案需检查静态卡片配置、更新按钮各状态、更新详情及 aria-label，并保证五个当前语言资源含相同首页键。
- 下载进度通过 `home_update_downloading` 的 `{{progress}}` 插值传入；无总字节数时传空字符串，避免拼接语言相关标点。

**验证**

- `npm run typecheck` 通过。
- Python 标准库解析五个翻译 JSON 通过；`git diff --check` 通过。
- 尚未在 Tauri 窗口手动切换五种语言验收实际排版和措辞。

### 2026-11-09：更新通知操作区与标题栏进度环

**亮点**

- `src/components/shell/TitleBar.tsx` 的更新通知操作按钮改为底部右对齐，避免主按钮占满通知卡片宽度。
- 标题栏更新入口复用 `useUpdateStore` 的下载字节和总字节状态，下载时显示百分比环，安装或未知进度时显示旋转环，并为环形控件提供可访问名称。

**痛点**

- 原通知按钮使用 `w-full`，视觉上占据整个底部；更新进行时标题栏仍显示普通更新图标，用户无法快速判断下载进度。

**闭坑**

- 环形进度必须读取 `downloadedBytes` / `totalBytes`，不能从展示文案反向解析百分比；`totalBytes` 为空时使用不确定进度状态。
- 更新按钮在 `downloading` 和 `installing` 状态保持禁用，避免重复调用现有 `installAvailableUpdate()`。

**验证**

- `npm run typecheck`、`npm run build`（2214 个模块）和 `git diff --check` 均通过。
- 尚未在 Tauri 窗口中手动验证下载、安装状态下标题栏环形动画和通知卡片定位。
### 2026-11-09：ISP6S 表格右键源码定位

**亮点**

- MainT、HS、NS、Face 与 Tone 表格的数值单元格通过现有源码跳转入口定位；可编辑单元格先提交有效草稿，再携带源码行、字段序号及数值列范围选中对应 token。
- Tone 和 MTWV 表格行/列及 HS Weight、HS Area、Face 热力图计数格不再暴露源文件路径悬浮文本；无源码映射的热力图格仍可按原有行为筛选命中图片。

**痛点**

- 右键交互分散在可编辑数值格、热力图计数格和 Tone 专用单元格中；增加表格入口时容易只处理普通数值模式，遗漏计数模式或源码字段序号。

**闭坑**

- 新表格单元格应传入字段映射与 `selection`，按源码行计算 `ordinal`；带编辑草稿时使用 `commitBeforeSourceJump`，无字段映射时不应伪造跳转。
- 检查表格内 `title` 是否拼入 `.path` 或 `paths=`；普通状态提示可以保留，源文件路径不应作为悬浮提示。

**验证**

- `npm run typecheck` 通过；`git diff --check` 通过。
- 尚未在 Tauri 桌面窗口逐页实测 MainT、HS、NS、Face 与 Tone 的右键定位和数值高亮。
### 2026-11-09：NS 表格右键跳转选中当前数值

**亮点**

- NS Probability、NS NorT/BT、NS EVD define 和 NS DT 参数单元格统一复用 `EditableNumberTableCell` 的 `commitBeforeSourceJump` 与 `commitPreviewedValue`，右键跳转前先提交有效草稿，再把当前值传给源码编辑器。
- `sourceJumpDetails` 从完整的 NS 字段集合计算源码行内 `ordinal`，跳转只携带行号、当前值和序号，避免编辑后旧列偏移覆盖新值定位。

**痛点**

- 原 NS 单元格回调没有接收当前值，且右键路径未提交草稿，导致源码视图只能跳转到行而不能稳定选中单元格数值；Probability 曲线此前还只从当前曲线的四个字段计算序号。

**闭坑**

- 新增 NS 可编辑表格右键跳转时必须传递 `(value: string)`，并开启 `commitBeforeSourceJump`；行内序号必须基于对应源码块的完整字段集合，不能依赖表格显示顺序或编辑前的列偏移。

**验证**

- `npm run typecheck` 通过。
- `npm run build` 通过（Vite 6.4.3，2214 个模块）。
- `git diff --check` 通过。
- 尚未在 Tauri 实际窗口逐个右键验收 NS 页面；需重点核对已编辑数字和同一源码行存在多个数字时的选中范围。
### 2026-11-09：NS Area 卡片分割器默认比例与持久化

**亮点**

- NS NorT Area、NS BT Area 和 NS DT Area 的双面板统一使用 `defaultSize={50}`，三张卡片分别使用独立的 `autoSaveId`，用户拖动后的比例会按卡片持久化。
- NS NorT/BT 左侧最小尺寸调整为 `40%`，确保 `50:50` 默认布局不会被最小尺寸约束覆盖；NS DT 保留现有两侧最小尺寸约束。

**痛点**

- 原 NS NorT/BT 使用 `76:24`，NS DT 使用 `58:42`，且旧的自动保存键可能继续恢复历史比例，导致首次使用或升级后不是 1:1。

**闭坑**

- 修改默认分割比例时必须检查 `minSize` 是否小于等于默认值；需要改变已有保存布局的默认行为时同步升级 `autoSaveId`，否则旧布局会覆盖新的默认比例。

**验证**

- 待运行 `npm run typecheck`、`npm run build` 和 `git diff --check`。
- 尚未在 Tauri 实际窗口拖动三张卡片的分割器并重启验证持久化效果。

### 2026-11-09：全局同步宿主语言支持数量

**亮点**

- `AGENTS.md`、`README.md` 与 `src-tauri/src/lib.rs` 已统一为宿主当前支持五种语言，并列出 `zh_CN`、`zh_TW`、`en_US`、`ja_JP`、`tr_TR`；插件文档保留 manifest 的 16 语言容量限制并明确其与宿主语言契约的边界。

**痛点**

- 运行时代码和翻译资源已经收敛为五种语言，但项目说明、启动注释及插件限制描述使用了容易混淆的“16 种语言”表述，可能让维护者误判宿主支持范围。

**闭坑**

- 修改语言数量说明时必须同时搜索根目录文档、Rust 启动注释、插件 manifest 文档和经验账本；插件的独立容量上限不得误改成宿主语言列表。

**验证**

- `npm run typecheck`、`git diff --check` 通过；全局搜索确认宿主文档和启动注释不再宣称支持 16 种语言，剩余 16 仅为插件 manifest 的独立容量上限。
- 未进行 Tauri 窗口内语言切换的人工验收；本次仅同步文档和注释，不改变运行时语言逻辑。

### 2026-11-09：跨进程图片联动规则边界

**亮点**

- 在 `.codex/rules/06-通信与数据获取规范.md` 区分 HiViewer 插件宿主快照输入与 LUXE 独立回传适配层；双向回传不依赖 HiViewer v1 尚未开放的 `host/*` callback。
- 规则将 Windows Named Pipe 设为原生进程通信的优先评估项，并要求与 loopback TCP/WebSocket、文件协议比较权限、断线、部署和测试成本。
- `.codex/rules/03-目录与架构规范.md`、`.codex/rules/08-数据库与状态管理规范.md` 明确绝对路径、`imageDir` workspace 目录匹配和既有 Zustand 索引更新边界。

**痛点**

- 当前 LUXE 没有跨进程消息服务或图片选择 API；HiViewer 插件指南中的 `ViewerSnapshot` 方向为宿主到插件，`selection.get()` 是固定快照，不能单独满足反向同步。
- 本次只新增架构规则，尚未实现协议、Named Pipe、插件包或安装包；传输方案和 HiViewer 双向行为尚未实测。

**闭坑**

- 实施前先定义版本、sourceInstance、sequence、绝对路径、ACK、未匹配结果及 remote-origin 标记；验证旧序号、重复事件和回环不会改变较新的选择。
- HiViewer 插件收到 `viewer/update` 后若要反向同步，应显式连接 LUXE 的独立适配层；不得调用未实现的宿主 callback。
- LUXE 仅按路径父目录定位唯一已扫描 workspace，并以 `ImageEntry.jpg_path` 找索引；零个或多个 workspace 命中均不得猜测或自动扫描。

**验证**

- `git diff --check`：通过。
- 未运行 typecheck、Rust 测试、插件构建/打包或 Tauri 安装包；本次变更只涉及规则与经验文档。
- 未在实际 HiViewer 与 LUXE 进程间验证双向切图。

### 2026-11-09：本地低内存环境的 Rust 编译边界与联动消息限流

**亮点**

- `.codex/rules/01-人设与开发准则.md`、`02-技术栈与核心库.md`、`04-核心铁律与避坑.md`、`AGENTS.md` 统一规定：本地只做 `npm run typecheck`、Node 22 脚本测试和不触发编译的 Rust 格式/静态检查；前端打包、Rust 编译/测试及 Windows 安装包交给 `.github/workflows/ci.yml` 和发布工作流。
- README、性能维护文档和本地状态文档同步改为 CI 产物验收，避免示例命令诱导本地执行 `cargo build/check/test` 或 `tauri:dev`。
- `src/services/imageSyncService.ts` 按 `sourceInstance + sequence` 拒绝重复/过期图片选择并限制来源缓存为 32 个；`src-tauri/src/image_sync.rs` 将 Named Pipe 单帧读取限制为 16 KiB，并限制每连接的来源序号表。

**痛点**

- 本机 Rust/Tauri 编译会造成高内存占用和资源释放滞后；本轮未执行 Cargo 编译或测试，因此新增 Rust 代码的 Windows 编译兼容性仍需 CI 结果确认。
- 全仓 `cargo fmt --check` 仍包含既有格式差异；只对本轮新增 `image_sync.rs` 与 `image_sync_cmds.rs` 执行格式化，避免无关格式噪声。

**闭坑**

- 后续 Rust 改动先运行 `rustfmt --check --edition 2021` 指向受影响文件，再提交让 GitHub Actions 执行 `cargo test --locked --manifest-path src-tauri/Cargo.toml`。
- 跨进程消息必须先做有界读取，再解析 JSON；前端必须在应用状态前按来源序号去重，且远程应用动作不能再次发布为本地选择。
- 插件/应用双向联动仍需从 CI 产物安装后，在真实 HiViewer 与 LUXE 进程间验收；类型检查和脚本测试不能替代该验收。

**验证**

- `npm run typecheck`：通过。
- `npm run release:test`：27 项通过。
- `rustfmt --check --edition 2021 src-tauri/src/image_sync.rs src-tauri/src/commands/image_sync_cmds.rs`：通过。
- `git diff --check`：通过。
- 未运行 `cargo build`、`cargo check`、`cargo test`、`npm run rust:test`、`npm run tauri:build` 或 `npm run tauri:dev`；未完成 CI 和真实双进程桌面验收。

### 2026-11-09：HiViewer 图片联动插件 CI 打包

**亮点**

- `plugins/luxe-image-sync/` 将能力限定为 HiViewer 快照驱动 LUXE、插件窗口按 A/D 控制 LUXE；manifest 声明 Windows x64 `bin/luxe-image-sync.exe`，`.github/workflows/plugin.yml` 在 Windows runner 编译并上传 `.hvp` 与 SHA-256。
- `scripts/plugin-package.mjs` 使用 Node 22 内置模块检查 manifest、资源路径、sidecar 和包预算，并生成根目录含 `checksums.json` 的 ZIP 格式 `.hvp`。
- 插件只允许从当前 HiViewer 快照列表选择路径，并以有界队列和逐帧 16 KiB Named Pipe 读取限制跨进程消息。

**痛点**

- 现有仓库文档曾引用缺失的 `plugins/tools/cli.mjs`，无法实际执行插件校验或打包；补充仓库内 Node 工具避免工作流依赖缺失 CLI。
- 本机没有 `gh` CLI，也没有 GitHub Actions API 授权工具；当前只能准备工作流，无法由终端触发或查看运行结果。
- 插件宿主与 LUXE 的 Named Pipe 行为尚未在桌面进程中实测，插件包构建也依赖新增 Actions 首次编译验证。

**闭坑**

- 插件发布前核对 `.hvp` 包根、manifest 平台和 sidecar 路径一致；从 Actions artifact 解压核对 `.hvp`、校验文件清单摘要，再通过 HiViewer“设置 → 自定义插件 → 从包安装”手动安装。
- 确认 HiViewer 当前版本接受生成的 `checksums.json` schema；如宿主校验拒绝安装，使用 HiViewer 仓库实际 pack CLI/格式修正打包器后重跑 CI。
- LUXE 必须先扫描唯一匹配目录；桌面验收覆盖 HiViewer 切图驱动 LUXE、插件 A/D 驱动 LUXE、LUXE 本地切图更新插件及 LUXE 离线重连。

**验证**

- 本轮待完成：Node 插件包检查/ZIP 可读性、npm typecheck、发布脚本测试、Rust 受影响文件 rustfmt、git diff --check。
- 未在本机运行任何 Cargo/Tauri 编译命令；Windows Rust 编译、插件包检查与 `.hvp` 生成交由 `.github/workflows/plugin.yml`。
### 2026-11-10：HiViewer 插件包 ZIP 与 checksum schema 修复

**亮点**

- `scripts/plugin-package.mjs` 生成标准 ZIP 本地文件头和中央目录，`checksums.json` 与 HiViewer 宿主要求的“相对路径到 SHA-256” map 一致；`.github/workflows/plugin.yml` 使用 Windows `Expand-Archive` 和 checksum map 检查验证最终 `.hvp`。

**痛点**

- 旧打包器在 ZIP 头中多写一个 `u16(0)`，HiViewer 报 `Invalid Central Directory header`；修正 ZIP 后，宿主继续暴露 checksum 从对象包装层到直接 map 的 schema 不兼容，说明仅检查 ZIP 头不能替代宿主源码 schema 验证。

**闭坑**

- 以后修改 `.hvp` 前必须同时检查 ZIP 标准解压、`manifest.json`、`checksums.json` 的字段结构和 HiViewer 实际安装错误；artifact 外层 ZIP 必须先解压，安装时选择内部 `.hvp`。

**验证**

- Windows 临时 fixture 使用 `Expand-Archive` 解出 4 个文件，确认 checksum map 覆盖全部 payload 且 SHA-256 无不匹配项。
- `npm run typecheck`、`node --check scripts/plugin-package.mjs`、`git diff --check` 通过；GitHub Actions 运行 `42743035184` 的插件编译、标准解压校验和 artifact 上传成功。
- 未在本机运行 Cargo/Tauri 编译，也未在本机 HiViewer 实际安装；最终宿主安装仍需使用最新 artifact 验收。

### 2026-11-10：HiViewer 多候选图片联动匹配

**亮点**

- `plugins/luxe-image-sync/native/src/main.rs` 将活动主图与测试机对应焦点图作为有序候选发送，`src-tauri/src/image_sync.rs` 保留旧 `imagePath` 并限制候选数量；`src/services/imageSyncService.ts` 优先对全部焦点候选精确路径匹配，再对全局唯一文件名回退，复用既有 `setExternalImageSelection` 和 TOML 加载流程。

**痛点**

- HiViewer `ViewerSnapshot.files` 是导航列表而非选择单元格集合，不能直接把全部列表当作当前多选；当前插件协议可可靠获得主焦点图和测试机焦点图，任意多选集合仍需宿主增加 selected paths 字段。

**闭坑**

- 新增跨进程候选字段时必须同时更新 TypeScript 类型、Rust envelope、插件 sidecar，并保留 `imagePath` 兼容；文件名回退必须要求全局唯一，歧义时保持原索引不动。

**验证**

- `npm run typecheck`、受影响 Rust 文件 `rustfmt --check`、插件 Rust `rustfmt --check`、`git diff --check` 均通过；GitHub Actions `42758868085` 与 `42758867958` 成功，artifact `luxe-image-sync-windows-x86_64` 已上传。

### 2026-11-10：插件窗口命令状态注入修复

**亮点**

- 插件 Tauri `select_image` 命令改为读取已注册的 `Arc<BridgeState>`，与 `.manage(state.clone())` 的实际类型一致；窗口新增 LUXE 连接状态和禁用态按钮，错误信息直接显示发送阶段。

**痛点**

- 旧包能启动并接收 HiViewer 快照，但 A/D 调用在 Tauri 命令解析阶段报 `state: not managed`，因此用户看到窗口却无法反向控制 LUXE。

**闭坑**

- Tauri 命令的 `State<T>` 必须与 `Builder.manage(...)` 注册的精确类型一致；使用 `Arc<T>` 管理共享后台状态时，命令签名必须使用 `State<Arc<T>>`。

**验证**

- `npm run typecheck`、插件 Rust `rustfmt --check`、`git diff --check` 均通过；没有运行本地 Cargo/Tauri 编译。`npm run plugin -- check plugins/luxe-image-sync` 因本地没有 CI 生成的 `bin/luxe-image-sync.exe` 而失败，完整包检查由 Actions 执行；`.hvp` 安装和按钮现场交互仍需用户验收。

### 2026-11-10：插件后台同步与测试机列路由

**亮点**

- manifest 收敛为单一 `sync` native-view 命令；插件窗口的关闭事件只隐藏窗口，sidecar 进程继续接收 HiViewer 快照；`testMachineColumnPath` 存在时只发送 `testMachineCurrentPath`，否则只发送主图焦点。
- Named Pipe 发送队列改为 Tokio `watch` 最新值通道，快速切图时新选择覆盖旧待发送内容，减少 LUXE 追赶过期图片的延迟。

**痛点**

- 旧 manifest 同时暴露 `view/open` 和 `viewer/update`，用户会看到两个实际打开同一窗口的入口；关闭 native 窗口还会结束宿主会话，导致后续快照无法抵达插件。

**闭坑**

- native-view 后台同步必须保证至少一个宿主会话持续存在；关闭 UI 应隐藏窗口而不是销毁进程。测试机列是否启用必须由 `testMachineColumnPath` 判断，不能把主图和测试机图同时作为同步候选。

**验证**

- 本轮运行 `npm run typecheck`、插件 Rust `rustfmt --check`、`git diff --check`；Rust/Tauri 编译、包检查和现场关闭窗口/快速切图验收交由 GitHub Actions 与 HiViewer 实机完成。

### 2026-11-10：HiViewer A/D 切图与快照更新顺序保护

**亮点**

- `plugins/luxe-image-sync/native/src/main.rs` 的 `select_image` 在同一个快照读锁周期内校验路径并写入发送队列，避免校验后新 HiViewer 快照先更新、旧 A/D 指令随后覆盖新选择。

**痛点**

- 旧流程在路径校验后释放快照读锁，再单独加锁写入队列；新快照与旧 A/D 指令的并发时序可能让旧选择最后入队。

**闭坑**

- `select_image` 的快照校验和入队必须处于同一个快照读锁保护周期；宿主更新快照后再入队，确保新快照选择拥有较新队列序号。

**验证**

- `npm run sync:test` 17 项通过，`npm run typecheck` 通过，受影响 Rust 文件 `rustfmt --check --edition 2021` 通过，插件 `bridge.js` 的 `node --check` 通过，`git diff --check` 通过。未运行 Cargo/Tauri 编译或测试；HiViewer 与 LUXE 桌面双向验收未执行。

### 2026-11-10：更新检查代理失败回退与版本清单校验

**亮点**

- `src/services/updateCheck.ts` 保留 Tauri updater 的签名更新路径；当 updater 因代理、清单或签名读取异常失败时，改为读取代理和 GitHub 直连的 `latest.json` 元数据，并返回 Release 手动更新入口，避免网络故障直接显示通用失败。
- 远端清单与当前版本比较前同时校验两侧稳定语义版本，异常版本不再被误判为“已是最新”。

**痛点**

- 旧流程只在 `check()` 返回空值时读取清单；`check()` 抛出网络或签名异常会直接结束，代理临时不可用时无法获得 Release 入口。

**闭坑**

- 元数据 fallback 只负责发现版本和打开 Release 页面，不执行未签名安装；实际下载与安装仍必须由 Tauri updater 完成签名校验。代理端点失败后才尝试 GitHub 直连，并记录两次请求错误。

**验证**

- `npm run release:test` 29 项通过，`npm run typecheck` 通过，`git diff --check` 通过。当前环境无法访问 GitHub/gh-proxy，未进行远端 `latest.json` 实时读取；桌面更新下载和安装未实测。

### 2026-11-10：收敛 GitHub Actions 为三条工作流

**亮点**

- `.github/workflows/` 保留 `ci.yml` 代码验证、`plugin.yml` HiViewer `.hvp` 构建、`release.yml` LUXE 正式发布三条职责独立的工作流；README 的触发条件、产物与发版步骤与实际 YAML 对齐。
- 删除 Star 事件触发并覆盖稳定 Release 资产的 `star-release.yml`，同步移除只供该流程使用的 `prepare-star-version` 脚本、测试和 `prepare-release.mjs` Star 分支。

**痛点**

- Star 工作流使用带预发布版本的构建产物替换稳定 Release 的安装包和 `latest.json`，让用户事件可以改变正式更新通道，且产生的行为与固定稳定 tag 的发版说明不一致。
- README 在许可声明之后残留英文 Star-triggered build 章节，工作流表和方案依据也继续描述已取消的覆盖行为。

**闭坑**

- 新增、删除或合并 workflow 时，同步检查 README 自动化流程、触发路径、artifact、脚本入口和 package scripts；正式 Release 资产只允许 `release.yml` 产生。

**验证**

- `npm run release:test` 24 项通过，`npm run typecheck`、`npm run version:check`、`git diff --check` 通过；`.github/workflows/` 仅剩 `ci.yml`、`plugin.yml` 和 `release.yml`，README、package scripts 与 scripts 中无 Star workflow/版本脚本引用。本次未触发远端 GitHub Actions。

### 2026-11-11：MTK JPEG 私有 EXIF 内置解析与 DP 兜底

**亮点**

- `src-tauri/src/image_scan/mtk_exif.rs` 依据 `MTK_3A_EXIF_Extraction_Guide.md` 接入 APP5/APP6/APP7、模块目录、版本/签名、分片 KV/顺序数组和 AF 重复值；以 `include_str!` 从 `src-tauri/resources/mtk_exif/headers/` 内嵌 18 份指南使用的 M149、Samsung A06、Redmi 14C 精确枚举资源，不复制完整约 25 MiB 的资源目录，也不增加 Python/DLL 运行时依赖。
- `metadata_source.rs` 让既有全字段、分组和按键 IPC 在缺少同名 TOML 时按需直接读取 JPEG，无需先点解析；已有 TOML 继续作为兼容覆盖。数据源路径/类型与文件签名隔离缓存，DP 生成 TOML 后可切换来源而不命中旧 JPEG 缓存。
- `image_scan/mod.rs` 在 SOS/EOI 停止、限制元数据/文本读取为 16 MiB，不解码像素；复用缓存并增加全字段 16 MiB、按键 8 MiB 的估算载荷预算，LRU 与 `trimMemory(true)` 代次清理保持一致，当前图片全字段缓存可直接提供批量所需键。
- 手动按钮只复制需要 DP 的图片；部分直接结果不落盘，避免下一次导入 DP 后被已有部分 TOML 挡住重试。`commands/image_cmds.rs` 限制元数据 2 个任务、手动解析 1 个任务；五种语言显示直接/兜底/未补全统计，目录刷新保留完成时的当前选择并隔离过期结果。

**痛点**

- 仓库没有真实 MTK JPEG 与 DebugParser 对照样本，无法在本地确认各固件字段逐项一致；未覆盖的签名/头文件仍需 DP 兜底。曾在实现阶段考虑落盘部分 TOML，但它会阻断以后配置 DP 的重试，最终改为只通过按需读取提供部分字段、不生成部分 sidecar。
- 解析任务不能由发起它的 React 组件负责共享收尾：切换 AE/Tone 会卸载旧组件；共用的图片选择代次还会被“配对选中同一路径”递增，导致正常元数据加载无法退出 loading。最终将刷新移入 `imageExifService.ts`，分离实际加载 `loadRevision`、共享内容 `metadataRevision` 与原有远端选择代次；EXIF 详情和会话缓存也必须带内容代次，否则同路径 DP 补全后仍显示旧字段。
- 项目规定本地不得运行 Cargo/Tauri 编译或测试；Rust 行为测试、真实 DP、桌面按钮与内存/CPU 降幅尚未实测。此次只执行了前端/Node 可观察回归与 Rust 静态检查，不把参考项目的历史样本结果当成本次验证。

**闭坑**

- 增加新 MTK 固件时，必须同时更新 `mtk_exif.rs` 的段签名/版本映射、对应 `headers/` 变体和真实 JPEG 对照；同名 ISP 头文件不能按文件名替代签名变体。
- 修改解析流程时检查已存在 TOML 保留、直接解析优先/EXIF 文本兜底、部分结果不落盘、同 stem 多图片拒绝猜测、DP 路径可选、临时目录清理及原子落盘。
- 共享 EXIF 任务跨切页仍须更新既有图片索引；新目录和真实 A→B→A 加载应隔离旧结果，但配对选中意图不应阻断加载收尾。运行 `scripts/image-exif.test.mjs`，检查同路径详情重读、内容代次和配对会话缓存。

**验证**

- `npm run typecheck`：通过。
- 隔离 Node 22.23.4 执行 `node --test scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/image-table-mapping.test.mjs src/views/mtk/isp6s/TablePane/*.test.mjs`：最终 57 项通过，含新增 8 项 EXIF 回归；新脚本已加入 `npm run sync:test` 的 CI 入口。
- 五份 EXIF 翻译键与统计插值：通过。18 份内嵌资源首次标签/索引对照通过；最终 Node 22 复核 18 份 UTF-8/路径/空白与 ISP 1649/1647 项变体通过，17 份仍可读取的参考头文件再次比对通过。最终复核时参考目录的 `ISP/variants/a56121c4/ISP_6_10_2.h` 已不可读取（ENOENT）；保留之前已复制并比对过的内嵌变体，未修改参考目录。
- `rustfmt --check --edition 2021`：新增 `mtk_exif.rs`、`metadata_source.rs`、`image_direct_exif.rs` 通过；旧 `mod.rs`、`image_cmds.rs`、`image_exif_parse.rs` 的 HEAD 与当前版本均报告全文件格式差异、无语法解析错误，未为本次功能重排无关代码。
- `git diff --check`：通过（仅报告工作树现有 LF/CRLF 转换提示）。
- 未运行 `cargo build/check/test`、`npm run rust:test`、`tauri:dev` 或桌面交互；真实 MTK 样本逐字段比对、DebugParser 兜底实机和内存/CPU 采样交由 GitHub Actions/Windows 桌面验收。

### 2026-11-11：原生 EXIF 目录与模块完整性边界补强

**亮点**

- `image_scan/mtk_exif.rs` 优先使用有界、对齐的有效目录长度，不再将首个模块的零值推测为额外目录记录；备用模块数和保留字扫描均有界。数组读取在有效模块偏移表下限制到所属容器，不借用后续容器填充枚举。
- AWB/ISP 顺序数组要求精确枚举的全部数值；未找到完整数组时将不完整状态传到 `needs_fallback`，即使 AE 能解析也不将结果落盘为完整 TOML。
- 重复同模块目录声明不再以首条胜出，重复 index-0 KV 数据块不再跨块覆盖；受影响模块停止命名解码，块版本与所选头文件版本保持一致。未知非零 APP5/6/7 声明已在此前修订中保留兜底资格，本轮增加回归保护。

**痛点**

- 旧 `max(目录头长度, 保留字扫描长度)` 会在合法 8 容器 APP7 中吞掉全零 ISP 数组的版本锚点；只用 2 容器或首批字段非零的 fixture 看不到该边界。
- 旧数组读取的 `min(剩余字数, 枚举字数)` 加最小标签数阈值会将截短块当成完整结果；只返回空字段也不够，若 AE 正常仍会写出不完整 sidecar，因此必须传播模块失败状态。
- 重复声明的首个枚举与分片合并后保留的后块数值可能来自不同版本；对于当前按模块展平的 IPC，拒绝猜测比输出看似合理的错误字段更安全。

**闭坑**

- 修改目录识别时同时检查目录头长度、模块数、首个模块零值和容器偏移，不把首个偏移值当成目录扫描长度。修改顺序数组时覆盖“短块 + 足量后续填充”，并检查 AE 成功时仍保持 partial。
- 修改 KV 链接或目录去重时同时覆盖同版本/不同版本的多个 index-0 块及重复声明。`image_direct_exif.rs` 应确认部分结果不生成 TOML，后来添加 `.jpg.exif` 后仍能完成兜底并切换缓存源。

**验证**

- `rustfmt --check --edition 2021 src-tauri/src/image_scan/mtk_exif.rs src-tauri/src/image_scan/metadata_source.rs src-tauri/tests/image_direct_exif.rs`：通过。
- `npm run typecheck`：通过；隔离 Node 22.23.4 重跑图片联动、工作区、EXIF、列映射与表格用例：57 项通过。
- 新增 7 个 Rust 单元测试和 1 个 Rust 集成测试，等待 `.github/workflows/ci.yml` 执行；未在本地运行 Cargo/Tauri 编译或测试，未使用真实 JPEG 或 DP 实机验收。
- `git diff --check` 和未跟踪文件空白检查：通过，仅有仓库既有 CRLF 转换提示；未新增密钥、构建产物或本地状态文件。

### 2026-11-11：共享 EXIF 任务的工作区选择与内容代次收敛

**亮点**

- `src/services/imageExifService.ts` 将进度订阅改为每个调用方独立的监听集合，并支持视图通过 `AbortSignal` 主动解绑；AE Basic 或 ToneMap 卸载不会覆盖另一页的进度回调，也不会让已卸载组件闭包一直挂在长任务上。任务仍只保留进行中的 Promise，完成后清空监听并释放工作区槽位，不缓存图片或完成结果。
- EXIF 刷新携带发起任务的 workspace key，完成时优先保留该视图的最新图片选择；`src/stores/mtkStore.ts` 的 `metadataRevision` 在目录/条目刷新时递增，单纯切换当前图片不递增，避免同路径会话和 EXIF 详情缓存显示旧数据。
- EXIF 搜索、历史、空状态和进度的用户可见文本统一进入五份翻译资源，并保持 Rust 内嵌头文件与 Tauri resource 清单的既有发布配置一致。

**痛点**

- AE Basic 和 ToneMap 共用一个 `imageDir`，但 `imageSelection` 允许两页在关闭同步时各自选图；仅使用全局 `image.current` 会让后台刷新完成后错误地偏向另一页。原先同目录重新扫描也没有内容代次，旧的同路径会话缓存可以继续命中。
- 共享任务只有一个 `onProgress` 回调时，后挂载的页面会抢走前一个页面的回调；页面切换期间若不隔离回调，过期组件仍可能收到任务进度。

**闭坑**

- 新增共享异步任务时，任务状态、监听器和视图选择意图分开管理：监听器使用集合，视图卸载通过 `AbortSignal` 解绑，任务结束再清理剩余订阅；完成选择使用稳定 workspace key，并验证路径仍在刷新前后的条目中；数据集刷新才递增 `metadataRevision`，普通 selection load 不触发内容失效。
- 修改 `setImageDir` 时不要把 selection patch 同时当作条目刷新；调用方若替换 `entries` 或目录必须允许内容代次变化。新增或迁移 EXIF 头文件时同时核对 `include_str!` 路径与 Tauri resource 清单。

**验证**

- `npm run typecheck`：通过。
- `npm run sync:test`：28 项通过，覆盖共享任务双回调、卸载订阅解绑、发起视图选择保留、数据集代次与既有联动/工作区回归。
- Node JSON 校验：五份翻译资源与 `src-tauri/tauri.conf.json` 解析通过。
- `rustfmt --check --edition 2021`：新增 `mtk_exif.rs`、`metadata_source.rs`、`image_direct_exif.rs` 的既有检查通过；`mod.rs`、`image_cmds.rs`、`image_exif_parse.rs` 仍报告仓库既有全文件格式差异，未为本轮重排无关代码。
- `git diff --check`：通过，仅报告工作区既有 LF/CRLF 转换提示。未运行 Cargo 编译/测试、Tauri 构建或桌面交互验收；真实 JPEG、DebugParser 和性能采样仍需 CI/Windows x64 产物验证。

### 2026-11-11：JPEG→TOML 刷新时的字段请求与列表代次隔离

**亮点**

- `src/ipc/imageScan.ts` 的 `loadImageTomlFieldsBatchShared` 强制接收 `{ entries, revision }`；以索引弱引用分组，并将内容代次、键和路径组成合并身份。进行中请求成功或失败后释放槽位，不保留完成结果，不向 Rust IPC 添加参数，也不改变现有缓存预算。
- `TablePane.tsx` 的可见行与预取请求在布局提交/卸载时同步失效，每代持有独立 loading 集合；旧成功、旧失败和旧 `finally` 均不能回填新缓存或清除新请求标记。缓存恢复仍放在普通 effect 中，避免把全目录遍历放入阻塞绘制的 layout effect。
- 分类、排序、Apply、`ImagePane.tsx`、`ChartMapMode.tsx` 和 `ToneChartMapMode.tsx` 传递同一内容代次；即使索引数组未替换，热力图和已解析 Apply 数据也不会被当成新内容。排序的异步完成随卸载失效。

**痛点**

- 后端以 JPEG/TOML 来源区分缓存并不足以保证前端刷新：原合并键只有路径和字段，新的 effect 会复用仍在进行的旧 JPEG 请求。列表原来只检查 keySignature，原地刷新时甚至不会重新运行字段 effect，旧请求也能写入已经重置的局部缓存。
- 仅忽略旧 `then` 不够：旧 `catch` 可写空行，旧 `finally` 可删除新代次正在使用的路径标记；仅在每个滚动 effect cleanup 中取消请求也会丢弃仍可复用的同代结果。因此分别隔离数据集代次与可见窗口变化。

**闭坑**

- 字段合并必须同时校验索引身份和内容代次；所有调用方必须提供上下文，不能只给路径和键。缓存写入、失败回退、loading 清理与组件卸载都要检查对应生命周期，普通同代滚动仍允许回填有预算的缓存。
- `scripts/image-exif.test.mjs` 通过 TypeScript AST 提取实际列表和热力图加载 effect 执行回归，不用另一份状态机模拟实现；保留“同路径/同键/只变 revision”“换 entries”“旧失败后返回”“卸载后返回”及旧请求不得移除新请求槽位的用例。

**验证**

- 修复前隔离 Node 22.23.4 运行新增回归：11 项既有用例通过、5 项新增用例失败，复现了跨代合并和刷新后未重新发起字段读取；修复并扩展后 EXIF 脚本 20 项通过（新增 9 项）。
- `npm run typecheck`、`npm run sync:test`（37 项）、`npm run version:check`：通过。
- 隔离 Node 22.23.4 执行 `node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/image-table-mapping.test.mjs src/views/mtk/isp6s/TablePane/*.test.mjs`：69 项通过。
- `git diff --check`：通过，仅有既有 LF/CRLF 转换提示。本条只覆盖前端字段链路；未执行 Rust 编译/测试或 Tauri/Windows 桌面交互验收，不将回归测试通过表述为性能降幅或真实 DP/JPEG 字段已验收。

### 2026-11-12：EXIF 声明容器归属与空模块兜底修复

**亮点**

- `src-tauri/src/image_scan/mtk_exif.rs` 的 `Declaration` 保留自身 APP 段和目录序号对应的 payload，AWB/ISP 顺序数组只在该模块所属容器内搜索。空 payload 不再从范围列表过滤，避免后续模块序号前移；非法多容器偏移不再退化为整段数组搜索，单声明单容器旧布局继续兼容。
- 模块解码结果为空时显式传播 `needs_fallback`；AF 查找首条锚点前确认其数值完整，避免只含版本和 key 的截断块被输出成成功模块。其他支持字段可继续按需读取，手动导出不会落成不完整 TOML 阻断 DP 重试。
- 新增 7 个 Rust 单元测试和 2 个集成测试：包含 ISP/AWB 内部伪版本交叉命中、空范围槽位、非法偏移、多个 APP 段归属，以及 AE 正常但 AF/Common/MFNR 缺失/截断时不落盘并可后续文本兜底（含第 5 代场景）。

**痛点**

- 原数组读取仅要求候选落在任意合法 payload，无法证明字段属于当前模块：短 ISP 后的完整 AWB 普通字段恰好含 ISP 版本和零值时，可能被重新命名为完整 `SW_LCE_*` 字段；两个模块都是支持版本，不能依赖未知模块自动触发兜底。
- AF/Common/MFNR 的失败分支返回空向量并被包装成 `Some`，通用调用方却把它当成功。只要 AE 正常即可生成只有 AE 的 TOML，之后有完整 `.jpg.exif` 也会因已有 TOML 被跳过；必须在解码结果层修复完整性，而不只是隐藏空标签。

**闭坑**

- 修改容器解析必须保留目录记录原始序号、空容器槽位与所属 APP 段。验证“某个容器剩余空间够长”不能代替验证“该声明拥有该容器”；不要在非法 offset 表下偷偷退回整段搜索。
- 修改模块返回值时同时检查空字段、截断首条记录与 `needs_fallback`，并让 `image_direct_exif.rs` 证明不生成部分 sidecar、后续 `.jpg.exif` 可补全且缓存正确切换源。

**验证**

- `rustfmt --check --edition 2021 src-tauri/src/image_scan/mtk_exif.rs src-tauri/src/image_scan/metadata_source.rs src-tauri/tests/image_direct_exif.rs`：通过。
- 已核对上述新增测试与实际公开加载/导出入口的断言；Rust 测试未在本地执行，等待 `.github/workflows/ci.yml`。审计阶段的 Python `-I` 逻辑镜像只用于展示旧算法的候选误选，不当作修复后的 Rust 行为实测。
- 前端 `npm run typecheck`、`npm run sync:test`（37 项）、`npm run version:check` 通过；隔离 Node 22.23.4 扩展回归 69 项通过。`git diff --check` 与未跟踪文本行尾空白检查通过，只有既有 LF/CRLF 提示。
- 未运行 Cargo/Tauri 编译、构建或开发服务器；真实 JPEG 逐字段对照、真实 DebugParser 调用、桌面交互和性能采样仍未验收。

### 2026-11-12：EXIF 模块导航、AE_Table 与 Detail 来源契约

**亮点**

- `src/types/ipc.ts`、`src/ipc/imageScan.ts` 与 `src-tauri/src/image_scan/exif_document.rs` 增加结构化的 `load_image_exif` 契约，复用原 2 任务元数据队列，不增加详情缓存、工作区持久状态或 capability 权限。旧的字段、批量和分组 API 保持兼容。
- `ExifTable.tsx`、`ExifMetadataViews.tsx`、`ExifRows.tsx`、`exifPresentation.ts` 将模块导航、普通虚拟字段表、单块/全部统计矩阵及七列诊断分开；只挂载当前子页。搜索不移除导航，DP 的 ISP_HW_*/MF/CMN/RESVA 等节按模块合并但保留原始字段前缀；矩阵通过等宽文本保留形状和全部数值，TOML 排序不会把 15×15 放到 5×5 之前。
- EXIF 来源区分实际 JPEG 直读、DP 生成的 TOML、内置解析导出的 TOML 与来源未知的旧 TOML。新导出写入 `[__luxe_exif]` schema 1；没有记录时不根据文件扩展名猜生成工具，也不拿图片的诊断/统计混充 TOML 内容。
- `debug_parser_to_toml` 单独处理 `[AE_Table]` 下的 `<<块名>>` 纯数字行，保留第 5 代含空格的块名和重复 AF 值。来源节、统计形状和数值不进入扁平关键字命名空间，避免 `parser`、`rows`、`values` 等通用叶名遮住真实图片字段。
- `src-tauri/build.rs` 自动收集 13 模块的 353 份第 5/6 代头文件（22,037,931 字节），以固定预算嵌入；`mtk_headers.rs` 按版本、签名、受限条件枚举选择真实索引，不再手写 18 份匹配表。头文件向量随单次读取释放，没有全目录枚举缓存；保留 Samsung 精确变体，显式拒绝 13 份已知无效定义，资源审计进入 CI 既有 `sync:test` 入口。

**痛点**

- 普通 `TAG:value` 转换器无法提取没有冒号的统计网格；已有 TOML 如果此前已经丢弃这些行，不能靠界面修改恢复数据。旧 TOML 也没有足以证明生成工具的来源标记，因此必须如实显示“生成来源未记录”。
- 头文件“已匹配”、模块“已解码”、版本识别来源与标签读取来源是不同维度。参考 IPEParser 的旧指南已删除，当前 ISP 同名版本采用签名条件枚举；不能继续把旧指南中的 variants 路径和历史测试数量当作当前实现或本次实测。
- 合并 DP 子节后，显示键带上原始节前缀会改变 `^SW_LCE_` 等已收藏正则的匹配位置；字段搜索同时匹配完整路径与裸标签，保留来源可读性而不破坏原有锚定搜索。
- 统计内容及来源数组会触发原快读器的完整 TOML 回退，也可能让全字段叶名别名污染列表。快读入口须识别保留节/数组表与根级 dotted key；新增测试必须先请求按键字段，再读取全字段，避免已有全字段缓存遮住快读回归。
- 收尾发现 type10 统计头不足 16 字节、尺寸未知或 revision 未支持时，若只是跳过统计而不标记未补全，同图正常 AE 会让导出被误判完整。`mtk_ae_tables.rs` 对已识别统计族的这些失败显式传播 `incomplete`；新增单元与公开导出集成断言，保证有正常 AE 的图片也不会落下遮住 DP 重试的部分 TOML（Rust 行为待 CI）。

**闭坑**

- 修改详情契约同时检查 Rust 导出类型、`src/types/ipc.ts`、IPC 封装、命令注册和 capability；检查切图/同路径 revision/卸载后的迟到结果、搜索不隐藏 Detail、未知版本仍可诊断、已有 TOML 的显式覆盖与原字段缓存切源。
- 修改统计必须校验真实形状、值数量和边界；type8 的 u24 直方图、type10 的通道容量与实际 6×8，以及第 5 代枚举声明但缺失的数据不能混用。缺失块不伪造零矩阵，来源未知不伪造 DP 归属。
- 新增 `.h` 只意味着增加候选枚举，不能代表所有新布局或所有资源版本已支持。头文件匹配与解码状态分开；Rust 合成行为测试仍由 CI 执行，真实私有 EXIF 需同一 JPEG 的原生输出对照。

**验证**

- `npm run typecheck`：通过。隔离 Node 22.23.5 执行 `npx --yes --package=node@22 -c "npm run sync:test"`：48 项通过；EXIF 脚本为 27 项，包含来源、固定导航、诊断过滤、DP 节别名/锚定搜索、矩阵完整性/顺序与统计块选择的实际组件/逻辑回归；新增 4 项头文件资源审计一并通过。
- 隔离 Node 22.23.5 执行 `node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs scripts/image-table-mapping.test.mjs src/views/mtk/isp6s/TablePane/*.test.mjs`：80 项通过。`npm run version:check`：通过。
- `rustfmt --check --edition 2021 --config skip_children=true` 检查 `build.rs`、`mtk_exif.rs`、`mtk_headers.rs`、`mtk_ae_tables.rs`、`exif_document.rs`、`metadata_source.rs`、`image_exif_details.rs`、`image_direct_exif.rs`：通过；修改过的 `mod.rs`、`image_cmds.rs`、`lib.rs` 用 `rustfmt --emit stdout --edition 2021 --config skip_children=true` 非编译静态解析通过。新增 Rust 集成测试覆盖来源切换、未知旧 TOML、DP 统计/重复值、未知版本诊断、保留节不能污染字段命名空间，以及正常 AE 不得遮住 type10 未补全统计，尚未执行。
- `git diff --check`：通过，仅有既有 LF/CRLF 转换提示；367 个未跟踪文件的文本行尾空白检查通过，未发现新增禁止产物、updater 私钥/密码或本地 `state.toml` 文件名。
- 未运行 Cargo/Tauri 编译、Rust 测试、前端打包或桌面交互验收；未生成实际窗口截图。真实 JPEG、DebugParser.exe、安装包、深浅主题/滚动交互和分进程性能采样仍需 GitHub Actions 产物或用户桌面验收。

### 2026-11-12：移除嵌入枚举的安装资源重复副本

**亮点**

- `src-tauri/tauri.conf.json` 的 `bundle.resources` 移除 `resources/mtk_exif/headers/**/*`，保留翻译和三个运行期 TOML；353 份头文件继续由 `build.rs` 的 `include_str!` 嵌入，不额外部署一份 22,037,931 字节原始头文件库。`scripts/mtk-headers.test.mjs` 的打包断言同时检查头文件及其目录祖先，防止以后用宽泛资源 glob 或父目录递归复制重新引入副本。

**痛点**

- 枚举从磁盘资源改成编译嵌入后，旧 Tauri resources glob 仍保留，造成同一数据既进入二进制又作为安装资源复制。仅检查 glob 字符串是否含 `mtk_exif` 不足以拦截 `resources/**/*` 之类的间接重复；安装包压缩后的体积变化不能用原始文件字节数冒充实测。

**闭坑**

- 改动资源清单前确认运行期仅引用内嵌 `HEADER_SOURCES`、没有磁盘头文件读入入口；运行资源打包审计，确保翻译与配置仍保留、宽泛目录/文件匹配均会被拦截。updater 的代理、公钥和版本不在本次调整范围。

**验证**

- Node 22.23.5 执行 `node --test --test-reporter=spec scripts/mtk-headers.test.mjs`：4 项通过，含递归父目录/宽泛 glob 检测；`npm run version:check`、`npm run typecheck`：通过。
- Node 22.23.5 重跑原 80 项扩展回归（`--test-reporter=dot`）：80 项通过；`git diff --check`：通过，仅有既有 LF/CRLF 提示。
- 未进行 Rust/Tauri 构建或安装包大小实测；实际产物及桌面验收仍等待 GitHub Actions/用户环境。

### 2026-11-12：EXIF 左置、空模块导航收敛与安全清理/真实进度

**亮点**

- `Isp6sAeVisual.tsx` 把 AE Basic 与 ToneMap 的 EXIF 标签排到最左侧，保留原标签 ID、默认选择和滚动会话；`exifPresentation.ts` 仅为实际字段与有效统计生成导航，未解码/仅识别版本的模块保留在 Detail。`ExifMetadataViews.tsx` 移除识别来源列，六列共用布局；来源路径不占用行内空间，改为来源徽标的悬浮提示。
- `TablePane.tsx` 的 EXIF 图标使用 Fluent `Menu openOnContext`：左键进入 DebugParser 覆盖确认，右键进入 JPEG 直读补缺合并；两种写入模式清晰分离，不提供删除 TOML/EXIF 的入口。`imageExifService.ts` 复用共享刷新，目录身份/加载代次变化时旧结果不能覆盖新工作区。
- `mtk_exif.rs`、`metadata_source.rs`、`exif_document.rs` 与 `load_image_toml_with_progress` 在真实读取/模块/统计/结果投影步骤上发出 Channel 进度；`MetadataProgress.tsx` 统一当前图片、EXIF 详情和既有目录解析的 Fluent 进度条。排队不确定、缓存直接完成，不引入计时器、模拟百分比、额外图片缓存或强制全目录预解析。

**痛点**

- 匹配头文件/识别版本并不意味着有字段；用诊断行建立导航会产生 Sensor/MFNR/N3D 等空页面。现在以实际 payload 字段和通过形状验证的统计建立标签，仍保留失败诊断方便排查。
- 本轮不再提供删除文件操作，右键只做 JPEG→TOML 补缺合并，避免误删用户手工 TOML/EXIF；左键 DP 覆盖在目录级确认后执行，并由后端保留写失败原文件。- `Option<Channel<T>>` 不能按普通 serde 参数推导，编辑器给出 `CommandArg`/`Deserialize` 错误；最终 Rust 命令接收具体 Channel，TypeScript 包装始终提供通道，无订阅方时使用空回调，原有 TS 调用方式保持兼容。旧请求的 Channel 回调与 Promise 结果须一起失效，否则只隔离结果仍可能让旧 JPEG 进度回写新图片。

**闭坑**

- 清理只能经“只读预览→明确确认→执行前重验→受限删除→清缓存与共享刷新”；确认后换目录拒绝执行，已发出请求允许完成但不得刷新新工作区。不得在本次开发或验收中真实删除用户目录内容。
- 后端清理与 EXIF 写出复用 `EXIF_TASKS`，命令结束调用 `clear_memory_caches()` 防止旧读取回填；前端仅刷新同一索引快照。检查清理失败/部分失败后任务标记释放、选择保留、同路径详情与列表/热力图重新读取。
- 读取进度是工作单位而非字节或耗时百分比；每条成功/失败回调、缓存命中、切图、同路径 revision、完成后迟到消息和卸载都要有回归。新增权限不需要扩大 capability，五语言文案与参数插值保持一致。

**验证**

- `npm run typecheck`：通过；Node 22.23.5 执行同步入口同四脚本 `node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs`：61 项通过（EXIF 为 40 项）；加上列映射与 `TablePane/*.test.mjs` 的扩展回归：93 项通过。新增 Node 回归执行实际组件/共享服务/工作区读取 effect，覆盖标签顺序、空模块、六列对齐、路径只进 tooltip、右键范围、确认取消、失败刷新与过期进度。
- `npm run version:check`：通过。`rustfmt --check --edition 2021 --config skip_children=true` 检查 `metadata_import.rs`、`metadata_pipeline_tests.rs`、`mtk_exif.rs`、`metadata_source.rs`、`exif_document.rs`、`image_prepared_reads.rs`：通过；`mod.rs`、`image_cmds.rs`、`lib.rs` 经 `rustfmt --emit stdout --edition 2021 --config skip_children=true` 非编译静态解析通过。
- `git diff --check`：通过，仅有既有 LF/CRLF 提示；371 个未跟踪文件文本行尾空白检查通过，没有新增禁止的生成产物、updater 私钥/密码或本地 state.toml 文件名。
- 新增 Rust 对账/DP pipeline fixture 测试覆盖自动复用、native 合并、DP 强制覆盖、空/失败输出、原子写入、临时目录隔离、图片变化和 source 选择；进度集成用例覆盖真实步骤与失败不得报告成功，均未本地执行，等待 CI。
- 未运行 Cargo/Tauri 编译、Rust 行为测试、前端打包或实际窗口验收；未生成本轮桌面截图，也未对用户真实图片执行删除。右键菜单、确认对话框、悬浮提示、真实 JPEG/DP 进度和 Windows 删除句柄行为仍需 GitHub Actions 产物/用户桌面验收。

### 2026-11-12：导入期 JPEG 优先对账与统一 TOML 磁盘缓存

**亮点**

- `src-tauri/src/image_scan/metadata_import.rs` 新增 `prepare_image_metadata`，逐图处理、只保留单图结果；有旧 TOML 也先核验 JPEG，实际字段身份、值类型/重复数组基数和完整统计块形状构成严格超集时才升级，不能只比总条数。等量/缺字段/未知节保留旧数据，已读 partial 以真实 `needs_fallback` 落盘，普通 JPEG/PNG 可保存 metadata-only 失败状态，后续点击不重复解码。
- 自动导入优先复用合法 TOML，不再计算或依赖全量准备指纹；仅右键 native merge 主动读取 JPEG，固定 Rayon 1–2 worker 和有界完成通道。不新增长期全目录内存缓存。
- `MtkView.tsx` 的导入与启动恢复统一调用 `imageExifService.ts::prepareWorkspaceImageDirectory`，目录全部准备后才发布 entries。进度/摘要/任务状态属于共享 `imageDir`，同任务去重、切 AE/Tone/卸载后仍完成收尾；旧目录/旧加载代次回调不能写回新数据集，普通点击不再创建 JPEG 进度通道。`src-tauri/src/commands/image_cmds.rs` 的字段/批量字段/分组/详情全部调用严格 prepared TOML 投影，即使文件缺失也不退回隐式 JPEG。
- `exif_document.rs` 与 `src/types/ipc.ts` 统一输出当前 TOML 的 parser/content_mode 来源；`ExifMetadataViews.tsx` 只在 Detail 显示一个描述性来源徽标，不再显示首次/最新历史。`ExifTable.tsx` 将白底内置搜索栏放回模块标签上方，轻品牌色标签/交替行通过语义令牌跟随主题，普通字段列标题保留无障碍文本但不占一行。
- 手动 `parse_debug_parser_directory` 是左键 DP 权威覆盖：同批复用目录 scope/inventory、使用新空临时输入、只采用本次生成的 payload。右键 `merge_image_metadata` 是 JPEG 补缺合并：已有值和未知节优先，只有有效增量原子写入。两者均不删除图片或用户已有 EXIF，失败保留原 TOML。

**痛点**

- 原先详情每次挂载都会重新解码同一 JPEG，工作区字段和详情各自展示进度；仅去掉进度条不能减少解析。必须在导入期统一保存并把全部 UI 投影约束为 TOML-only，写失败或外部删除时也不能偷偷回读 JPEG。
- 把 partial 直接保存为已有 TOML 会被原“文件存在即跳过”逻辑锁死。需要持久化未补全状态、手动任务显式纳入、DP 仅补缺且保留 JPEG 权威值；失败/未知结果也要有签名，避免同一不支持图片每次点击重复尝试，而头文件/策略升级又必须自动失效旧签名。
- 根级 `AE_TAG_*` 与 `[AE]` 字段若按原始路径比较会永远互不覆盖，兜底合并还可能生成裸键/嵌套键重复并让大小写别名结果不一致。仅对明确标签前缀进行模块归一化，保留未知原节；DP合并把同一身份放回唯一旧位置，不用新值改写既有裸键/嵌套值。
- 自动覆盖前需保护旧文件并发编辑、只读/占用、损坏/非UTF8/超限、同stem多图片和link/reparse。实现保持明确失败，使用有界已检查句柄读取、`create_new` 临时文件+sync、已有文件原子rename/新文件no-clobber发布，不remove后重建，不把写入失败表述为缓存已建立。

**闭坑**

- 任何新的页面/字段读取都走 `src/ipc/imageScan.ts` 严格 TOML 命令；不要把底层为兼容测试保留的显式lazy JPEG helper重新接回普通点击。准备完成前不发布旧entries供列表/热力图抢读。
- 覆盖比较须忽略 AE_DISPLAY/Detail/来源元信息的“数量优势”，但不能丢失未知旧业务字段、缩短AF重复项或用部分统计覆盖完整块。已有真实读取失败/损坏文件不得当空文件覆写，具体边界以Rust临时fixture测试为准。
- 自动导入不因头文件或策略变化自动重扫已有 TOML；用户需要右键主动复查 JPEG。Detail 只显示当前 TOML 的 parser/content_mode；普通切图不重新读取图片。磁盘 TOML 复用不是性能测量结果。

**验证**

- `npm run typecheck`、`npm run version:check`：通过。Node 22.23.5 执行同步入口同四脚本：66 项通过（EXIF 45 项），加列映射与 `TablePane/*.test.mjs` 的扩展回归：98 项通过。实际组件/入口/服务回归覆盖搜索置顶、普通点击无进度通道、当前来源徽标、TOML优先复用、JPEG合并/DP覆盖、准备去重与切页收尾、迟到进度、失败重试、目录替换及原字段/联动隔离。
- `rustfmt --check --edition 2021 --config skip_children=true` 对 `build.rs`、`metadata_import.rs`、`metadata_source.rs`、`exif_document.rs`、`image_metadata_import.rs`、`image_prepared_reads.rs`：通过；`mod.rs`、`image_cmds.rs`、`lib.rs` 以 `rustfmt --emit stdout` 非编译静态解析通过。新Rust测试包含自动TOML复用、缺失时native生成、右键补缺合并、左键DP权威覆盖、单图进度/工作线程、严格TOML投影及裸键身份边界，尚未执行，交CI。
- `git diff --check`：通过，仅有既有 LF/CRLF 提示；374 个未跟踪文件的文本行尾空白检查通过，没有新增禁止生成产物、updater 私钥/密码或本地 state.toml 文件名。
- 未运行 Cargo/Tauri 编译、Rust 行为测试、前端打包或桌面交互；没有在用户真实目录运行准备/合并/覆盖，也未生成实际窗口截图。真实 JPEG/DebugParser逐字段对照、安装包与深浅主题/进度体验、Windows原子写行为和内存/响应耗时仍需GitHub Actions产物或用户桌面验收。

### 2026-11-12：EXIF TOML优先复用、JPEG补缺与DP权威覆盖及有界加速

**亮点**

- `metadata_import.rs` 将自动导入改为合法已有 TOML 直接复用（来源/字节不变、cached计数），仅缺失文件才native生成；去掉原全量指纹与既有文件背后的JPEG复查，`build.rs` 同步移除不再使用的源码/头库指纹计算。手动 `merge_image_metadata` 才主动native读取、保留旧值/重复数组前缀/未知节/统计块并补缺，无有效增量不写。新文件直接root写来源，仅native文本parse一次、最终serialize一次；不盲目升级当前 `toml 0.8.2`。
- 元数据处理复用 `Rayon 1.10.0` 固定1–2 worker池，每worker循环处理一图、有界channel只传完成消息，调用线程单调汇总进度；没有每图无限spawn或全目录完整payload collect。可观察批次日志包含operation、total、reused、native_parsed、written、failed与elapsed_ms，不将代码改动当作已测性能结果。
- `mod.rs::read_jpeg_metadata` 在SOS/EOI停止，只保留APP5/6/7并seek跳过标准EXIF/缩略图/像素表。`mtk_exif.rs` 与 `mtk_ae_tables.rs` 用锁定 `memchr 2.8.0` 运行时CPU分派的有界word搜索替代逐字节候选比较；保持未对齐/重叠命中与完整尾部/容器校验，不强制AVX2或target-cpu=native。type8优先标准尺寸候选但不再对APP6做两遍全扫，数值数组直接写String、KV分片复用map。
- `mtk_headers.rs` 每次inspection用至多16身份/2MiB估算枚举向量的局部缓存复用infer→resolve、重复声明及失败解析，调用结束释放；缓存key含实际头路径和签名，不混淆ISP1649/1647布局。候选选择不再构造多份Vec，枚举索引为有界向量、先前符号为哈希查找。
- `parse_image_exif` 命令接到新的 `parse_debug_parser_directory`：左键明确确认后强制fresh工具解析，不native解码、不借旧sidecar、不跳过已有完整TOML；同批 `DebugParserMetadataWriter` 只扫描/固定目录一次，逐图预检、成功只用新DP业务覆盖，坏/空输出或写失败保留原文件。右键菜单变为当前/全部/已选图片JPEG比较合并，旧删除TOML/EXIF的commands、IPC、services、组件、Rust实现和测试已移除。
- `ExifMetadataViews.tsx` 仅显示描述性来源徽标，区分读TOML及内容来自native/native_merge/DP replace/旧未知/metadata-only，取消首次/最新来源字段；新TOML保留schema1的parser/content_mode/needs_fallback，旧history兼容但不展示。五语言文案、类型和capability边界核对，未扩大权限。CI可选手动参数metadata_benchmarks会用release运行ignored benchmark_ fixture，默认正常CI不运行基准。

**痛点**

- 首次导入原流程的可确认浪费不仅是串行读取，还包括已存在TOML背后的native复查、多轮TOML stamp/serialize/parse、全payload指纹和重复段扫描；仅换TOML库或加线程不会去掉这些工作。TurboJPEG require-simd属于像素预览，不是私有EXIF APP元数据加速。
- 用户本轮把左键由“补缺”改成“DP权威覆盖”、右键由“删除”改为“native合并”，两种写语义必须分离。JPEG同键不改旧值、DP成功则不保留旧业务；旧文件缺来源不能猜为DP，已有partial/metadata-only必须忠实显示兜底资格。
- 两线程会让单图中间对象最多两份，SIMD也只加速候选查找，不代表读取硬盘本身AVX2加速。局部cache对大header失败/变体要有上限，不能为提速降低重复声明、完整枚举跨度或所属payload校验。真实Windows字段、工具及吞吐仍待CI/桌面采样。

**闭坑**

- 自动导入valid TOML必须字节不变、无JPEG读取、无来源历史重戳；手动native merge才重试未知/旧固件。添加头文件后不会自动重扫全部已有TOML，需右键主动复查，不把不再使用的准备签名接回热路径。
- DP覆盖只能使用本次新空临时目录中的正常输出，空/失败不能清空已有TOML；只读/占用/链接/同stem/超限/并发改动保护均保留，损坏旧文本只在明确DP替换中允许覆盖。主线程metadata_pipeline_tests通过注入工具回调验证，不在开发时执行真实用户工具或写真实图片目录。
- 新增memchr直接依赖复用锁文件已有2.8.0，手工同步Cargo root依赖、AGENTS与02技术表，不本地运行Cargo；编译/ABI/行为结果须由CI确认。版本表不根据清单范围猜实际版本。

**验证**

- 本轮 `npm run typecheck`、Node22.23.5 `npm run sync:test`（66项）、扩展图片/工作区/EXIF/资源/表格回归（98项）、`npm run version:check` 均已通过；新增/改写Node回归覆盖取消删除API、native current/all/selected范围、与DP互斥、缺parser不降级、单一来源徽标、DP覆盖确认取消和目录代次失效。
- 受影响Rust文件使用 `rustfmt --check --edition 2021 --config skip_children=true`，未统一格式的既有 `mod.rs` / `image_cmds.rs` / `lib.rs` 用 `rustfmt --emit stdout` 非编译静态解析。新增Rust fixture覆盖auto reuse/native merge/DP replace/单线程进度回调、APP段跳过、DP本次新结果与空失败隔离，均待CI。ignored benchmark尚未运行，CI手动参数只提供可复现执行入口，不声明提速百分比。
- 未运行 Cargo/Tauri 编译、Rust测试、前端打包、真实JPEG/DebugParser调用或桌面截图/交互验收；不宣称安装包已验证或测得真实内存/耗时降幅。独立只读审查的一次任务因工具API错误提前终止，不将其算作已通过审查。

### 2026-11-12：合并诊断按当前内容聚合与DP转换减少往返

**亮点**

- `exif_document.rs::merged_content_modules` 统一按当前 TOML 聚合模块的实际保存观测数，归一化明确根级标签和 ISP/MF/CMN 等模块别名；重复数组按实际值计数，排除 AE_DISPLAY/Detail/统计/保留元信息。`metadata_import.rs::stamp_root` 对 native_merge 替换而非追加历史模块列表；合并业务每模块一行，清除无法归属于整个混合结果的 header/version/signature，保留最新 native 的诊断-only模块及去重未知/冲突记录，总行数仍受256预算限制。
- 旧 native_merge 文件在 `load_prepared_image_exif` 的读取投影中也按内容归一化，不改原文件；对外已有来源契约不变，不增加图片/目录缓存。读取投影直接取走来源对象中的 modules 向量复用，避免再克隆一份历史诊断。
- `merge_observations` 对重复数组延长改为值前缀匹配：旧数组与 incoming 同位置必须一致，标量提升为数组也要求第一项相同；不同日志保留旧数组整条，不再只按类型与长度拼成混合数据。兼容原“已有值优先、只补缺”行为，但对冲突样本更保守。
- `debug_parser_to_toml` 直接在已有解析 root 写入来源并最终序列化，复用内容聚合获得真实重复观测计数；删除展示字段字符串构造及旧 `to_string → from_str → to_string` 往返。完整输出与原文本/统计解析契约保留，不新增格式依赖。

**痛点**

- 只对历史诊断完全相同的条目去重并不等于同模块内容合并：DP AE 行和新 JPEG AE 行会并列，decoded_fields只是各次解析计数，旧文件里的Vendor字段也可能完全没有诊断。纯native与混合结果的头文件归属不同，不能让新native枚举替保留的DP/手改字段背书。
- 已有 AF `[10,20]` 与新日志 `[90,80,30,40]` 只按类型补尾会制造 `[10,20,30,40]`；标量10和新数组 `[99,11]` 同理。该风险与普通同键标量优先保留不是一回事，需要显式前缀一致断言。
- 核对时修正文档中过度表述：自动复用 TOML 仍要做一次有界读取与解析校验，并非完全跳过 TOML 解析；真正跳过的是 JPEG I/O/native解码、指纹比较、重序列化和来源重写。未测量前不能写成速度或内存降幅。

**闭坑**

- 合并后反复读取/再次合并要验证每模块一行、计数对应当前保存数据、数组重复项数量、未知业务节可见、摘要/统计不计入字段、混合业务不伪称精确头文件；旧累计文件的读取修正不得触发自动重写。
- 诊断归一化维持真实未知/冲突与未支持模块，不能通过隐藏失败或将它们标为decoded消除重复。诊断模块名/行数/观测数超预算时明确失败，不能输出前后端不能接受的列表。
- DP转换优化应保持有效数值/重复项/AE_Table、source.parser及needs_fallback契约，减少序列化不等于取消可观察回归；Rust测试仍交CI。

**验证**

- `npm run typecheck`、`npm run version:check`：通过；Node22.23.5四脚本同步入口：66项通过，扩展图片/联动/工作区/EXIF/资源/表格回归：98项通过。此轮无UI/IPC协议变更，既有自动导入/右键merge/左键DP交互仍通过前端回归。
- 实际运行 `rustfmt --check --edition 2021 --config skip_children=true` 检查 `exif_document.rs`、`metadata_import.rs`、`image_metadata_import.rs`、`image_prepared_reads.rs`：通过；`mod.rs`、`image_cmds.rs`、`lib.rs` 仍用 `rustfmt --emit stdout` 非编译静态解析通过。新Rust单元用例覆盖内容计数/去重/歧义/上限、冲突数组前缀和DP重复项计数，集成用例覆盖连续合并与旧累计文件读取不改字节，未执行，待CI。
- `git diff --check`：通过，仅有既有LF/CRLF提示；2个未跟踪文件文本空白检查通过，未发现新增禁止生成物、updater私钥/密码或本地state.toml文件名。
- 本轮没有运行Cargo/Rust编译或测试、Tauri启动、真实工具/图片处理、桌面截图及性能benchmark。未声称真实字段一致性、速度倍数或内存降幅已验收；未提交或推送。

### 2026-11-12：EXIF 右键直读覆盖、悬浮换行与 DP 分阶段进度

**亮点**

- `TablePane.tsx` 将 EXIF 操作改为直接 `onContextMenu`：右键立刻调用当前目录的 `replaceWorkspaceImageMetadata`，不经过菜单，也不再调用比较合并 IPC；左键保留 DP 覆盖确认。三行操作提示复用 `GlobalTitleTooltip` 委托入口，明确 `below-start`、`wrap=true`、最大宽度 360，不为每行/单元格新增 tooltip 实例。
- `replace_image_metadata` 复用 `metadata_import.rs` 的有界 1–2 worker、目录 scope、原字节快照和原子写入，以本次 native 有效业务完整替换旧内容，标记 `parser=native / content_mode=native`；不解析旧业务文档或合并数组/统计。无可用新数据、非 JPEG 或失败时保留已有文件，partial 仍保留真实待 DP 状态。旧 Rust 合并 API/旧来源投影仅兼容既有文件和测试，不再暴露给按钮/IPC；自动导入 TOML 优先与普通切图 TOML-only 不变。
- `parse_debug_parser_directory_with` 在逐张安全检查/复制时发 `PREPARE`，阻塞工具调用前发未知百分比的 `DP 0/0`，逐张转换/写入发真实 `TOML` 计数；排队、完成后刷新分别为 `QUEUED / REFRESH`。`imageExifService.ts` 在工具返回后屏蔽迟到 Channel 消息，刷新仍匹配的数据集并保留完成时选中项。
- `MetadataProgress.tsx` 移入共用图片列表卡片内部，以语义主题背景/边框、图标、阶段标题、右对齐等宽计数和 Fluent 进度条替换工作区全宽薄条；AE Basic/ToneMap 共用入口，左右卡片顶边不再随解析进度整体移位。DP/排队/刷新使用不确定动画和说明，不新增定时器、监听器或完成结果缓存。五语言补齐阶段及操作说明。

**痛点**

- 悬浮长提示仅设置 `title`，委托 tooltip 默认 `white-space: nowrap`，即使外框有最大宽度，文字仍会越出；修复点应是该长提示的换行/定位契约，不是降低字体或扩大所有全局 tooltip。
- `main.tsx` 的捕获监听会 `preventDefault()` 禁用浏览器原生右键菜单；Fluent `MenuTrigger` 看到 `event.isDefaultPrevented()` 又直接退出，导致原业务菜单没有出现。直接事件处理有意不以该标志拦截业务，并独立检查空目录/任务忙状态，不能为恢复一个按钮而放开全应用原生菜单。
- 原 DP 在复制全部图片和等待外部工具期间只发一个 `DP 0/N`，前端把它当确定零进度；现有调用链没有收到外部工具的可靠百分比，不能用轮询时间或输出文件大小编造百分比。此改动改善阶段可见性，不声称缩短 DebugParser 本身的计算耗时。

**闭坑**

- 右键覆盖范围是当前目录全部图片，提示必须明确新内容替换旧业务；不恢复删除 sidecar 或补缺合并菜单。损坏旧 TOML 可在明确覆盖时替换，但只读/占用/link/reparse/同 stem/16 MiB/并发改动保护不放宽；不能用空 native 输出覆盖有效旧 TOML。
- 检查真实按钮 JSX 与全局 capture 处理一起执行的回归；只调用自造 onClick 不能覆盖 `defaultPrevented` 导致的菜单故障。进度用例需断言工具调用前已发布 DP 状态、PREPARE/TOML 含失败图数、工具失败不发假完成；晚到消息和卸载订阅不得重开进度。
- UI 静态/行为回归不能代替 Windows/WebView2 桌面截图及真实 JPEG/DP 验收。性能收益目前只限于取消旧业务解析和比较合并的代码路径，未测量速度倍数、峰值内存或工具耗时。

**验证**

- `npm run typecheck`、`npm run version:check`：通过。Node 22.23.5 的 EXIF 单脚本 49 项通过；图片联动/工作区/EXIF/头库/表格五脚本组合 72 项通过（`npx --yes --package=node@22 node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs scripts/image-table-mapping.test.mjs`），覆盖五语言插值一致、直接右键覆盖范围、全局取消菜单后仍触发、未知 DP 百分比、REFRESH 屏蔽晚到消息、目录切换清理进度/确认及原有内容代次隔离。
- `rustfmt --check --edition 2021 --config skip_children=true src-tauri/src/image_scan/metadata_import.rs src-tauri/tests/image_metadata_import.rs src-tauri/src/image_scan/metadata_pipeline_tests.rs`：通过；既有未统一格式的 `mod.rs` / `image_cmds.rs` / `lib.rs` 用 `rustfmt --emit stdout --edition 2021 --config skip_children=true` 非编译静态解析通过。新增 7 项 native 覆盖用例、既有安全用例的 replace 路径及 DP 阶段 Rust 行为用例尚未执行，等待 GitHub Actions。
- `git diff --check`：通过（仅 LF/CRLF 提示）。检查 21 个改动文件、0 个未跟踪文件，新增路径无禁止产物/本地 state/updater 密钥文件名，新增文本无常见私钥/GitHub token 标记。未运行本地 Cargo/Tauri 编译、Rust 行为测试、真实用户图片/DP 工具、性能 benchmark 或桌面截图；不把类型检查当作桌面交互验收。未提交或推送。

### 2026-11-12：Face Link Target 加权后极值限制与双来源边界

**亮点**

- `src-tauri/resources/face_table.toml` 在 `FLT.Link_FACE_CWR` 原加权公式外包 `limit(...)`，直接引用已有 `TOP.极值限制_low / TOP.极值限制_high`，与详情表范围同源；不新增一套求值器或先四舍五入范围。`FaceTable.tsx` 既有表达式/悬浮代入自动展示新公式，`Cal_FLT / Cal_Gain` 跟随钳制后结果。
- `ChartMapMode.tsx::calculateFaceTargetMetrics` 保留 raw blend 与 EXIF/参数两套实际上下限，FLT 模式在加权结束后调用既有 `limitNumber`；EXIF 使用图片 `AE_TAG_FACE_LOW_BOUND / AE_TAG_FACE_HIGH_BOUND`，参数使用 AE.cpp 标量 `[0][4][1].19 / [0][4][1].20`，两者范围基数均为 `AE_TAG_AE_TARGET`。标题/公式栏和图片列表复用最终结果，FBT `Back Scene Target` 行为不变。
- `loadFaceCwrBounds` 在已有源码加载中只读取两个精确标量，字段并入 `FaceFbtSource.fields`，`previewFaceCwrBoundsFromDraft` 按既有源码 token 映射响应草稿修改；无新全局缓存/后台任务/持久化设置。`TablePane.tsx` 的批量键列表补入基数和两个 EXIF 系数，避免当前图可算、批量列表却缺边界。
- 新增 `scripts/face-link-target.test.mjs` 并加入 `npm run sync:test`：直接执行实际资源公式/Face 求值器/卡片计算器/加载器/草稿映射/公式 JSX，而不是维护另一份测试用计算逻辑。新增 Rust schema 断言验证 limit 与上下限引用资源契约，等待 CI。

**痛点**

- 顶部“极值限制”此前仅展示范围，`Link_FACE_CWR` 和卡片最终混合值没有消费它，不能只改公式文字。限制必须位于整条加权表达式外，不能先钳制 FLTCwrTarget 再混合；也不能用 NormalTarget 替代截图公式的 AE Target 基数。
- AE.cpp 的 `.19 / .20` 标量与同编号 `[19] / [20]` 数组职责不同；读取宽泛父路径或对缺失值取首个邻接字段会误用 BV/DR 轴。缺少参数边界不能借 EXIF 边界填补，否则“参数计算”来源错误；EXIF 无参数文件仍应独立计算。
- 原值显示有整数/一位小数格式化，新增钳制须保留内部精度，只在显示时格式化；缺失边界不能当零或无限范围，真正零边界仍有效。首次 rustfmt 检查发现既有两行及新测试路径行格式差异，格式化该小文件后复查通过。

**闭坑**

- 用例必须覆盖低于/高于/恰好位于边界、混合后才限制、颠倒/相等/零边界、缺基数/系数、两来源范围不同、FDSZ 来源切换、源码标量与数组区分、草稿同一行多个 token、批量键齐全及 FBT 不受影响。
- 公式栏要同时保留 raw 中间值与 final 值，标题/列表使用 final；Face 表 `Cal_Gain` 不能绕过已钳制的 `FLT.Link_FACE_CWR`。无效输入显示 `-`，不静默返回未钳制数值。
- 此次仅新增公式/标签/路径等原始数学标识，无新自然语言 UI 文案、IPC 命令或状态持久化字段。桌面截图、真实 AE.cpp 与 EXIF 数据对照仍需 Windows CI 产物验收，不将 Node JSX 逻辑测试等同于实际布局验收。

**验证**

- `npm run typecheck`、`npm run version:check`：通过；`npx --yes --package=node@22 node --test --test-reporter=spec scripts/face-link-target.test.mjs`：21 项通过；`npx --yes --package=node@22 -c "node --version && npm run sync:test"`：Node 22.23.5，91 项通过。
- `rustfmt --check --edition 2021 --config skip_children=true src-tauri/src/config/face_table.rs`：首次仅格式差异；使用 rustfmt 格式化后复查通过。没有本地执行 Cargo build/check/test、Tauri 启动/编译、Rust 行为测试或真实图片/参数交互。
- `git diff --check`：通过（仅 LF/CRLF 提示）；新增测试文件另外检查空白/语法。未提交或推送；实际桌面显示及新增 Rust 测试仍待 CI/产物验收。

### 2026-11-13：Face Link 公式摘要与参数路径超链接

**亮点**

- 新增同目录 `ImagePane/FaceLinkFormula.tsx`，将 Face Link 原八行展开式改成 EXIF/参数两行“加权值、限制范围、最终值”对照，显示范围内/抬至下限/压至上限/数据不全状态。只格式化显示一位小数，不修改上一轮共享计算器；未四舍五入的完整公式、代入数值、系数来源和实际 FDSZ_RA 来源保存在行 `title` 中，复用 `GlobalTitleTooltip` 的换行/宽度/焦点委托，不新增监听器或逐行 tooltip 状态。
- 下限 `.19`、上限 `.20` 保持可见路径，使用 Fluent `Link as="button"` 调用 `ChartMapMode.tsx::jumpToFaceCwrBoundSource`，复用 `sourceFieldToken / sourceJumpDetails → onSourceJump → ImagePane.handleSourceJump → param_map`，传精确标量路径、行号、当前草稿 token 与行内 ordinal；不打开外部链接、不保存参数、不新增 IPC。
- 新摘要组件独立负责只读展示，FBT 的原公式展示不变；缺少可用字段/正行号/跳转回调时禁用对应链接。五语言补齐 15 个摘要、状态与跳转说明键；专题文档更新当前展示和路由契约。

**痛点**

- 直接列出每条加权、上下限和钳制代入式导致重复值占据八行；必须区分“日常摘要”和“排查详情”，不能为精简而删除中间结果或缩短内部数值精度。摘要中的范围可排序显示，悬浮仍保留原始 low/high 系数方向。
- 参数路径不能用浏览器 href 处理，也不能只跳到整段源码：低/高值可能在同一行，或在多个位置数值重复；缺少行内 ordinal 或使用旧字段值会选错 token。点击时读取 `sourceDraftTextRef.current`，而非闭包中的旧数值。
- EXIF 的 FDSZ_RA 可切到参数插值，悬浮来源必须随开关变化，但不能同时误切 EXIF 边界来源。未在真实桌面中验收字体/宽度/多语言换行，单元测试不替代 UI 截图。

**闭坑**

- 路径链接应从实际 `cwrBounds.fields` 取 `.19/.20`，拒绝空字段、非正行号及同编号数组路径。复查实际组件调用点、跳转 helper 和 ImagePane 路由整链；缺跳转能力时不能显示可点击的假链接。
- 回归需覆盖摘要只显示两行、可 Tab 聚焦的详细提示、未舍入代入值、逆序/缺失边界状态、两链接分别进入 param_map、同一行两个当前草稿 token、无回调/无字段禁用和五语言插值一致。保留原加权后钳制及 FBT 行为用例。
- 继续使用 Fluent 语义令牌、原有路由/全局 tooltip，不增加数据缓存或后台任务；不借 UI 精简更改计算、持久化或发布权限。

**验证**

- `npm run typecheck`、`npm run version:check`：通过。Node 22 的 `scripts/face-link-target.test.mjs` 专项 25 项通过；`npx --yes --package=node@22 node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs scripts/face-link-target.test.mjs`：95 项通过。
- `git diff --check`：通过，仅既有 LF/CRLF 提示；新增文件另查空白与脚本语法。保留上一轮尚未提交的计算/资源/Rust 测试变更，没有本地 Cargo/Tauri 编译、真实桌面定位/截图验收；相关桌面交互仍待 CI 产物或用户桌面验收。未提交或推送。

### 2026-11-13：Face 公式整数摘要与等宽悬浮来源对照

**亮点**

- `FaceLinkFormula.tsx` 将摘要行的加权值、限制范围和最终值统一四舍五入为整数；悬浮及参数链接提示统一用 `formulaNumber` 保留一位小数。只在展示边界格式化，不修改传入数据、原始计算精度、钳制状态或跳转使用的真实源码 token。
- 悬浮按“加权计算 / 极值范围 / 最终结果 / 来源”分区，来源对照以等宽“名称、数值 | EXIF 标签或 AE.cpp 路径”列出 AE Target、FDSZ_RA、Normal Target、low/high；`ChartMapMode.tsx` 分别传入上下限来源，参数 FDSZ_RA 显示实际 `face_sz / face_sz_ra` 的 `[0][4][1][47] / [0][4][1][48]` 路径，而不是笼统的“AE.cpp FDSZ_RA”。
- `HoverTooltip.tsx` 新增 opt-in `data-tooltip-monospace="true"`，仅公式和参数路径提示使用 Consolas/Cascadia Mono 等宽字体、tabular 数字、较宽松字号/行距/内边距；既有普通 tooltip 的默认字体和尺寸不变。字体标记参与委托状态比较和重新测量，仍复用原监听器与 portal。
- 五语言新增 4 个分区标题键，保留之前的路径超链接及键盘聚焦能力；当前专题文档同步整数摘要/一位小数悬浮的契约。

**痛点**

- 原 `String(value)` 将 1509.9675516224188 等浮点尾数直接展示，且 tooltip 没有等宽 opt-in，运算与来源混在一起难以核对。不能仅缩小字号或在计算阶段截断数值来解决展示问题。
- 单一 `boundSource` 串同时列两个标签/路径，不易确认数值分别对应谁；来源改成独立 low/high 字段，并把系数值与路径放在同一行。FDSZ_RA 来源随现有开关变化，但 EXIF 上下限仍保持 EXIF 来源。
- 摘要舍入后的端点不等于内部约束端点，不能把显示字符串重新参与 clamp 或参数跳转；边界状态仍按真实未舍入数值判定。未实测 Windows 高 DPI/多语言长路径的实际字体和定位。

**闭坑**

- 新样式必须 opt-in：公式行和链接显式传标记，普通 tooltip 不被全局改成等宽。切换锚点/标记后要重新比较状态，防止上一个提示的字体留到下一个提示。
- 回归需覆盖整数摘要、一位小数代入、分区与“值 | 来源”关联、无长浮点尾数、默认/等宽 portal 样式隔离；既有同一行低/高链接和当前草稿 token 定位仍需通过，不能改成用舍入值检索源码。
- 本轮无新增缓存、观察器、后台任务、IPC 或持久化字段。实际桌面截图/高 DPI/深浅主题验收仍交 CI 产物或用户环境，不以 JSX 和类型测试替代。

**验证**

- `npm run typecheck`、`npm run version:check`：通过；Node 22 的 Face 专项 27 项通过。`npx --yes --package=node@22 node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs scripts/face-link-target.test.mjs`：97 项通过。
- `git diff --check`：通过，仅既有 LF/CRLF 提示；新增文件另检查空白和脚本语法。保留已有未提交改动，未本地运行 Cargo/Tauri 编译或桌面截图验收；未提交或推送。

### 2026-11-13：Face 原始边界系数对照与数值点击定位

**亮点**

- `FaceLinkFormula.tsx` 在摘要下分两行列出“EXIF 边界 / 参数边界”的原始下限、上限系数，整数展示；EXIF 使用只读、可聚焦的值，悬浮展示独立来源标签和一位小数值。参数行以系数数值本身作为 Fluent Link，路径移至悬浮与无障碍名称，复用此前 `.19/.20` 参数映射和当前草稿 token 选中链路，不新增跳转 API 或计算。
- 原有“整数摘要 / 一位小数等宽悬浮”契约不变，新增非有限系数禁用链接的保护，零值仍可跳转；五语言新增 EXIF 边界名称与系数来源提示，专题文档同步区分原始系数和计算后的限制范围。

**痛点**

- 之前只露出 `.19/.20` 路径，用户无法直接比较 EXIF 与参数的系数；上方 `[66, 6609]` 是乘以 AE Target 后的范围，不能把它放进原始边界栏或代替 `90/9000` 等系数。
- 数值来源必须按行隔离：EXIF 只读值不能绑定 AE.cpp 跳转，参数也不能在缺失时借用 EXIF 值。点击定位须使用真实源码 token，不使用整数显示或悬浮的一位小数文本检索。

**闭坑**

- 回归验证两组系数不同情况下的展示、EXIF 标签关联、参数路径仅悬浮可见、数值本身点击后进入 param_map 并选中同一行正确 token；保留缺字段/缺回调/无效行禁用断言。非有限值显示 `-` 且不绑定点击，零值保持有效。
- 本轮不改变共享计算器、持久化数据或字体委托入口，不为展示系数新增请求、缓存、监听器；真实桌面与截图效果仍需产物验收。

**验证**

- `npm run typecheck`、`npm run version:check`：通过。Node 22 的 `scripts/face-link-target.test.mjs`：29 项通过；`npx --yes --package=node@22 node --test --test-reporter=spec scripts/image-sync.test.mjs scripts/workspace-persistence.test.mjs scripts/image-exif.test.mjs scripts/mtk-headers.test.mjs scripts/face-link-target.test.mjs`：99 项通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。未本地执行 Cargo/Tauri 编译、真实桌面参数选中或截图验收；未提交或推送。

### 2026-11-13：Face 边界并入来源表格与悬浮卡片

**亮点**

- `src/views/mtk/isp6s/ImagePane/FaceLinkFormula.tsx` 将两组原始系数合入对应 EXIF/参数计算行，在加权值右侧增加“边界显示”列，删除表格下重复的边界区域。五列表头和数据继续共用 `colgroup`；系数和计算后的限制范围分别展示，较窄列内下限/上限可换行。
- 参数数值继续使用 Fluent Link，直接复用 `.19/.20 → jumpToFaceCwrBoundSource → param_map` 的当前源码 token、行号与 ordinal 选中链路；EXIF 只读，参数零值有效，非有限系数或缺少跳转能力时禁用。
- 原行 title 长文本改为两行各一个 Fluent Tooltip 卡片，计算分区、最终结果背景强调、来源按名称/数值/路径三列对齐；公式和数值保持等宽、一位小数，路径独立换行。卡片宽高受视口限制并允许纵向滚动，使用 Fluent 语义令牌。复用组件的定位、键盘和清理逻辑，未添加自定义全局监听器或数据请求。
- 五种语言补齐“边界显示”列名并精简来源标题；同步 `docs/features/FACE_TABLE_HEATMAP.md` 与既有 `scripts/face-link-target.test.mjs` 的展示契约。

**痛点**

- 原始边界系数和乘以 AE Target 后的限制范围含义不同，合并列时必须消费 `lowBound/highBound`，不能挪用 `lowLimit/highLimit`。格式化只用于显示，参数定位仍由原回调读取真实草稿 token。
- 行 Tooltip 与全局 title 委托若同时启用，会出现重叠提示；新行显式标记 `data-tooltip-disabled="true"` 并移除子值 title，路径在卡片和链接无障碍名称中保留。局部 Tooltip 仅用于此处固定的两行，不推广到大图片列表。
- 系统默认 Node 为 24，按项目要求以 npx Node 22 运行专项测试；首次被沙箱阻止写入工作区外 npm 缓存，获准后通过。实际 Windows 窗口、高 DPI、深浅主题和短视口滚动未实测。

**闭坑**

- 回归检查五列顺序、每行四个数据单元格、两组系数均在表格内部，原始系数与缩放范围数值不同仍各自正确展示。
- 保留参数链接进入 `param_map` 并选中同一行不同草稿 token 的测试；同时检查缺回调/缺字段/无效行号禁用、零值可点击、五语言键与插值一致，以及悬浮数值未降低计算精度。
- Tooltip 必须同时支持行悬浮和 Tab 聚焦，阻止全局重复提示；长路径与较小视口保留换行/滚动入口，避免隐藏排查所需来源。

**验证**

- `npm run typecheck`：通过；`npx --yes --package=node@22 node --test --test-reporter=spec scripts/face-link-target.test.mjs`：29 项通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。未执行本地 Cargo/Tauri 编译、桌面截图或真实参数映射选中验收；未提交或推送。

### 2026-11-13：ToneMap LCE 原始输入计算链与 Target Weight

**亮点**

- 新增 `ImagePane/toneLceTarget.ts` 集中读取原始 `SW_LCE_LumaProb / SW_LCE_LumaTarget`，修复误用已混合字段的问题；混合目标补 `/1000`，最终混合消费实际重算中间目标，LV 参数插值复用同一链路。保留原概率/最终值取整约定，中间目标不做显示舍入。
- `ToneChartMapMode.tsx` 的 Cal 按概率、混合目标、最终值顺序显示，分别列出 EXIF 记录和重算差值。“LV 参数混合”明确只替换 LVTarget；不把重算值标作设备记录值。
- 新增 `ToneLceTargetWeight.tsx`，放在 Target 参数表下，以原生 SVG/Fluent 蓝绿红语义令牌显示 LV/Luma/Flat 系数占比，图例旁展示四个概率关键字。绘图使用 EXIF 记录的 LVProb/LumaFlatProb；参考值 715/253 显示 71.5%/21.3%/7.2%。无额外 IPC、图表依赖、观察器或持久化设置。
- 新增八项实际计算与 JSX 测试并加入 `npm run sync:test`；五语言补齐对照和异常文案，新增功能专题并更新文档索引。

**痛点**

- 原组件把 `LumaFlatProb` 当作 `LumaProb` 再乘 FlatProb，把 `LumaFlatTarget` 当作 LumaTarget 再混合；底部还缺归一化且未接入顶部，导致错误推导与看似正常的顶部结果并存。修改必须连通整个链路，不能只换一个 key 或改公式字符串。
- 参考图按展示公式重算的中间目标是 1836.973，EXIF 记录为 1774；现有证据无法证明设备是否有其他处理，不能为了数值相等而猜测限制或截断。界面保留差值，权重图明确使用记录概率，不暗中使用另一来源。
- 首次经 Windows PowerShell 管道写入新翻译时非 ASCII 文本被编码成问号；读取后发现，立即以 apply_patch 修复五语言文本，并加入翻译无问号替换校验。既有 Face 未提交改动保持保留。

**闭坑**

- 原始输入、重算中间值、记录中间值必须有独立名称；缺失原始输入显示 `-`，不能借记录值填空而伪装全链路重算成功。记录字段变更不能影响重算结果。
- 图中 LV=v、Flat=(1-v)p、Luma=(1-v)(1-p)，p 来自记录 LumaFlatProb；三项合计 100%，不把概率本身或目标贡献误作最终权重。缺失/越界概率不绘制假分量，零和单分量 100% 均合法。
- 需要验证真实桌面的窄布局、深浅主题、切图以及草稿插值联动；本地类型/JSX 检查不能宣称 Windows UI 已验收。设备后续限制、平滑与整数截断策略仍待算法实现证据。

**验证**

- `npm run typecheck`、`npm run version:check`：通过。使用已缓存 Node 22.23.5 运行 `scripts/tone-lce-target.test.mjs`：8 项通过；Node 22 执行 `sync:test` 对应六个脚本：107 项通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。未执行本地 Cargo/Rust/Tauri 编译或桌面截图验收；未提交或推送。

### 2026-11-13：GBK AE.cpp 加载失败与源码编码统一

**亮点**

- `src-tauri/src/source_text.rs` 集中提供严格源码解码和保留编码写入；编辑器加载、tree-sitter 文件解析、卡片关键词定位三个入口均使用同一份解码文本。支持 UTF-8、UTF-8 BOM、UTF-16 LE/BE BOM，以及 Windows CP936/GBK 无损回退。
- 复用锁定的 `windows 0.61.3`，仅启用 `Win32_Globalization` feature；不增加第三方依赖、编码状态缓存或 IPC。GBK 编码禁止 best-fit，解码/编码分别做往返校验，保存前完成编码，不可表示字符不会截断原文件。
- 新增 `src-tauri/tests/source_text_encoding.rs` 的六项夹具测试覆盖显示/解析/关键词定位/UTF-8 草稿坐标、保留 BOM/换行/GBK 中文、编辑保存、无法表示字符不覆盖及新另存为 UTF-8，由 Windows CI 自动发现。专题文档和核心避坑规则同步记录入口。

**痛点**

- 现场 AE.cpp 共 143444 字节，在 UTF-8 偏移 54239 处失败；Python GBK 与 Windows CP936 严格解码后重新编码均与原字节一致。此前三个读取点使用 `read_to_string`，错误发生在解析前；只替换编辑器读取会让参数映射和卡片跳转继续失败。
- 直接容错解码会把中文替换为乱码，直接 UTF-8 写入会改变参数文件编码；必须同时处理加载、解析坐标和保存。BOM 在统一入口移除，UTF-8 草稿和解析器均基于相同文本计算坐标。
- 未自动猜测其他代码页、无 BOM UTF-16 或 GB18030 四字节扩展；无法确定的编码保持报错。此次不增加原子写入/并发外部编辑保护；保留已有保存接口边界。

**闭坑**

- 后续参数源码读取必须走 `source_text::read_source`；不得使用 `from_utf8_lossy`、原始 GBK 字节列或零散编码回退。图片 TOML/配置 JSON 等仍遵守各自严格 UTF-8 契约。
- 新增 GBK 注释或数值编辑须测无修改字节往返、中文关键词跳转与同一行 token 坐标；无法表示字符和非法原文件必须在写入前失败。新另存为/临时草稿与覆盖已有文件的编码行为应分别验证。
- 现场文件仅被只读诊断，没有转码或覆盖。Rust 修复需要包含改动的 Windows CI 应用产物才能验收；不得把 rustfmt 或前端检查表述为编码行为/桌面加载已经通过。

**验证**

- Python 严格 UTF-8/GBK 检查和 Windows CP936 `System.Text.Encoding` 严格往返：确认现场根因和字节可逆；没有写入原文件。
- 通过 Python ctypes 直接调用与实现相同标志的 `MultiByteToWideChar(CP936, MB_ERR_INVALID_CHARS)` / `WideCharToMultiByte(CP936, WC_NO_BEST_FIT_CHARS)`：现场文件往返字节一致，原文件 SHA-256 保持不变。此检查验证系统 API 与数据，不代替 Rust 行为测试。
- 新模块/测试的 `rustfmt --check --edition 2021`：通过；受影响既有 Rust 文件用 `rustfmt --emit stdout --config skip_children=true` 做语法静态检查：通过，未重排既有文件。
- `npm run typecheck`、`npm run version:check`：通过。Rust 编译与六项行为测试未在本地运行，待 Windows CI；未执行 Tauri 编译或桌面加载/编辑/保存验收；未提交或推送。
- `git diff --check`：通过，仅 LF/CRLF 提示；三个源码读取入口已无 `read_to_string`。

### 2026-11-13：FLT 与 Normal Target 公式栏摘要统一

**亮点**

- 新增 `ImagePane/DerivedTargetFormula.tsx`，参照 Face Link Target 的五列表格、来源双行、整数摘要和行悬浮卡片。FLT/FBT 显示 CWV、阈值、FDY、最终值；Normal 显示 MainT/HS 混合值、NS 概率、NS 目标与最终值，完整表达式移入悬浮详情。
- `ChartMapMode.tsx::FaceDerivedTargetCard` 复用原标题、结果和折叠入口，以 children 挂载摘要；两种摘要共用表格/Tooltip 展示组件。`calculateNormalTargetFormula` 仅额外返回原已解析的 nsTarget/nsProb，不更改加权、回退或最终计算。
- 悬浮支持 Tab 聚焦，Normal 两步推导分区展示，公式/代入值使用等宽字体和一位小数；所有颜色使用 Fluent 语义令牌，最终段强调、长公式换行、卡片宽高受视口限制。五语言补齐五个说明/标题 key，并复用原来源/最终值翻译。

**痛点**

- 旧 Normal 栏在两段文本中重复 EXIF/参数公式，长表达式占据较多高度；只删除代入式会丢失排查信息。新摘要保留中间值和最终值，详细两步分别按来源查看。
- EXIF 阈值取图片 tag，参数阈值取当前草稿推导的 FLT_TH/FBT_TH；不能为了统一列名而混用来源或用整数显示值重新计算。Normal 的 MainT/HS 结果与 NS 最终结果必须分列，不能同名覆盖。

**闭坑**

- 所有展示值直接接收现有计算器结果，非有限值显示 `-`，只在展示边界舍入；原参数侧的缺失值处理沿用既有计算器行为，不借样式调整改算式。
- 表头和行共用五列宽度；Tooltip 挂在可聚焦行上并禁用全局重复提示，原折叠时应卸载子树。此局部 Tooltip 仅用于固定两行卡片，不迁入大图片列表逐单元格创建。
- UI 外观仍需 Windows 实际窗口验收，尤其窄卡片、深浅主题和键盘提示；JSX 检查不等同桌面截图验收。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/face-link-target.test.mjs`：29 项通过。
- Node 22 临时执行实际新组件 JSX：FLT/Normal 两行值、精度不回写、非有限结果、Normal 两段详情、五语言键/插值一致性检查通过；未新增持久化样式单元测试。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未执行本地 Tauri/Rust 编译、实际桌面布局或截图验收；未提交或推送。

### 2026-11-13：FLT Target 常显代入公式与数值来源提示

**亮点**

- `ImagePane/DerivedTargetFormula.tsx::FaceTargetFormula` 对 FLT 分支直接展示 `CWV × (FLT_TH / FDY)` 表头，EXIF/参数行在对应位置填入数值并保留相同运算符；表头及两行共享十个列宽（包括符号列），数字居中，不再需要整行悬浮才能看公式。
- 各数值使用既有全局 title 提示和可聚焦 span，展示名称、一位小数及来源；两行 CWV/FDY 都明确来自 EXIF，参数侧 FLT_TH 标明当前 AE.cpp 草稿的推导公式，不误标为 EXIF 阈值。`ChartMapMode.tsx` 传递实际选中的 CWV 关键字，以覆盖首选字段/回退字段两种来源。
- FBT 与 Normal 维持既有摘要/行悬浮详情；FLT 数值、结果和舍入仍只用于展示，不改计算器。五语言同步新增来源提示插值，功能文档更新常显公式契约。

**痛点**

- 五个普通列标题不能直接对应完整表达式，只有在数字与运算符共享列宽时才能确保上下代入位置对齐。FLT 分支移除旧行 Tooltip 与“悬浮查看完整公式”文案，避免常显公式和弹层重复。
- 参数行仅 FLT_TH 来自参数推导；CWV、FDY 仍为 EXIF，不能把整行都标作 AE.cpp 来源。CWV 存在优先/回退 key，提示必须使用和取值相同的有效性检查。
- 首次临时 JSX 检查中的非 ASCII 期望值被 PowerShell 管道转为问号，改用资源读取与 Unicode escape 后检查通过；未发生文件内容损坏。

**闭坑**

- 检查表头/两行符号位置一致、数值 Tab 聚焦来源可读、非有限值显示 `-`；保留完整精度计算，不用整数代入展示重新计算最终值。
- 数值 title 不得放入 `data-tooltip-disabled` 祖先下，避免来源提示被全局委托忽略；不为固定数值单独创建新的监听器或缓存。

**验证**

- `npm run typecheck`：通过；Node 22 临时执行实际组件 JSX：表头/代入行列对齐、八个数值来源与聚焦属性、缺失值、精度不回写、五语言插值契约检查通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未执行本地 Tauri/Rust 编译或实际桌面布局/截图验收；未提交或推送。

### 2026-11-13：Target 公式等宽字体与点击来源对照

**亮点**

- `DerivedTargetFormula.tsx` 将 FLT 恢复为与 FBT 一致的五列来源摘要，原提示段改为计算公式；FLT/FBT、Normal 与 Face Link 共享新增 `FormulaHeader.tsx` 的问号按钮。点击打开 Fluent Popover 来源表，对照 EXIF/参数值及字段/派生来源，并保留完整代入过程；移除行与数值的悬浮预览。
- `src/styles/globals.css` 定义 CJK 等宽字体令牌 `--font-family-formula`，以 Sarasa/Noto CJK Mono、Windows NSimSun/MS Gothic 回退；公式栏、表格、按钮、code 与 portal 显式统一字体，数字使用 tabular-nums。`ChartMapMode.tsx` 的 Face 公式行也引用该字体，普通正文不改变。
- 复用 Fluent 的按钮、问号图标、Popover/焦点约束/Escape/定位，不新增持久化设置、数据请求或自定义监听器；Face Link 参数边界数值仍走既有精确 token 跳转。

**痛点**

- 仅用 Consolas 的 font-mono 不能统一中文字体；Portal 不继承触发区域的字体样式，必须在 PopoverSurface 同样设置令牌。
- Normal 的 EXIF 输入有 BT/MT/DT 三组 HS，参数侧只有一组聚合 HS；来源对比不能按相同数组下标映射。改为保留各自变量名取并集，无对应项显示 `-`；参数聚合项单列，不伪装为 BT 原始项。
- 首次临时 JSX 检查将缺失单元格的“数值 - / 来源 -”合并文本与单个 `-` 比较而失败，按实际双字段检查后通过；产品数据与布局未因检查失败修改。

**闭坑**

- 来源表必须分别标明真正输入：参数侧 CWV/FDY 仍为 EXIF，阈值才来自 AE.cpp；Normal 的 NS 回退来源随实际读取 key 显示。只增加来源元数据，不改变计算器的算式、精度或既有缺失值处理。
- 检查问号可通过点击/键盘触发、Escape 关闭并恢复焦点、窄窗口来源表滚动、深浅主题和 CJK 字体实际选择；不再通过行悬浮打开完整公式。Face Link 边界链接的跳转能力保持有效。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/face-link-target.test.mjs`：29 项通过，原悬浮断言更新为点击帮助数据契约，保留数值精度、双来源边界及精确跳转测试。
- Node 22 临时执行三个真实 JSX 模块：问号/Popover 焦点契约、FLT 恢复五列、来源字段、HS 三组与一组不等长输入映射、中文等宽令牌、五语言 key/插值一致性检查通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未在本地编译 Tauri/Rust，未做 Windows 字体/弹层点击/截图验收；未提交或推送。

### 2026-11-13：Back Scene Target 摘要与公式横线统一

**亮点**

- `ImagePane/DerivedTargetFormula.tsx` 新增 `BackSceneTargetFormula`，复用已有来源双行、五列表格和 `FormulaHeader`，显示 FBT_Target、FaceProb、Normal_Target、最终值。`ChartMapMode.tsx` 的 FBT 分支替换旧长文本，直接传入未变的 raw EXIF/参数结果。
- 问号来源对照表保留两侧 FBT Target 推导、FaceProb 来源差异以及两行共同使用的 EXIF Normal Target，完整代入过程放在同一弹层中；继续使用共用中英文等宽字体。
- `FormulaHeader.tsx` 为所有常显公式段增加上下横线，多行公式内部也用主题细线分隔，统一使用 `--colorNeutralStroke2`；移除不再使用的旧强调样式。

**痛点**

- Back Scene 此前仍在 `ChartMapMode.tsx` 内联展示长文本，未接入派生摘要组件；不能直接复用带极值限制的 Face Link 计算，否则会改变 FBT 行为。本次只替换展示，继续使用 raw 混合结果。
- 首次类型检查发现旧 `faceFormulaEmphasisStyle` 在移除内联公式后无引用；删除该专用死样式后复查通过。

**闭坑**

- 来源对照不能把参数行 Normal_Target 标为 AE.cpp；它仍使用 EXIF，FaceProb 和 FBT_Target 才区分两条链路。摘要舍入不回写计算值，折叠与问号交互沿用已有入口。
- 公式横线必须由共享 Header 控制，避免每个卡片重复添加不同颜色或间距的边框；真实 Windows 的窄布局、主题和弹层交互仍需产物验收。

**验证**

- `npm run typecheck`：清理死样式后通过；Node 22 的 `scripts/face-link-target.test.mjs`：29 项通过，包含 FBT 不受 FLT 极值限制影响的回归。
- Node 22 临时执行真实 JSX：Back Scene 两行结果/精度、来源对照、点击帮助、统一公式上下横线与多行分隔检查通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未执行本地 Tauri/Rust 编译、Windows 实际布局或截图验收；未提交或推送。

### 2026-11-13：来源对照弹层紧凑布局与视口可见性

**亮点**

- `FormulaHeader.tsx` 将问号弹层改为“变量、EXIF、参数计算、差值、来源”五列对照，数值右对齐、常规字重、固定表头和细行线；共用来源只列一次，重复的完整推导默认折叠。`FaceLinkFormula.tsx` 补充 raw/low/high/final 对照行，日常对照无需展开长公式。
- 定位改为 fixed、窗口边界及 16px 留白，启用 Fluent `autoSize: "height"`、翻转和锚点覆盖位移；保留响应式宽度，避免 autoSize 的宽度重置覆盖已指定尺寸。Surface 纵向 flex，标题/关闭按钮不收缩，正文 `min-height: 0` 并内部滚动，表头 sticky，上限为 `min(60dvh, 520px)`。
- 常显公式移除顶部横线及内部重复横线，保留底线，使用 Cascadia Code/Consolas 等清晰字体、13px、500 字重与较高对比度；来源表按参考图改为 Fluent/Segoe UI 无衬线正文，数值使用 tabular-nums。五语言新增差值、完整推导和关闭说明。

**痛点**

- 原弹层将来源表和两套完整推导一次性展开，内容重复且高度过长；仅设置 `100vh - 32px` 是按整个窗口限高，未按按钮周围真实可用空间收缩，锚定位置与大弹层高度组合会越出可见范围。不能仅缩小字体或依赖外层滚动掩盖问题。
- Fluent 的尺寸中间件会清理并重写尺寸内联样式；这里只启用高度 autoSize，宽度继续由响应式 CSS 控制。滚动放在可收缩正文，外框避免溢出，标题保持可见。
- 加入折叠详情后，若它成为首个可聚焦元素，初始焦点可能将长内容带到底部；顶部新增关闭按钮作为首个焦点目标，并沿用 Fluent 的 Escape/返回焦点行为。实际桌面的 DPI、视口边缘与焦点滚动仍待验收。

**闭坑**

- 检查锚点靠近上下左右边缘、较短窗口、窗口缩放、多行长路径和展开完整推导；所有数据应可在弹层内滚动访问，表头和关闭按钮不能随正文丢失。定位与尺寸观察继续交给 Fluent，不新增自定义循环测量。
- 差值固定为参数减 EXIF，非有限数据保持 `-`，一位小数舍入仅用于显示，并规范化接近零的负零显示；不能改动内部精度或参数数值跳转。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/face-link-target.test.mjs`：29 项通过，保留精度、来源切换、边界状态和精确 token 跳转覆盖。
- Node 22 临时执行实际 `FormulaHeader` JSX：五列表格/差值/缺失值、默认折叠详情、fixed/height autoSize/窗口边界/留白、正文滚动与 sticky 表头、打开关闭回调、去掉顶线及五语言契约检查通过。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未执行本地 Tauri/Rust 编译或 Windows 实际定位/滚动/DPI/截图验收；未提交或推送。

### 2026-11-14：ToneMap 权重图移至 Ratio 右侧与 Target 内嵌公式栏

**亮点**

- `ToneChartMapMode.tsx::ToneLceTargetCard` 将 `ToneLceTargetWeight` 移到 Ratio 右侧，替换原 Cal 卡片位置，保留既有 PanelGroup 分隔条与比例保存标识。下方 Target 参数卡片通过 `ToneLceValueGrid.formula` 槽在标题后、参数网格前挂载原 Cal 内容，使用 embedded 模式避免重复卡片边框。
- `ToneLceTargetWeight.tsx` 使用响应式 SVG、外侧引线和框内百分比标签，仍用 Fluent 蓝/绿/红语义令牌；各侧标签排序避让并限制在画布内，零分量保留文字而不绘制扇区。四项 EXIF 概率改为图下紧凑两列，来源说明放在图标题提示。
- 原计算器和三步 Cal 重算/记录/差值内容保持复用，未新增请求、缓存、观察器、图表依赖或持久化字段；功能文档同步当前位置和几何约束。

**痛点**

- 权重图原先占用整个 Target 参数表下方区域，Cal 长公式又挤在 Ratio 右侧，空间分配与参考布局不一致。通过交换挂载位置并给参数表增加通用公式槽解决，不复制计算内容。
- 环形图的小权重/零权重位于相邻边界时外侧标签可能重叠，必须分侧排序保持间距；不能为了模仿参考图的蓝色细块而给真实 0% 权重添加虚构扇区。
- 首次新增几何断言把 SVG 字符串高度与数值 y 直接相加，触发字符串拼接而误报越界；显式转为 Number 后复查通过，绘图数据无需更改。

**闭坑**

- 检查 Ratio 右侧只有一份权重图，Cal 仅在 Target 参数卡片第二栏出现；原表格保存/源码跳转/热力图入口及参数编辑反馈仍保留。
- 引线标签测试要覆盖 0/100% 与相邻小分量，并区分真实数据和标签显示舍入；颜色继续使用主题令牌，实际 Windows 窄布局与高 DPI 仍需桌面验收。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/tone-lce-target.test.mjs`：8 项通过，包含新增的零值/端点/相邻小分量标签边界和避让断言。
- Node 22 执行真实 `ToneLceTargetCard` JSX：Ratio/权重图左右位置、权重图仅挂载一次、Cal 位于 Target 公式槽且共享同一计算结果检查通过；`git diff --check`：通过，仅 LF/CRLF 提示。
- 未执行本地 Rust/Tauri 编译或 Windows 实际截图/布局/分隔条交互验收；未提交或推送。

### 2026-11-14：参考 ToneTool 静态分析与 Final LCE Curve

**亮点**

- 使用 REA 6.9.0 CLI（Node 22.23.5）确认指定 `ToneToolLib.pyc` 为 31 文件 ZIP，保存完整 Evidence；通过只读 CPython 3.5 marshal/字节码检查定位绘图、节点改名、软件 EXIF 回退和 Gain 公式，结论/哈希/方法/限制记录在 `docs/engineering/TONE_TOOL_CURVE_ANALYSIS.md` 及 evidence 文件夹。
- 新增 `ImagePane/toneLceCurveModel.ts` 与 `ToneLceCurve.tsx`，以实际 P 为横轴、O 为纵轴绘制 8 节点折线，附 O=P 虚线、对数人脸边界、节点悬浮/键盘聚焦和 P/O/Gain 表格。截图 P/O 数值直接复现 Gain `[0,158,156,157,159,159,15,0]`，边界 523/1910 映射到 2784/3360。
- `ToneChartMapMode.tsx` 用曲线替换上排左侧 Ratio，右侧权重图保留，Ratio 表在下方独立全宽展示；原 Ratio 保存/编辑/热力图/源码跳转和 Target 公式栏保持复用。无新 IPC、缓存、观察器、图表库或持久化字段。

**痛点**

- 原本左下 LCE 小图是节点后缀/序号对 P、O 的两条曲线，参考图是 P→O 二维映射，不能只复制小图。参考工具还区分 LCE O 与最终 GCE O：新图有 GCEO 时全族选择并 `%10000`，无 GCEO 才明确回退 SW_LCE_O，不把部分缺失 GCEO 点拿普通 O 填补。
- REA 的字节码检查支持 3.7–3.13，而工具 magic 3350 对应 3.5；归档识别由 REA 完成，后续函数语义由普通工具静态检查，不声称 REA 反编译或运行了目标。现有 REA 启动器缺少入口，下载 CLI 后用已有 Node 22 运行；未修改参考工具文件。
- 曾尝试取得 xdis 辅助，下载未完成后停止；最终使用保留的无依赖静态辅助脚本，不 import/执行目标字节码。首次 TS 检查发现 Windows 下同名不同大小写的模型/组件路径冲突，模型改为 `toneLceCurveModel.ts` 后通过。

**闭坑**

- P/O 已在曲线域，不能再对节点取 log；只对线性 `SW_LCE_FaceLoBound / FaceHiBound` 取 `floor(log10(x)×1024+0.5)`。Gain 是 O−P，不能改为 O/P。缺失、越界、逆序或重复 P 不跨段连线，零值合法。
- 参考工具的红色 NewResult 和模拟上下界来自独立的 `LceDbgInfo`，当前项目没有运行模拟 DLL，不展示虚构的参数重算曲线。实际 P/O 输出来源显示在图标题与单元格提示；参数编辑不冒充模拟结果变化。
- 证据区分 REA ZIP 清单与辅助工具语义观察；独立函数代码行号来自 code object 元数据，不能描述为恢复了完整原始源码。真正桌面运行、模拟算法行为和高 DPI 布局仍未验收。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/tone-lce-target.test.mjs`：12 项通过，新增实际曲线模型/JSX行为断言。
- Node 22 执行 `sync:test` 对应六个脚本：111 项通过；实际 Target JSX 布局检查确认曲线在左、权重在右、Ratio 独立全宽且 Cal 仍在 Target 公式槽。`git diff --check` 及新增文件 UTF-8/尾随空白检查通过。
- REA 单次 CLI 已结束，无保留的原生分析/运行会话；现场工具只读，未执行本地 Rust/Tauri 编译或 Windows 曲线交互/截图验收；未提交或推送。

### 2026-11-14：LCE 双图卡片对称与轴标/图例位置

**亮点**

- `ToneLceCurve.tsx` 卡片标题改为 LCE Curve，曲线 SVG 扩为 620×380 逻辑画布，取消旧 330px 最大高度，图例移入绘图区左上角三行纵向显示。O 放在纵轴上端，P 放在横轴右端，图例不再占用图外高度。
- `ToneChartMapMode.tsx` 用等宽双列 CSS Grid 替换旧可保存比例的 PanelGroup；`src/styles/globals.css` 提供共享 `.tone-lce-chart-*` 样式，标题 40px、图体宽高比 1.6、底部 120px，保证两卡标题和底部边界一致，不新增尺寸观察器或监听器。
- `ToneLceTargetWeight.tsx` 的底部 EXIF 改为四行键/值表，顺序固定 LVProb、LumaFlatProb、LumaProb、FlatProb，与左侧表头/P/O/Gain 四行共用高度和边框样式。环形图引线/零权重逻辑、曲线数据来源及 Target/Ratio 参数内容保留。

**痛点**

- 原曲线卡片外置图例和更高的四行表、权重卡片的两行列表及 justify-center 导致标题/图体/底部边界不一致；仅调整 SVG 高度无法解决整张卡片的对称性。
- 旧分隔条会恢复此前保存的不等宽比例，不能保证等宽双图；改为固定等宽网格，同时保留应用外层布局调整入口。

**闭坑**

- 两张卡片必须共用标题、图体及底部尺寸定义，避免一边修改行高另一边遗漏；窄窗口节点表允许横向滚动，权重关键字可换行。
- 轴标移位不改变 P/O 实际坐标、上下界变换或 Gain 算法；图例必须在 SVG 内且只标示实际存在的数据，不引入虚构模拟曲线。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/tone-lce-target.test.mjs`：12 项通过，包含新增图例位置、轴标位置、权重底表顺序/四行和五语言契约检查。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未运行本地 Rust/Tauri 编译，未做 Windows 双图布局/缩放/高 DPI 截图验收；未提交或推送。

### 2026-11-14：分割器缩窄后的 LCE 图体越界与贴底样式

**亮点**

- 在浏览器中以真实组件、项目 CSS/Tailwind 和 Fluent tokens 复现问题。容器 720px 时卡片内宽 346px，但图体/SVG 均为 384px；继续缩窄仍维持 384px，确认 `min-height: 240px` 与 `aspect-ratio: 1.6` 的尺寸传递为根因。
- `globals.css` 图体显式设置 width/max-width 100%、min-height 0，卡片使用 auto 图体行高；SVG 明确 `xMidYMid meet` 等比缩放，卡片/图体/SVG 各自保留越界保护。无需新增 ResizeObserver 或高频 React 状态，容器变化直接由 CSS 跟随。
- 卡片统一沿用项目标题背景、语义边框、正文背景与轻阴影，底部圆角归零；底栏 padding 清零、表格 height 100% 贴合四边，窄表横向滚动仍限制在底栏内。LCE Curve 标题移除 EXIF 来源后缀，字段来源保留在数据提示，不更改选源及计算。

**痛点**

- 上轮只用 Node JSX 和类型检查没有发现 CSS intrinsic sizing：grid 子元素带最小高度和宽高比，会按高度推导出超出列宽的宽度，简单添加卡片 overflow-hidden 只会把越界内容剪掉，不能解决缩放。此次同时移除最小尺寸约束并限定图体实际宽度。
- 原底栏 4px/8px 内边距与 110px 表格固定高度留下缝隙，卡片 rounded-lg 使底角仍为圆形；改为共用直角底部和铺满表格后，保留两卡底部的同一水平边界。

**闭坑**

- 宽高比容器必须检查最小尺寸传递，不能用固定 min-height 让 auto 宽度膨胀。验证应连续缩窄再放宽，测量图体/SVG bounding rect，不能只检查 DOM class 或单一默认宽度。
- 组件缩放时 P/O 数据、Gain、人脸上下界、概率权重和 EXIF 底表顺序保持不变；底表可以横向滚动，但不能撑宽卡片或纵向截断最后一行。
- 深浅主题及高 DPI 应验证实际布局；本次 Chromium 隔离页提供截图和测量证据，仍未启动 Tauri 整应用验收分割器/跨窗口行为。

**验证**

- `npm run typecheck`：通过；Node 22 的 `scripts/tone-lce-target.test.mjs`：12 项通过，更新标题无来源后缀、实际字段提示仍可用的断言。
- `node .tmp-tone-layout/render.cjs` + `python .tmp-tone-layout/check.py`：使用实际 TSX/项目样式生成临时隔离页；Chromium 两主题、DPR 1/1.5、6 次连续容器宽度变化共 24 场景通过，包含图体约束/不重叠/底栏贴底直角/纵向可见性断言。临时工具清理，测量和浅/深截图保存在 `docs/engineering/evidence/TONE_LCE_RESIZE_*`。
- `git diff --check`：通过，仅 LF/CRLF 提示。
- 未运行本地 Rust/Tauri 编译或整应用分割器桌面验收；未提交或推送。

### 2026-11-14：提交范围整理与本地分析产物忽略

**亮点**

- `.gitignore` 新增根目录 `/.tmp-*`，避免临时浏览器夹具、分析目录和一次性脚本进入提交；精确排除本地 ToneTool REA 原始导出、反汇编文本/辅助脚本、详细布局测量 JSON 和该目录的 Python 缓存。
- 保留产品代码、五语言资源、实际行为测试、分析摘要和深浅主题验证截图；原始分析文件留在本地，未删除。专题文档移除指向未入库产物的 Markdown 链接，改为标注本地路径及忽略边界，便于仓库读者区分可随代码获取的材料。
- `TONE_TOOL_CURVE_ANALYSIS.md` 同步最终标题行为：来源信息在节点/单元格提示中，标题栏不再显示字段后缀，避免提交过时说明。

**痛点**

- 分析证据和正式截图原先同处未跟踪目录，直接整目录暂存会把一次性脚本与原始导出一起提交；不能简单忽略整个目录，否则会丢失文档引用的界面截图。

**闭坑**

- 原始导出使用精确路径忽略，不泛化屏蔽业务 JSON、Python 源码或所有文档截图。新增本地分析类型后检查 `git check-ignore -v`，正式说明引用的图片仍应可跟踪。
- 提交前检查 staged 文件列表、未跟踪文件及空白；忽略规则不追溯已跟踪文件，此次原始分析材料均未跟踪，不需要删除历史记录。

**验证**

- `npm run typecheck`、`npm run version:check`：通过；Node 22 执行 `sync:test` 对应六个脚本：111 项通过。
- `git check-ignore -v`：临时目录/脚本和四类分析产物及缓存命中预期规则；`git ls-files --others --exclude-standard` 仅保留新增曲线代码、分析摘要和两张正式截图。
- `git diff --check`：通过，仅 LF/CRLF 提示；正文已无指向忽略文件的 Markdown 链接。此次未执行 Rust/Tauri 编译或新增桌面验收。

### 2026-11-14：HiViewer 插件命令兼容、测试机行同步与插件更新下载

**亮点**

- 只读对照 `D:/Image_process/hiviewer_rs` 的 `registry.ts`、`native_view.rs`、`testMachineViewer.ts`、`catalog.rs` 与 `store.rs`；该仓库最终 `git status --short` 为空。修改仅落在 LUXE 项目，曾准备的宿主更新按钮草稿未写入宿主且已清理。
- 插件 `0.1.3 → 0.1.4`，保留 `sync` 命令 ID 和贡献点，将方法改为 `view/open`，另声明隐藏 `viewer/update`。`scripts/plugin-package.mjs` 检查可见打开命令、刷新方法、贡献点与 Manifest/Cargo/锁文件/Tauri 版本一致性，可用于后续插件发布校验。
- `native/src/viewer_snapshot.rs` 集中处理活动图片列表与测试机路径。宿主已负责同一行映射，插件只消费路径，LUXE 仍映射到自己的唯一已索引图片，不假设两个应用 index 相同。新增 Rust 用例覆盖参考机焦点、测试机缺图、清除测试机设置、路径大小写与长度/数量限制；原生 JSON 帧由 1 MiB 对齐宿主 8 MiB，补充超限/截断测试。
- 插件窗口增加检查/下载更新按钮；`native/update.ps1` 使用 Windows PowerShell 5.1 和系统 HTTPS 流式下载，核对 SHA-256 及 ZIP 内 ID/版本/平台，只写私有 `updates/`，再定位 `.hvp` 供宿主确认安装。更新命令使用隐藏进程、原子 busy 标记，失败可重试；五种语言补齐更新状态文案。
- `scripts/plugin-release.mjs` 从真实 `.hvp` 生成宿主可识别的目录；`.github/workflows/plugin.yml` 在匹配版本 tag 或 main 手动发布时先发布版本包，再更新固定目录，限制同版换字节及目录降级，不占用应用 latest Release。普通 main 推送仍只生成 artifact。

**痛点**

- 新宿主隐藏 `viewer/update`；旧插件仅声明这一命令，导致无法从插件界面打开持续快照会话。只检查 JSON 合法、二进制存在或 Named Pipe 能连接不能发现此入口兼容问题。
- 宿主 v1 的 sidecar 不开放安装回调，自动化接口的插件功能也只有 list/formats；宿主会校验已安装包摘要。仅修改插件无法在宿主插件卡片增加按钮或直接提交安装；覆盖运行中 EXE 会破坏摘要，改写宿主安装记录也不属于插件 API。本次交付为插件内检查/下载/验证/定位，安装仍需用户在宿主确认，不能描述为一键安装已完成。
- 原工作流仅提供 30 天 Actions artifact，不能作为持久更新源。新增固定 Release 目录需实际执行发布后才能访问；本次尚未上传，404 应按失败处理。Windows PowerShell/网络策略阻止更新时仍可从包或宿主已有在线目录安装。

**闭坑**

- 每次变更宿主 API，先核对“用户可调用命令”和内部刷新白名单；`view/open` / `viewer/update` 分开声明，贡献点必须引用前者。保持 dataVersion 1，升级保留存储并由宿主重新授权启用。
- 测试机快照显式为 null 表示该行缺图，不得回退到首图或参考机。路径不匹配/歧义仍交由现有 LUXE 接收器拒绝，不触发扫描；快照和管道帧有各自上限。
- 只将已校验包放入插件私有下载目录；摘要不符的既有文件不覆盖。下载成功不等于安装完成，宿主安装必须保留确认、旧 revision 检查、会话撤销及启用授权。
- 后续发布必须增加插件四处版本并核对 tag，先保证版本包可获取再修改目录；插件目录不是应用 updater 清单。发布权限仅授予发布 job，PR 不发布。

**验证**

- 本机实际 Node.js 为 `24.14.1`、npm `11.12.1`；`npm run sync:test` 最终 114 项通过，`npm run plugin:test` 5 项通过。其中 Windows PowerShell 5.1 实际执行本地 ZIP/模拟传输测试，包含版本、ID/平台、摘要失败、包身份不符、下载/复用和临时文件清理；新 UI 测试覆盖检查后下载、重复点击拦截、失败后可重试及缺测试机行/取消设置。
- `npm run typecheck`、三个受影响 Rust 文件的 `rustfmt --check --edition 2021`、更新 JS 的 `node --check` 均通过；Python PyYAML `6.0.3` 解析两个改动 workflow 成功。`git diff --check` 通过，仅 LF/CRLF 提示。
- 未本地运行 Rust/Tauri 编译或 Rust 测试，新增用例交给插件 workflow 的 Windows Rust `1.95.0` job；CI 仍使用 Node 22。本地没有编译后的 `bin/luxe-image-sync.exe`，真实插件 `check/pack` 由 CI 构建后执行，本地包测试使用不执行的 EXE 夹具。
- 实现验证阶段未提交/推送、未运行远程工作流或发布 Release；未实测互联网下载、从 `.hvp` 安装、Windows 插件窗口/跨应用联动与截图。上述自动化测试不代表这些桌面或发布场景已验收。

### 2026-11-14：插件 CI 的 PowerShell 模块路径继承失败

**亮点**

- `plugins/luxe-image-sync/native/update.ps1` 在 Windows PowerShell Desktop 启动时，将更新子进程的 `PSModulePath` 限定为 `[IO.Path]::Combine($PSHOME, 'Modules')`。使用系统内置 Utility 等模块，避免从 PowerShell 7 / Node / 原生宿主继承不兼容模块目录；插件运行时与 CI 测试共用此修复，不修改宿主源码、系统环境或工作流 shell。
- `scripts/plugin-package.test.mjs` 新增故意提供不兼容 Utility 模块的回归：先确认未初始化脚本的 Windows PowerShell 无法运行 `Get-FileHash`，再在相同环境执行完整 ZIP/版本/摘要/下载/清理测试，验证模块隔离后的真实行为，未跳过或弱化摘要验证。

**痛点**

- 用户截图对应 Actions run `43583829715` / job `132413995071`，公开 job 元数据确认源提交为 `8c6cdc3`；完整日志下载接口返回权限不足，截图可确认失败发生在 `plugin:test`，Rust 编译尚未开始。
- 本机 Windows PowerShell 5.1 直接运行时，Node 24 和 Node 22 均通过原 5 项测试；改用 `PowerShell 7.4.22 → Node 22.23.5 → Windows PowerShell 5.1` 启动链，稳定复现第 5 项失败、4 通过/1 失败，实际异常为 `Get-FileHash : The term 'Get-FileHash' is not recognized`。父进程的 PowerShell 7 模块路径被原生中间进程继承，导致 5.1 的命令发现失败。上一轮仅检查 Node 版本与 Windows PowerShell 直接启动，没有覆盖 CI 的父 shell。
- 临时 PowerShell 7.7 在本机因 CET 系统支持不足不能启动，改用兼容的 7.4 LTS 完成复现；该错误发生于临时诊断工具，不属于插件 CI。临时工具位于已忽略的 `.tmp-plugin-ci/`，不进入提交或插件包。

**闭坑**

- 不能仅通过设置工作流 `shell: powershell`、删除失败测试或单独替换 `Get-FileHash` 掩盖运行时问题；启动 Windows PowerShell 子进程的模块搜索路径也属于行为契约。
- 模块隔离只作用于更新子进程；不修改注册表、用户模块、宿主文件或 Tauri 安装摘要。后续新增依赖模块须确认属于系统内置模块，不能依赖继承的 PowerShell 7 模块。
- 回归夹具不能只把 `PowerShellVersion` 标为 7.0，否则 5.1 可能忽略它并回退到内置模块。夹具按实际 Core 模块声明较低的 PowerShellVersion、Core edition 和无法加载的 NestedModules，且先验证隔离前确实无法执行 `Get-FileHash`，防止测试空通过。
- 远端旧任务重新运行仍使用旧提交，需要推送包含此修复的新提交后构建。插件 0.1.4 此前在测试阶段失败、尚无该轮发布产物，本次保持四处插件版本一致，不改变主应用版本。

**验证**

- 修复前：Windows PowerShell 5.1 直接运行 `npm run plugin:test` 为 5 项通过；官方 SHA-256 校验后下载的 Node `22.23.5` 直接运行同样 5 项通过；PowerShell `7.4.22` 父 shell 下为 4 项通过、1 项失败，复现模块发现错误。
- 修复后：Node `22.23.5` 分别从 Windows PowerShell 5.1 与 PowerShell `7.4.22` 启动，`--test scripts/plugin-package.test.mjs` 均为 6 项通过，包括不兼容模块回归；`--test scripts/image-sync.test.mjs` 13 项通过。
- Node 22 的 `--check scripts/plugin-package.test.mjs`、`node_modules/typescript/bin/tsc --noEmit` 通过；`git diff --check` 通过，仅 LF/CRLF 提示。
- 未运行本地 Rust/Tauri 编译、未重新触发远程 workflow，也未实测互联网插件更新下载或桌面安装；不将本地脚本修复通过描述为远程完整插件构建已通过。

### 2026-11-14：插件 0.1.5 更新目录发布、卡片命令与启用生命周期边界

**亮点**

- `manifest.json` 新增可见 `check-update / updater/open`，宿主已有 `userCommands()` 和卡片渲染逻辑可据此显示“检查插件更新”；保留 `sync / view/open` ID，将名称改为“检查 LUXE 图片联动状态”。命令与贡献点提供五语言翻译，四处插件版本同步为 `0.1.5`。
- 原生端识别更新命令并显示窗口、发出 `plugin-update-requested`；`get_bridge_state.updateRequested` 保留 WebView 尚未就绪时的请求，UI 完成初始化后自动检查。按钮仅检查，不自动下载执行；后续下载仍走已有摘要/包身份验证和宿主安装边界。
- `native/update.ps1` 的目录优先代理、失败回退同一 GitHub 源地址，单次 15 秒，两者均 404 返回稳定码 `catalog-not-published`。UI 五语言解释未发布原因；包下载保持代理和既有 180 秒/128 MiB 限制，目录尝试间清除未完成文件。
- `.github/workflows/plugin.yml` 将 main 推送纳入 publish job 条件，插件测试/构建成功后先发布版本包再更新稳定目录；PR 不发布、应用 latest 不受影响。同版包不可换字节和目录不可降级的检查继续保留。
- 插件提供隐藏 `viewer/start` 方法并将原生窗口初始设为隐藏，供未来宿主在启用时启动后台同步。该方法已实现，但当前宿主没有调用它，自动启动尚未完成，不能把声明入口当成运行时接线。

**痛点**

- 本轮只读 HTTP 检查确认：GitHub API 的 `luxe-plugin-updates` 和 `luxe-image-sync-v0.1.4` Release 均 404，gh-proxy.com 的 `plugins.json` 也 404。上一轮 main 构建成功、发布 job 按旧条件跳过；只有 artifact，线上没有更新目录或包，代理不是此次 404 根因。本地代码未推送并发布前不能宣称旧客户端更新地址已恢复。
- 只读宿主 `hiviewer_plugins_configure` 发现“启用”只保存权限/新 revision、停止旧会话及刷新格式；没有启动 native-view。实际进程与快照订阅在 `native_view::open()` 内创建，因此旧插件确实要点击打开才同步。
- 宿主 `native_view::open()` 每次命令先结束旧进程；仅增加状态/更新命令不能实现活动会话复用。宿主没有 sidecar 安装回调，卡片命令只可发起插件自有检查/下载，不能直接打开宿主安装确认或自行改写宿主存储。
- 用户此前明确要求不修改 `D:/Image_process/hiviewer_rs`，本轮继续只读且其最终 Git 状态为空；“启用即同步”、启动恢复、状态命令不打断同步及宿主内安装需用户允许扩展宿主生命周期/安装边界后实现。具体路径与接线契约已写入插件 README。

**闭坑**

- 卡片新增命令可以通过清单完成，但精确按钮布局、后台自动启动和安装权限属于宿主；不得伪造激活 API、手动启动脱离授权管理的常驻进程、覆盖已安装 EXE 或改写宿主记录。
- 后续完成宿主接线时，启用必须授权后建立唯一会话、禁用/更新/卸载必须撤销；应用重启恢复已授权插件，不依赖用户先打开设置。状态与更新命令复用会话；失败可观察和重试，不静默漏同步。
- 自动发布已改变 main 的行为：下次推送构建成功会发布插件 0.1.5 和稳定目录；源码变更继续要求增加插件版本，不可把同版测试重建覆盖到已发布包。发布成功需另核对直连与代理目录可访问，不能只查看 artifact 成功。

**验证**

- Node `22.23.5` 执行 `scripts/plugin-package.test.mjs`：6 项通过；包含命令可见性/五语言、后台窗口隐藏、真实 ZIP、目录代理优先/失败回退、15 秒限时参数、双 404、网络错误、摘要失败和清理测试。
- Node 22 执行 `sync:test` 对应六个脚本：117 项通过；新增卡片更新命令初始恢复/事件自动检查与未发布目录提示测试。`npm run typecheck` 通过；JS 语法检查、`rustfmt --check --edition 2021 plugins/luxe-image-sync/native/src/main.rs` 和 PyYAML 工作流解析通过。
- 本轮没有本地 Rust/Tauri 编译、未触发远程构建或发布、未安装/重启用户应用、未做原生截图或实际更新安装验收。互联网目录 404 为实际检查，下载/回退行为测试使用模拟传输，二者分开记录。

### 2026-11-14：宿主指南交付与插件 0.1.5 发布准备

**亮点**

- 按用户最新要求继续保持 HiViewer 源码只读，将完整指南写入 `docs/engineering/HIVIEWER_PLUGIN_INTEGRATION_GUIDE.md`，并维护 docs 索引与插件 README。指南列出当前 configure/open/publish/install 的实际行为、四个方法的接线契约、会话幂等/取消/revision 方案、代理目录与宿主安装确认流程及验收矩阵。
- 工作流将指南复制到插件 artifact 和版本 Release，用户下载插件时能同时获取后续宿主改造文档。当前完成的卡片命令、代理查询与发布修复和未来需要宿主支持的自动启用/安装明确分开。

**痛点**

- 不修改宿主时没有授权启用的执行钩子，单独更改 main.js 或清单不能创建持久快照会话。当前版本仍需用户首次点击状态/更新命令；未尝试改写宿主文件、注入 UI 或启动脱离生命周期管理的常驻服务。
- 版本 Release 与固定目录必须实际发布才能解除 404；构建成功、artifact 存在和真实网络可访问是三个独立检查项。用户已授权本轮提交推送与新插件构建，后续须按该链路核对结果。

**闭坑**

- 宿主安装 fingerprint 不是目录 ZIP SHA-256；指南要求复用 download/inspect 返回的 fingerprint 和旧 revision，不能混用两种摘要。宿主更新后保持原有安装后停用/用户授权规则，不自动授予权限。
- 状态窗口检查当前会话不能依靠旧宿主无条件 open 的重启行为；真正的后台启用、会话复用与重启恢复留待宿主协调入口实现，不能标记为本轮已验收。

**验证**

- Node 22 执行 `scripts/plugin-package.test.mjs`：6 项通过；`sync:test` 对应六个脚本：117 项通过；`npm run typecheck`、受影响 Rust 文件 rustfmt 检查、插件 workflow YAML 解析与 `git diff --check` 通过。
- 本地未运行 Rust/Tauri 编译。指南尚未在宿主执行，HiViewer Git 状态仍为空；提交前没有安装或重启用户的任一应用。远程构建/发布结果在本轮完成后另行核对，不将本条发布准备记录当作已发布证据。

### 2026-11-15：插件 0.1.5 发布与实际更新下载验证

**亮点**

- 已推送实现提交 `cc667ab`，GitHub Actions 插件运行 `43613666522` 的 build-plugin 与 publish-plugin 均成功；同步/插件脚本测试、Rust 插件测试、release 编译、真实 `.hvp` 打包校验、artifact 与版本 Release 上传全部完成。
- Release `luxe-image-sync-v0.1.5` 包含 `.hvp`、`.sha256`、安装说明和 `HIVIEWER_PLUGIN_INTEGRATION_GUIDE.md`；固定 Release `luxe-plugin-updates` 包含 `plugins.json`。GitHub 原目录和 gh-proxy.com 代理目录实测可读取，目录均指向 0.1.5 的代理包地址。
- 实际执行当前生产 `update.ps1`：以 0.1.5 检查返回 available=false，以 0.1.4 检查返回 available=true/version=0.1.5，并成功下载和验证真实 0.1.5 包。包为 9,419,201 字节，SHA-256 为 `4c4333b509642742feb0c05eed158a11bfba6f6c2a1f0d54913794c5e3113e3d`；另用 Python 核对包内 manifest 与当前源码相等、全部 3 个载荷文件与 checksums.json 相符。

**痛点**

- 生产 HTTPS 验证在受限沙箱内请求失败，按权限流程批准联网后通过；未修改系统网络设置或削弱 HTTPS/摘要校验。下载包保存在本地忽略的 `.tmp-plugin-release-verify/packages/`，可供用户手动安装，本轮未替用户安装或重启应用。
- 独立插件发布成功不代表主应用全量 CI 通过：同提交 Validate changes `43613666450` 的 `cargo test --locked --manifest-path src-tauri/Cargo.toml` 失败。本轮未修改主应用测试，尚未定位该单独失败的根因，不宣称其与插件无关或已修复。

**闭坑**

- 本次由生产脚本完成真实版本查询、下载和 SHA-256/包身份验证；仍未验收原生窗口命令按钮、跨应用图片同步或宿主安装。启用即同步与宿主内直接安装仍留给指南所述后续宿主改造。
- 发布前后 GitHub `/releases/latest` 均为应用 `v0.2.16`，插件与目录 Release 没有替换应用更新入口；后续改发布选项仍需检查此断言。

**验证**

- GitHub API 查询确认插件 workflow 两个 job 成功、artifact 存在；版本 Release 四个附件与目录 Release 的 plugins.json 均存在。Windows PowerShell 5.1 实际运行生产更新函数的 current/old/download 三种操作通过；Python zipfile/hashlib 校验真实包通过。
- `git status --short --branch` 显示实现提交已与 origin/main 同步；HiViewer 工作区 Git 状态为空。此次验证未改动宿主代码、安装记录或用户图片。
- 项目主应用全量测试失败明确保留；Windows 桌面安装与功能验收待用户执行，不以构建及下载成功替代。

### 2026-11-15：ToneMap 参数标签统一与顶部 LCE 双图分割记忆

**亮点**

- `ImagePane/chartMapTabStyles.ts` 从 AE Basic 的 ChartMapMode 提取原有 tab 样式，ToneChartMapMode 同源复用；LTM/LCE/GMA/DCE/CA-LTM 使用品牌实心激活项、中性未选项、圆角上边和原有高度/横向滚动。AE Basic 仅更换样式导入，保持其行为和外观。
- `ToneLceCharts.tsx` 将 LCE Curve 与 LCE Target Weight 移出 Target，独立放到 LCE 首行。复用 react-resizable-panels 和公共 ResizeHandle，常显拖动轨道、支持键盘，各侧 25..75%，默认等宽；下方 Target 保留参数 Ratio/Target/Cal、编辑、热力图和源码跳转。
- `tone_lce_curve_ratio` 写入已有 `isp6s_ae_visual` 契约，TypeScript、Zustand 默认/规范化与 Rust serde/default 同步；沿用 Isp6sAeVisual 的 200ms 保存和 stateIo 串行写入，独立于工作区列宽，不另用 localStorage。旧配置默认 50%，异常值前端归一化，状态切换/组件重挂载恢复比例。
- 双图共用标题40px、底表120px和容器宽度单位推导的图体高度，拖宽某一卡不会让底部表格错位。SVG 保持等比缩放与边界限制，无新增 Observer/图片缓存。深浅实际组件截图保留在 `docs/engineering/evidence/TONE_LCE_SPLIT_LIGHT.png` 与 `TONE_LCE_SPLIT_DARK.png`。

**痛点**

- 原 ToneMap 标签仅下划线，与 AE Basic 的实心标签不一致；只复制 CSS 会形成两份可漂移定义，本次改为抽取同一份样式。
- 原双图在 Target 内固定等宽网格；若直接添加横向面板并分别按宽度计算图高，拖动后两图和底表会高低错位。本次由双图容器宽度确定共用高度，内部覆盖 aspect-ratio 为 auto，避免此前 min-height/宽高比导致窄卡越界的问题。
- 重启记忆需要 Rust TOML 字段，单用 PanelGroup autoSaveId 默认 localStorage 不符合项目持久化规则；配置字段和旧数据默认一起补齐。state_schema.rs 存在历史紧凑格式，本次保持其既有风格、用 rustfmt emit 做语法解析，不对整文件做无关格式化。

**闭坑**

- 图表是当前图片 EXIF 展示，Weight 调用独立 EXIF 计算，不因移出 Target 而把 Tone.cpp 插值混入记录概率。Target 内 Cal 仍按参数表的实际插值计算，坐标/权重算法未改变。
- 分割回调拒绝数量错误、NaN、超界和总和不为100的布局，忽略小于0.05%的抖动；不能让隐藏/卸载回调覆盖最后有效比例。Zustand 恢复时校验历史数值，旧 TOML 缺字段使用 serde 默认值。
- 切图/切标签不得新建持久索引或重新解码图片。真实 Tauri 启动和 TOML 落盘恢复需使用 CI 产物验收，本地浏览器模拟状态恢复不能替代桌面重启。

**验证**

- `npm run typecheck` 通过；`npm run sync:test` 118 项通过，另用 Node `22.23.5` 执行相同六个测试脚本和 TypeScript 检查均通过。包含新增真实 store/分割组件测试，覆盖拖动回调保存、重挂载恢复、旧字段缺失与异常值归一化、无效布局拒绝、工作区布局不受覆盖。
- `python .tmp-tone-split/check.py` 使用真实 ToneChartMapMode、图表、PanelGroup/ResizeHandle、项目 CSS 与 Fluent 主题，在 Edge/Chromium 中 22 场景通过：鼠标拖动、键盘、标签往返、重挂载、模拟启动 hydration，以及1100/900/720/560/420px容器变化；断言卡片/底表水平对齐、不越界和比例恢复。临时夹具和测量保存在忽略目录，正式深浅截图入库。
- `rustfmt --check --edition 2021 src-tauri/src/config/tone_lce_layout_tests.rs` 通过；`rustfmt --emit stdout --config skip_children=true --edition 2021 src-tauri/src/config/state_schema.rs` 语法解析通过。新增两项 Rust 测试覆盖旧 TOML 默认和比例往返/与工作区配置隔离，未本地编译执行，交由 CI。
- 本轮未提交/推送，未运行本地 Rust/Tauri 编译或真实 Windows 应用重启、TOML落盘和多显示器验收；浏览器截图不代表整应用桌面验收。

### 2026-11-15：LCE 双图分割线按悬停显示

**亮点**

- `ToneLceCharts.tsx` 移除 ResizeHandle 的 `alwaysVisible`，复用公共分割器默认行为：竖线平时透明，悬停或拖动时显示品牌高亮，移开且不拖动时隐藏；8px 抓取区域与比例记忆继续使用原入口。

**痛点**

- 上轮传入 `alwaysVisible` 使竖线持续高亮；用户要求仅悬停显示，无需更改全局 ResizeHandle 或重写拖拽事件。

**闭坑**

- 只取消此实例常显属性，不隐藏真实拖拽区域，不改变分割比例、键盘调整和持久化逻辑。深浅截图更新为鼠标离开后的默认状态。

**验证**

- `npm run typecheck`、`node --test scripts/tone-lce-target.test.mjs`（13 项）、`git diff --check` 通过。
- `python .tmp-tone-split/check.py` 浏览器两主题验证默认透明、悬停高亮和移开恢复透明；原有 22 项拖动/键盘/比例恢复/宽度场景继续通过，更新实际组件截图。
- 未运行本地 Rust/Tauri 编译或整应用桌面验收，未提交/推送。

### 2026-11-15：LCE 曲线统一悬浮提示与权重底栏目标值

**亮点**

- `ToneLceCurve.tsx` 移除节点原生 SVG title 和图内自绘提示框，使用公共 `HoverTooltip` 的新 svg 锚点模式，单个浮层合并 P/O 实际字段名、数值和 Gain。保留节点聚焦/高亮及竖向虚线，提示使用同一 Portal、圆角/阴影/箭头、主题令牌和视口定位。
- `HoverTooltip.tsx` 的 svg 模式以 g 包裹触发节点、支持焦点冒泡；布局与主题读取接受 Element，HTML 默认包装方式不变。给共用浮层增加 role=tooltip，不引入第二套 Tooltip 样式或监听器实现。
- `ToneLceTargetWeight.tsx` 底栏扩展为四列，依次“概率关键字/概率值/目标值/目标关键字”；四行分别配对 LV、LumaFlat、Luma、Flat 的真实 EXIF 记录。缺失显示 -、零不丢失，520px 最小表宽通过底栏横向滚动处理窄卡，四行底栏高度保持不变。

**痛点**

- 旧节点同时有原生 title 和自绘 P/O 提示，停留后会出现两个文字浮层，且内容/样式不一致。不能只修改自绘配色而保留 title；在 SVG 中也不能把 HTML div 包装器直接塞进 circle 外层。
- EXIF 的 SW_LCE_LumaFlatTarget 与 Cal 重算值可能不同。本次底栏明确使用 recordedLumaFlatTarget，与 EXIF 详情表一致，不改变环形权重或参数插值计算。

**闭坑**

- Tooltip 的 SVG 模式使用合法 g 锚点，Portal 渲染至 body；不保留节点 title 或自绘文字框，不缩放 Tooltip 字体。HTML 调用默认行为继续验证，避免公共组件改动影响既有提示。
- 节点悬停/聚焦时只有一个 Tooltip；移开、失焦和标签切换卸载后消失；边缘节点提示不能超出视口。底栏目标值不可用其他字段/计算结果兜底，右侧关键字保持完整、窄卡在卡内滚动。

**验证**

- `npm run typecheck` 通过；Tone LCE 定向 Node 测试 14 项通过，新增四列实际值/缺失/零值/记录值与重算隔离断言，并检查节点只声明公共 Tooltip、无原生 title。
- 最终使用 Node `22.23.5` 执行 `sync:test` 对应六个脚本119项通过，TypeScript 检查与 `git diff --check` 通过。
- `python .tmp-tone-split/check-tooltip.py` 两主题验证真实公共 Tooltip：单一浮层、三行来源和值、7px 圆角与阴影、鼠标离开关闭、键盘聚焦、边缘视口限制、切换标签卸载清理及既有 HTML 提示回归；900/720/560/420px 验证四列表格横向滚动且无纵向截断。
- `python .tmp-tone-split/check.py` 原有22场景通过。截图 `TONE_LCE_TOOLTIP_LIGHT.png` / `TONE_LCE_TOOLTIP_DARK.png` 展示实际浏览器组件效果；本地未编译 Rust/Tauri或执行真实桌面交互验收，未提交/推送。

### 2026-11-15：LCE 双图底栏自适应列宽与字号

**亮点**

- `ToneLceTargetWeight.tsx` 取消520px最小表宽与固定百分比 colgroup，使用 table-layout:auto；左侧关键字左对齐、中间两列数值居中、最右目标关键字右对齐。`ToneLceCurve.tsx` 取消380px最小表宽，保留九列等宽布局与完整节点值。
- `globals.css` 为每个底栏设 inline-size container，字体和横向 padding 分别使用 clamp(6px,2.2cqw,11px) 与 clamp(1px,0.6cqw,6px)，按实际卡片宽度变化；极窄允许单元格内容换行。底栏不提供滚动区域，不新增测量监听器或改动数值来源。

**痛点**

- 上轮 minWidth 强制表格宽于窄卡片，产生横向滚动；固定px单元格内边距和 nowrap 也会维持过大的最小内容宽度。只隐藏 scrollbar 会裁掉右侧字段，本次同时移除这些宽度约束并测量文字实际边界。

**闭坑**

- 不能用 overflow hidden 代替内容自适应验证；断言底栏的 scrollWidth/scrollHeight 不超 clientWidth/clientHeight，并检查每个文本 Range 没有越过所在单元格，确保第四行和最右字段真实可见。
- 不将字号缩放放在 SVG或整体UI上，不更改图表坐标、环形比例、EXIF关键字/数值、分割比例记忆。两卡仍共用120px底栏及四行高度，只有底栏文字按各自卡宽变化。

**验证**

- `python .tmp-tone-split/check-adaptive.py`：72场景通过，包含两主题、DPR 1/1.5、三种分割比例和六种容器宽度；检查全部文字边界、无横纵溢出及center/center/right对齐。保留 `TONE_LCE_ADAPTIVE_LIGHT.png` / `TONE_LCE_ADAPTIVE_DARK.png` 实际组件截图。
- Node `22.23.5` 执行 `sync:test` 对应六个脚本119项通过；`npm run typecheck` 与 Node22直接执行TypeScript检查通过；`git diff --check` 通过，仅LF/CRLF提示。
- 未本地运行 Rust/Tauri 编译或整应用桌面验收，未提交/推送。旧的横向滚动测试和截图属于上轮行为，本轮无滚动要求以本节与最新自适应截图为准。

### 2026-11-15：LCE 双图数据移到可折叠第二栏

**亮点**

- `ToneLceCurve.tsx` 与 `ToneLceTargetWeight.tsx` 将原底部表格移到标题下方144px的公式栏，依次呈现标题、公式说明/数据表、图形；Curve 说明 Gain=O−P，Weight 说明 LVTarget 与 LumaFlatTarget 的概率混合结构，不新增计算或回写记录值。
- 新增 `ToneLceChartHeader.tsx` 复用 Fluent Button 与上/下箭头，提供每卡独立的显示/隐藏控制。aria-controls 使用 React useId，aria-expanded 与五语言标签同步；默认展开，隐藏第二栏后图形占用释放的空间，不改变左右分割比例或另一张卡片状态。
- `globals.css` 的公式栏复用 formula-panel 字体与语义主题，参考 Back Scene Target：只保留横向细分隔线、弱化关键字、加粗数值，移除纵向边框/交替底色。保持数据完整、自适应字号及无滚动布局。

**痛点**

- 原网格底表放在图形下方，与用户要求的第二栏公式区不一致；移动 DOM 后必须明确 grid-row，避免隐藏公式栏时图形被自动排到错误行或留下空白。
- 独立折叠要求两张图自身管理展开状态，不能用一个开关同时隐藏两表；卡片外边界仍共用高度，本卡隐藏时只增加自己的图体高度。公式文字属于可换行内容，需要同时验证极窄卡片表格不被压到越界。

**闭坑**

- 不更改 EXIF数值来源、O/GCEO选择、权重算法、表格四列顺序与已有对齐规则。折叠数据区不卸载图形，悬浮提示与分割器不能失效；按钮必须支持鼠标和键盘，并保留明确状态/控制目标。
- 字号容器单位必须应用于容器内的表达式和表格，不能在容器本身解析成外层双图宽度；两主题/极窄比例均检查单元格实际文本Range边界。

**验证**

- Node `22.23.5` 执行 `sync:test` 对应六个脚本120项通过；`npm run typecheck` 及 Node22直接执行TypeScript检查通过，`git diff --check` 通过。
- `python .tmp-tone-split/check-formula.py`：两主题、DPR1/1.5、3种比例、6种宽度共72布局场景通过，检查第二栏表格无溢出/文字完整/无纵边框/数值加粗。另覆盖两卡独立折叠、鼠标/Enter键、图体扩展、比例不变、恢复后单一Tooltip继续可用；无浏览器异常。
- 保留 `TONE_LCE_FORMULA_LIGHT.png` 与 `TONE_LCE_FORMULA_DARK.png` 实际组件截图。只运行浏览器夹具与静态/Node检查，未本地编译Rust/Tauri、未进行整应用桌面验收，未提交/推送。此前底栏截图仅为历史行为记录。

### 2026-11-15：权重百分比提示统一、单分隔线与折叠高度自适应

**亮点**

- `ToneLceTargetWeight.tsx` 的百分比标签与非零扇区均使用公共 `HoverTooltip` SVG锚点，内容合并名称/百分比和权重公式，移除原生title；可键盘聚焦，不再出现浏览器默认提示样式。
- 公式表最后一行取消底边，只保留公式栏的单一外边界，消除公式区与图体间相邻的重复横线；其他行分隔、字号与数值来源保持不变。
- `ToneLceCharts.tsx` 按左右比例与SVG原生比例计算图体高度；CSS :has检测是否还有展开公式栏。至少一栏展开时保留144px公式空间，两栏都隐藏时切换为0，双卡总高度真实缩短144px，下方Target随之上移。无需新增Observer或测量状态。

**痛点**

- 上轮固定总高度在两栏折叠后未缩减，公式空间被图体吸收，SVG等比居中后形成大块留白。仅修改SVG preserveAspectRatio不能解决容器仍保留高度的根因。
- 百分比标签和圆弧仍保留原生SVG title，而曲线已经使用项目浮层，导致同屏提示风格不一致；两类触发元素一起替换，避免只修标签却遗漏圆弧。

**闭坑**

- 单侧折叠保持左右外框对齐；两侧折叠必须测量容器真实高度减少，不能只用overflow裁掉内容。宽度比例变化时用两图所需原生高度中的较大值，既减少留白又保持图形等比。
- 验证提示需悬停百分比text而不是被其覆盖的rect；失焦应移到无title控件，避免把全局标题提示误判为旧权重提示残留。原生SVG title必须为零，标签与扇区均保留可访问名称和焦点路径。

**验证**

- `python .tmp-tone-split/check-compact.py`：两主题/DPR1与1.5/三种比例/六种宽度共72组合通过，验证展开→单侧折叠→双侧折叠真实高度差、卡片对齐、原生比例误差、单一分隔线、百分比悬停/离开及标签与扇区聚焦提示。
- `python .tmp-tone-split/check-formula.py` 原有72公式表格无溢出、独立折叠、键盘和曲线Tooltip回归通过。Node `22.23.5` 执行 `sync:test` 对应六个脚本120项通过，TypeScript与 `git diff --check` 通过。
- 保留 `TONE_LCE_COMPACT_EXPANDED_*` / `TONE_LCE_COMPACT_COLLAPSED_*` 和 `TONE_LCE_WEIGHT_TOOLTIP_*` 的深浅实际组件截图。未本地编译Rust/Tauri、未验收整应用桌面行为，未提交/推送。

### 2026-11-15：公式标题增强、Target层级整理与ToneMap横向适配

**亮点**

- `globals.css` 将两图公式表行列标题及目标关键字改为项目无衬线字体、600字重和更清晰的neutralForeground2；表格和公式保留11px文字，不再随卡片宽度整体缩到6px，数值继续等宽加粗。
- `ToneChartMapMode.tsx` 的外层Target现在依次为标题、第二栏Cal公式、Ratio、LVTarget和Prob。原内部Target改名LVTarget，Cal移出该内部卡片，Prob移入外层Target；tableId仍为target/prob，保存、热力图、单元格跳转与参数插值入口不变。
- `ToneLceCharts.tsx` 去除按列宽/分割比例推算高度的cqw系数，图体预算改为clamp(220px,32vh,340px)。固定窗口高度时仅横向列宽变化；展开/折叠公式栏仍有144px的整体高度差、比例继续保存。
- `ToneLceCurve.tsx` 用一个有清理入口的ResizeObserver读取实际SVG尺寸，仅在宽高变化时更新视口，坐标/节点按实际绘图区重排，文字按像素绘制，不再随整个viewBox等比缩小。较窄绘图区降低横轴刻度密度，权重圆环继续保持圆形，不做非等比拉伸。

**痛点**

- 之前字体既是细等宽、低对比颜色，又使用随容器缩小的字号，参数名在正常列宽下也不显眼。只增加字重不足以解决缩小时仍变小的问题，本轮把标题字体和表格字号分别处理。
- 上轮图体高度绑定列宽，拖动工作区分割器会同时产生纵向缩放，不符合用户期望的横向适配；简单把SVG改为preserveAspectRatio=none会拉伸文字或把圆环拉成椭圆，因此改为曲线实际视口重绘、环形维持比例。
- 将Cal移到外层时仍需使用当前sourceDraftText覆盖后的target表插值；不能用固定值替代。此次仅调整React层级与标题，计算及记录/重算差值保持现有链路。

**闭坑**

- 按固定窗口高度拖左右分割器时比较卡片总高度，应保持不变；viewport高度变化和公式展开状态仍允许改变高度。极窄表格允许换行增高，不能靠裁切保证11px或隐藏关键字段。
- ResizeObserver仅观察当前SVG元素，组件卸载disconnect，不创建图片缓存；viewBox与实际像素尺寸同步，避免通过修改viewBox反复触发布局反馈。保留真实P/O、Gain、GCEO来源、节点Tooltip和权重比例。
- LVTarget重命名只影响可见标题，tableId仍为target；Prob在外层Target内且全页面仅一份，不能遗留原顶层重复卡片。公式先于三个参数卡片，不能再嵌入LVTarget。

**验证**

- `python .tmp-tone-split/check-horizontal.py`：72布局组合通过，两主题/DPR1与1.5/三种分割比例/六种容器宽度；验证组高度不随列宽变化、11px字号、600字重无衬线标题、SVG实际宽高与viewBox一致、公式无溢出及原有折叠高度差。
- 实际浏览器验证Target层级为Ratio/LVTarget/Prob、Cal只在外层第二栏；真实拖动分割器高度不变，LVTarget单元格右键仍传递原字段路径，Prob热力图按钮仍更新ToneMap_prob状态，无浏览器异常。
- Node `22.23.5` 执行 `sync:test` 六脚本121项通过；`npm run typecheck`及Node22直接执行TypeScript检查通过，`git diff --check`通过。保留 `TONE_LCE_HORIZONTAL_*` 与 `TONE_LCE_TARGET_GROUP_*` 深浅组件截图。
- 未运行本地Rust/Tauri编译或整应用桌面验收，未提交/推送；之前cqw动态高度截图属于历史方案，以本节横向适配结果为准。

### 2026-11-15：工程证据目录清理

**亮点**

- 核对实际目录 `docs/engineering/evidence/` 的文件、Git跟踪/忽略状态与全仓引用后，删除16张旧PNG、一次性 `inspect_tonetool_pyc.py` 和旧布局测量JSON，共18文件/1,197,081字节。保留最新横向适配/Target层级四张深浅截图，以及本地忽略的REA输出和反汇编文本。
- 新增 `docs/engineering/EVIDENCE_MAINTENANCE.md` 说明用途、删除影响、恢复边界并加入索引。功能文档清理已删除图片链接，ToneTool分析文档说明脚本已删除；正式代码和回归测试不变。

**痛点**

- 多轮布局迭代生成了多个过渡版本的截图，功能文档仍链接历史图片；只删文件会留下断链。本次保留功能说明与测试结果，旧图链接改为文字历史记录。
- 外部字节码辅助脚本硬编码用户本地ToneTool路径，既不是产品解析器也不在CI调用链；删除不影响当前功能，但失去该辅助工具原样复做分析的能力。原始REA与反汇编文本仍本地保留以供复查。

**闭坑**

- 历史账本中的截图名称和临时命令仅表示当时执行过；本次已清理旧图，不能继续作为当前可访问证据。代表最新实现的四张截图仍在，算法正式测试与产品代码未删。
- 仅两张RESIZE截图被Git跟踪，可从历史提交恢复；其余未跟踪或忽略文件不能保证Git恢复。清理当前文件不会清除Git历史中的PNG体积，临时浏览器夹具重跑也可能重新生成旧文件。
- 删除使用PowerShell原生命令，限定到已解析的evidence目录下普通文件，逐项核对父目录且拒绝reparse point；未递归删除整个目录，未触碰工作区外目标或用户的其他未提交代码。

**验证**

- 全仓引用检索与运行/构建目录定向检索确认依赖仅在文档/历史记录及忽略规则；Python校验剩余6个文件与预期相符、文档4个evidence链接全部存在、运行/构建/正式测试目录无引用，`git diff --check`通过。本次不运行Rust/Tauri编译，文档/证据删除不新增功能测试。
- 本轮仅改文档与证据文件，前面尚未提交的ToneMap实现完整保留；未提交/推送，未安装或重启应用。

### 2026-11-15：用户删除剩余截图后的文档同步与提交整理

**亮点**

- 用户手动删除 `TONE_LCE_HORIZONTAL_*` 和 `TONE_LCE_TARGET_GROUP_*` 四张未跟踪截图后，更新功能文档与清理说明，删除最后4个图片链接；当前evidence目录只保留已忽略的REA JSON与反汇编文本，无PNG或脚本。
- 两轮累计清理22文件/1,514,116字节；截图删除不改变ToneMap实现和正式测试。历史账本中“曾生成/保留截图”的条目是当时的验证记录，以本条当前状态为准，不再将旧截图列为现存证据。
- 按用户要求用中文提交说明整理未提交的ToneMap优化与文档/证据清理，按实现和维护两个范围分别提交，后续推送至origin/main。

**痛点**

- 四张截图未进入Git历史，手动删除后不会在git status中出现D记录，只能通过文件清单和文档链接检查发现缺失；原文继续链接会造成断链。

**闭坑**

- 清理说明不再承诺保留任何PNG；不将本地忽略的REA文件加入提交，不提交临时浏览器工具，正式新增组件和Rust测试文件须随功能改动一起提交。
- 截图不存在不影响之前已执行验证的事实，也不能将历史浏览器验证描述为本轮重新桌面验收。分割比例的Rust兼容测试仍交给CI，禁止本地编译。

**验证**

- 提交前Python检查目录只剩预期两份本地分析文件，docs中的evidence图片链接为0；`npm run typecheck`、`npm run sync:test`（121项）与新增Rust测试文件 `rustfmt --check --edition 2021` 均通过，核对Git新增/删除清单与 `git diff --check` 通过。前节Node22与浏览器验证保留为此前实际结果，本轮未重做桌面验收。
- 未重新安装或启动Tauri应用、未进行新的原生窗口截图验收。提交与推送结果以本轮交付说明和实际Git历史为准。

### 2026-12-14：HS Area 卡片底部圆角边框间隔

**亮点**

- `ChartMapMode.tsx` 中三个 HS Area 卡片共用 `hsDarkAreaBodyStyle`；在表格容器底部增加 2px、左右增加 1px 内缩，使方形表格外框与卡片圆角描边分离，修复路径限定在 HS Area 卡片。

**痛点**

- HS Area 表格原先在 body 中零间距铺满，内部方形网格边框贴近卡片的圆角外框，截图中三个卡片底角均出现描边不连续的视觉问题。

**闭坑**

- 后续调整 HS Area 卡片边框、圆角或表格尺寸时，检查 body 的左右/底部内缩，确保内部表格边框不与卡片外框重叠；三个 HS Area 卡片共用同一 body 样式，需一起回归。

**验证**

- `npm run typecheck` 通过；`git diff --check` 通过。未启动 Tauri/WebView2，未完成人工桌面截图复验，因此圆角视觉效果仍待应用运行后确认。

### 2026-12-14：HS/NS 目标卡片圆角与 HS Y 折叠摘要

**亮点**

- `ChartMapMode.tsx` 将 HS Target 和 NS Target 内三张 term 卡片统一设为四角圆角；NS Target 与 NS Probability 外卡片采用完整圆角。NS Probability 的 BV/CDF 插值标题及 BV Prob、CDF Prob 子卡标题使用上圆下直样式。
- HS Y 将 BV/MT/BT 的 EXIF 摘要行保留在折叠状态，展开时直方图和比较表仍由原有开关控制。

**痛点**

- `thresholdCardStyle` 默认仅定义上方圆角；HS/NS term 卡片也仅定义顶部圆角。直接修改共享样式会波及多个不相关页面，因此在目标卡片实例和共享 term 卡片样式中限定调整。

**闭坑**

- 调整共享 `hsTargetTermCardStyle` 时需检查 HS 与 NS 两处调用；更改 `nsNestedPanelHeaderStyle` 或 `nsNorTGroupedTitleStyle` 前需检索所有复用点，本次为 NS Probability 新增专用标题样式。
- HS Y 折叠仅隐藏图表和表格；摘要行须继续展示，且标题按钮的 aria-expanded 状态与展开行为保持一致。

**验证**

- `npm run typecheck` 通过；`git diff --check` 通过。未启动 Tauri/WebView2，未完成人工桌面圆角和折叠交互验收。

### 2026-12-14：NS Area 折叠底角与 HS Area 表格底边贴合

**亮点**

- `NsNorTAreaCard`、`NsDtAreaCard` 使用完整 12px 外卡片圆角，折叠和展开共用同一外框；HS Area 表格网格使用 11px 底角半径并去除 body 底部留白，使内部圆角沿外卡片内边界贴合。

**痛点**

- NS Area 卡片继承仅上圆角的 `thresholdCardStyle`，折叠后公式栏成为底部内容，仍会留下直角外框。HS Area 表格原本是方形网格，body 的底部内缩也会让表格边框与外卡片底边分离。

**闭坑**

- NS Area 外卡片的圆角不能依赖展开内容裁切；卡片折叠时仍须检查公式栏下方的两个外角。HS Area 内网格半径应比 12px 外框小 1px，并保持底部 body 无额外 padding，避免显露背景缝隙。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，桌面圆角效果待人工截图复验。

### 2026-12-14：HS Area 表格框线接替卡片底边

**亮点**

- `HsAreaCard` 使用内部 HS Area 网格的外框作为卡片底边，网格以 11px 底角配合 12px 卡片圆角；外层容器不再绘制独立底边，消除双线。
- HS Area 三卡布局按表格固有高度排布，不再将暗区卡片强制拉伸到上排高度，因此暗区表格边框直接落在卡片底部，表格行高不被拉伸。

**痛点**

- HS Area 的 grid row 等高约束会让行数较少的 HS Dark Area 卡片出现表格下方空白；内外层各自绘制边框则难以让表格和卡片底部圆角吻合。

**闭坑**

- 调整 HS Area 表格圆角时同步检查 3 列/2 列布局、拖动包装器高度及卡片底边是否重复绘制；内部网格边框必须位于外卡片圆角裁切区域内，表格数据行高保持固定。

**验证**

- 本轮 `npm run typecheck` 与 `git diff --check` 待执行；未启动 Tauri/WebView2，需用桌面截图确认三列和两列布局的底边贴合。

### 2026-12-14：HS Area 自然高度布局保持卡片等宽

**亮点**

- HS Area grid 保留自然行高，同时对每个 grid item 包装器和 `HsAreaCard` 显式使用 `width: 100%`、`minWidth: 0` 与 stretch 对齐，让 Bright、Middle、Dark 卡片始终占满各自等分列。

**痛点**

- 为移除暗区卡片表格下方的空白而把 HS Area grid 改为 `alignItems: start`，导致卡片包装器按内部表格内容收缩，Dark Area 与 Bright/Middle 不等宽。

**闭坑**

- HS Area 布局调整需分别验证网格列等分和网格行自然高度；不要用 start 对齐解决纵向空白，应用 stretch 与显式 100% 宽度，同时避免恢复全组固定等高行。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，需检查 Bright/Middle/Dark 等宽及表格底边贴合。

### 2026-12-14：HS 卡片折叠状态恢复同步

**亮点**

- 核实 HS Target、HS Y、HS Weight 都通过 `chart_hs_card_collapsed` 保存到 `isp6s_ae_visual`，由 `useShellBootstrap.ts` 订阅并写入 state.toml；`hsY` 已包含在 Rust/TypeScript schema 默认字段与前端白名单卡片 ID 中，无需新增持久化字段。
- `HsTargetCard` 增加对持久化 `initialExpanded` 的同步；HS Target、HS Weight、HS Y 的折叠处理器先更新局部状态，再调用父级保存回调，避免在 React state updater 中产生持久化副作用。Target/Weight 按钮同时暴露 `aria-expanded`。

**痛点**

- HS Target 只在 mount 时读取 `initialExpanded`，外部恢复/聚焦展开时本地状态可能与 Zustand/TOML 状态分离；HS 折叠处理器在 state updater 中调用持久化回调，副作用可能在严格模式重复执行。

**闭坑**

- 新增可折叠 HS 卡片必须加入 `HsMetricCardId`、`HS_METRIC_CARD_ORDER`、collapsed sanitizer 和 `renderHsMetricCard` 的初始态/变化回调；确认启动恢复后组件状态跟随 props。持久化回调不得放进 React state updater。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，重启后恢复仍需桌面验收。

### 2026-12-14：HS Y 直方图子卡持久化与表格色调

**亮点**

- 新增 `chart_hs_y_histogram_collapsed` 作为 `isp6s_ae_visual` 的独立布尔偏好，组件从 Zustand 受控读取并通过现有视觉状态订阅写入 TOML；旧 state.toml 缺少字段时 Rust serde 默认展开。
- Bright-Tone Y Metering range 与 BT Pseudo_Y 表格的网格单元使用与 Pseudo-high AOE 分组单元相同的 `colorNeutralBackground2`；Metering range 表格底角设为直角。

**痛点**

- Y 值直方图是 HS Y 卡片中的嵌套子卡，原先只有 `useState(true)`，并未接入外层 HS 卡片折叠持久化字段，因此每次挂载都会展开。

**闭坑**

- 嵌套卡片折叠偏好必须有独立的可选前端字段和 Rust `#[serde(default)]` 字段，不能混入顶层卡片 ID 白名单；继续通过现有 store 订阅和串行 stateIo 保存，不引入 localStorage。
- 若要区分父卡片重启恢复与子卡片记忆，子卡片应由视觉 store 受控并确保旧 TOML 默认状态可读取。

**验证**

- `npm run typecheck` 与 `git diff --check` 通过；`rustfmt --check --edition 2021 src-tauri/src/config/state_schema.rs` 未通过，因为该既有文件整体格式与 rustfmt 默认输出不一致（检查未改写文件）。未启动 Tauri/WebView2；serde 默认值/往返测试留给 CI，子卡重启恢复需桌面验收。

### 2026-12-14：BT Y 插值表移除冗余标题行

**亮点**

- `ChartMapMode.tsx` 的 Bright-Tone Y Metering range 表格移除可见 caption 行，保留 table 的 aria-label；BV 行和左侧标签列（BV、Brightest%）使用 `colorNeutralBackground1` 表格底色，数值文本高亮继续沿用现有样式。

**痛点**

- 上一轮将整张表格网格统一着色，未区分此次指定的轴行与标签列；本轮在该表局部覆盖背景，避免改变 BT Pseudo_Y 表格。

**闭坑**

- 修改仅限 BT Y Metering range 的 caption、BV 行和左侧列；数值来源、可编辑单元格及命中索引保持既有实现，去除可见标题后仍需保留可访问表名。

**验证**

- `npm run typecheck` 通过；未启动 Tauri/WebView2，颜色及行高变化尚未进行桌面截图复验。

### 2026-12-14：BT Y 插值表轴区强调与 Pseudo_Y 配色回退

**亮点**

- Bright-Tone Y Metering range 的 BV 行和 BV/Brightest% 左列使用与 Pseudo-high 分组一致的 `colorNeutralBackground2`；通过 `gridAutoRows: minmax(32px, auto)` 与左侧 Final 对照表行高对齐。
- BT Pseudo_Y 移除前一轮新增的背景色覆盖，恢复 `faceBvDrColumnHeaderStyle`、`hsDarkAreaRowHeaderStyle`、`hsDarkAreaDataCellStyle` 原有的主题/命中态背景规则。

**痛点**

- 前轮为轴区设置的 NeutralBackground1 与整体背景融合；同时将 Pseudo_Y 所有单元格强制染色，覆盖了原有命中态的背景语义。

**闭坑**

- 区分上方 BV 轴表与下方 BT Pseudo_Y：仅上方轴行及首列使用统一强调底色；下方表格须保留单元格原有状态样式。行高与相邻 Final 对照表使用 32px 最小行高对齐。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，需通过桌面截图确认配色和行高。

### 2026-12-14：Bright-Tone Y 轴标签背景与数值底色区分

**亮点**

- Bright-Tone Y Metering range 的 BV、Brightest% 左侧标签沿用 `hsDarkAreaRowHeaderStyle` 的 `HS_WEIGHT_BV_BACKGROUND`，与 EXIF TAG 表头使用的 `faceBvDrColumnHeaderStyle(false)` 背景令牌一致；BV 行数字 cell 清除列头底色，Brightest% 数值继续沿用默认数据 cell 样式。

**痛点**

- 之前用单一强调 helper 将 BV 行和 Brightest% 数据行整行着色，造成数字底色也被覆盖，无法区分标签与数据。

**闭坑**

- Bright-Tone Y Metering range 中只给左侧 BV/Brightest% 标签列应用轴标签底色；数字格保留默认背景与 active 文本反馈，不在整行层级覆盖背景。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，需桌面截图复验标签底色和数字单元格默认底色。

### 2026-12-14：BT Pseudo_Y 热力图与图片散点图

**亮点**

- `ChartMapMode.tsx` 的 BT Pseudo_Y 标题单元格复用 `hsYSubcardTitleStyle.background`，与 BT Y Final 标题栏一致；右侧新增热力图和散点图按钮，开关及命中数/参数值模式复用 `useChartTableHeatmapMode("HS_Y_Pseudo_Y", true)`，经既有视觉状态订阅持久化。
- 图表开启时，通过现有批量字段读取入口按可见图片范围请求 BV、Final_OE、BT_ORIG_Y、BT_OECORR_Y；EXIF Final_OE 除以 100 转为参数表 Clip% 刻度，ΔY 为 OECORR−ORIG。缺少 BV/Clip 的图片不绘图，缺少 ΔY 时仍可参与坐标统计。
- 热力图按 BV/Clip 双线性插值涉及的节点分别去重计数，默认左键选中命中图片、右键跳转参数源码；右键热力图按钮切换参数值/命中数。散点图在表格下方按相同轴节点显示连续坐标，悬停显示 BV/Clip%/ΔY、点击聚焦图片，Ctrl 点击切换选择；选中图片使用独立颜色。
- 散点按普通/选中两类合并为两条 SVG path，路径与坐标使用 useMemo，悬停不重建全部路径；不新增全局缓存、Canvas、观察器或后台任务。新增提示补齐五语资源。

**痛点**

- 既有 Face 散点图使用 BV/DR，不能直接把其 DR 字段与提示用于 Pseudo_Y；新图需要 BV/Clip% 轴和正确的 OE 单位换算，否则图片会落到错误的插值区间。
- 参数缺失时不能用零补齐；同一图片会参与多个插值节点，热力图各节点命中数相加不等于图片总数。

**闭坑**

- 检查 `requestedHeatmapFields` 与恢复模式自动请求列表都包含 Pseudo_Y；批量结果仍由 entries/revision/fieldsKey 隔离，读取失败和进行中不得触发命中图片选择。
- `scripts/face-link-target.test.mjs` 覆盖 OE 单位、缺失坐标、精确节点/中间点/范围外钳位、路径去重、散点选图及读取失败拦截；新增子卡开关继续使用现有模式字典，不修改 Rust 持久化结构。

**验证**

- `npm run typecheck`、`git diff --check` 通过。Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 通过（91 项）；最后一次路径 memo 调整后定向复验四项 HS Pseudo_Y 测试全部通过。
- 未运行 Rust/Tauri 编译，未在 WebView2 中做桌面交互、深浅主题或大目录性能实测；图标排布、图表选图与重启模式恢复仍待实际窗口验收。

### 2026-12-14：HS 图标按钮悬浮对比与 Pseudo_Y 零值颜色

**亮点**

- `ChartMapMode.tsx` 的内容区增加 `data-chart-tab`，仅在 HS 区域统一为直接包含 SVG 的图标按钮提供主题色悬浮背景、on-brand 图标色、边框/阴影与轻微位移。键盘 focus-visible 使用相同对比色并增加焦点轮廓；禁用按钮不进入该交互态，减少动效偏好下取消位移和过渡。
- `HsWeightEditableCell` 增加默认开启的 `dimZero` 参数；`HsYParameterCell` 显式关闭零值弱化，使 BT Pseudo_Y 的有效零值沿用普通数值颜色，命中零值仍沿用命中颜色。原 HS Weight 零值弱化行为保留。

**痛点**

- 旧悬浮选择器依赖英文 aria-label 的 Jump/Collapse/Expand 前缀，无法匹配中文图表按钮；内联 background/color 还会盖过普通样式表的悬浮声明，使开启状态背景与标题栏混合。
- BT Pseudo_Y 的三个零值继承 `HsWeightEditableCell` 的 `HS_WEIGHT_ZERO_TEXT_COLOR`，并非数据缺失或禁止编辑；仅调整数据格 style.color 会被该共享组件再次覆盖。

**闭坑**

- HS 图标悬浮规则通过内容区的 HS 属性限定范围，对背景/文字/边框使用局部 `!important` 覆盖按钮内联状态颜色；不使用 aria-label 文案判断按钮功能。检查已开启、未开启、禁用、键盘焦点及减少动效状态。
- HS Y 参数中的零是有效数值，不能复用 HS Weight 的零权重弱化语义。`scripts/face-link-target.test.mjs` 验证 0/0.0/-0、普通数值及命中颜色，并验证旧 HS Weight 零值配色仍保留。

**验证**

- `npm run typecheck`、`git diff --check` 通过；Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 全部 92 项通过。
- 未启动 Tauri/WebView2，悬浮动画、焦点轮廓与深浅主题对比仍需实际桌面窗口验收；未运行 Rust/Tauri 编译。

### 2026-12-14：HS 图标空闲背景统一与 Area 底边对齐

**亮点**

- HS 内容区内 SVG 图标按钮的空闲背景统一覆盖为 `colorNeutralBackground1`，与源码跳转按钮相同；热力图/散点图 `aria-pressed=true` 时保留已开启背景，悬浮/键盘焦点使用品牌底色和 on-brand 图标色。
- HsAreaCard 在共享网格行中填满高度，内部 body/table wrapper/grid 形成完整 flex 高度链。用 `rowCount` 计算三卡最大数据行数，短表格把 BV 角单元与全部列头合并拉高 `1 + (maxRows - ownRows)` 个 24px 行，使固定高度的数据区底边与最长表格相同，并由 11px 内角圆弧贴合外卡片内侧。
- HS Bright/Middle/Dark Area 与 HS Weight 源码跳转图标提示改为中文。
- HS Y 的 BT Y Final 表格和 BT Y 动态插值表底角改为 7px；后续排查发现外卡片与内表格边框宽度不同，本次已统一修正外卡片边框及外弧半径。

**痛点**

- HS 图标空闲底色此前混用 `sourceButtonStyle` 的 `NeutralBackground3` 与源码跳转 `NeutralBackground1`；启用的 aria-pressed 图标还需要保留独立背景状态。
- Area 卡片在布局网格内纵向拉伸，但 table 高度仍由固定数据行决定；外卡片按最长卡片对齐时，短表格与卡片底边之间留下空白，两个圆角无法贴合。可通过扩大首行轴标题区填平行数差，保留所有实际参数数据行高度。
- HS Y 两个子卡外框使用 8px 圆角及 1px 边框，内层表格却用 6px 圆角，和外卡片内侧理论 7px 弧线相差 1px，底角出现细缝/错位。

**闭坑**

- HS 图标通用 CSS 只覆盖 HS data-chart-tab；悬浮状态须覆盖内联背景但不能抹掉 aria-pressed 开启状态，也要排除禁用按钮并支持减少动效。
- HS Area 行数补差只扩展 BV 角/列头网格行，不插入虚构数据行或更改表头值；每卡新增 headerExtraRows 前同时核对 `source.rowCount` 与全组三卡 max rowCount。
- 非 HS 页仍使用共享按钮样式。修改前核对每个 `sourceButtonStyle` / `groupSourceButtonStyle` 调用所在 tab，避免把 HS 配色泄漏至 Face/Touch/NS。
- 带 1px 边框的圆角卡片若由内层表格框线贴合底角，内层圆角应为 outerRadius−1px；HS Y 的8px父卡对应7px子表格半径。

**验证**

- `npm run typecheck` 与 `git diff --check` 通过；Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 共 95 项通过，覆盖 HS Area 标题行补高/底角对齐、HS Y 内外圆弧匹配、图标背景/中文提示，以及此前 HS Pseudo_Y 和零值颜色回归。
- 未启动 Tauri/WebView2；两栏、三栏底边弧线、卡片高度和真实 hover 仍需桌面截图验收。

### 2026-12-14：HS Y 表格避免继承 Area 行高拉伸

**亮点**

- `hsDarkAreaGridStyle` 只在调用方显式传入 `dataRowCount` 时启用 HS Area 的 `height: 100%`、flex 拉伸和补齐标题行；HS Y 的 BT Y Final、动态插值及参数表调用保留自然行高。
- `scripts/face-link-target.test.mjs` 同时断言 HS Area 表格仍有固定行轨道和满高布局，以及默认 HS Y 样式不包含高度或 flex 拉伸。

**痛点**

- 两类表格共用网格样式；将 Area 底边对齐规则无条件加入共享样式后，HS Y 的网格行随卡片剩余空间被拉伸，表格内容布局异常。

**闭坑**

- 修改共享表格样式时逐一检查 HS Area、HS Y Final、HS Y 动态插值和其他默认调用；需要内容自适应的表格不得继承容器满高或 flex 拉伸。

**验证**

- `npm run typecheck` 通过；Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 通过；未启动 Tauri/WebView2，未进行桌面截图验收。

### 2026-12-14：HS Y Final 与动态插值卡片圆角贴合

**亮点**

- HS Y 子卡外框改为与内部表格一致的 1.5px `HS_WEIGHT_FRAME_BORDER`，外圆角设为 8.5px；内侧表格与动态插值裁切容器统一用 7px 底角，使两层边框厚度差参与内弧半径计算。
- `scripts/face-link-target.test.mjs` 检查外卡片边框宽度、外弧半径及 Final/动态表格内弧半径一致。

**痛点**

- 原子卡外框为 1px、表格框为 1.5px，但底角半径只按半径差设置为 7px；不同边框厚度使内外框的弧线偏移，截图中两张卡片底角均未贴合。

**闭坑**

- 圆角嵌套计算需使用 `innerRadius = outerRadius - borderWidth`，并确保参与贴合的外框与内框边线厚度一致；对 flex 裁切容器还需确认裁切半径与表格框外沿同值。

**验证**

- `npm run typecheck`、Node 22.24.0 的 `scripts/face-link-target.test.mjs` 和 `git diff --check` 待执行；未启动 Tauri/WebView2，桌面圆角贴合仍需截图验收。

### 2026-12-14：HS Y 子卡移除重复外框

**亮点**

- `hsYRangeCardStyle` 不再绘制额外边框；BT Y Final 表格保留自身 1.5px 外框并负责底部圆角。动态插值改由 `hsYBrightTablesStyle` 绘制唯一内容区外框，BV 范围表和 Pseudo_Y 内网格去除重复整框，Clip% 转换区移除与容器重叠的底线。
- HS Y 直方图卡复用无边框基础样式，避免和其标题栏外观叠出额外卡片轮廓。

**痛点**

- 外卡片与表格都绘制完整边框，1.5px 描边相邻叠加后表现为双线；动态插值容器的裁切圆角又与子表格自身框线并存，截图中形成明显间隙和多余外框。

**闭坑**

- 圆角表格应明确唯一边框所有者；复合表格由内容区 wrapper 负责外框时，子网格只绘制单元格分隔线，最末行不再重复画容器底线。

**验证**

- 本次验证命令结果待补；未启动 Tauri/WebView2，需桌面截图确认动态插值 wrapper 底角与边框贴合。

### 2026-12-14：HS Y 宽屏四栏内容布局

**亮点**

- HS Y 展开内容改为宽屏四栏 CSS Grid：摘要占第一、二栏，Y 值直方图位于第三栏并以横向分隔线标出区域、拉伸填满所在网格行，SVG 随容器高度缩放；BT Y Final 与动态插值表位于第四栏并保持横向并排。容器窄于 1120px 时回退为直方图/表格双栏，窄于 680px 才退回单栏，折叠时摘要横跨整行。
- 布局由 `chart-map-hs-y-layout` 等局部 class 控制，不修改其他 HS 卡片的共享布局。

**痛点**

- 原 HS Y 内容为直方图整行、两张表格并排，无法按指定的第三栏/第四栏组织；初版四栏改造在中等窗口退为单栏，且表格改成纵排，直方图也未随网格行拉伸填满。

**闭坑**

- 调整该布局需同时验证宽屏第三/第四栏位置、中等宽度直方图/表格双栏、窄容器单栏回退、HS Y 折叠摘要占满宽度，以及第四栏两表横排可读性和直方图纵向填充。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，实际桌面布局需截图确认。

### 2026-12-14：HS Y 按上下分区排列直方图和表格

**亮点**

- `src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx` 恢复 HS Y body 的纵向 flex 排列：摘要一行、直方图独占下一行、两张 BT Y 表卡在下方使用 0.9:1.6 的网格列横向并排。直方图区域保留上下主题分隔线。
- 移除四列布局、容器宽度切换和直方图满高拉伸，SVG 恢复自身宽高比；折叠直方图后不再保留与两张表等高的空白。

**痛点**

- 此前将用户描述的第三/第四栏理解为横向 CSS 列，造成直方图与表格并排及大面积空白；用户本意是标题、摘要之后的第三、第四个纵向分区。

**闭坑**

- HS Y 顶层始终按摘要、直方图、表格区依次纵向排列，只有表格区内使用两列；删除了强制旧四列布局的过时样式断言，既有计算与边框回归检查保留。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`（95 项）及 `git diff --check` 均通过；未运行 Tauri/WebView2 桌面截图验收。

### 2026-12-14：HS Y 直方图移除摘要下方空档

**亮点**

- `.chart-map-hs-y-histogram` 使用 `margin: -10px -12px 0` 抵消 `hsYBodyStyle` 的 10px 行间距和 12px 水平内边距；移除多余的直方图顶边，使其紧接已有摘要底线，区域宽度扩展到 HS Y 内容栏。
- SVG 显式设置 `width: 100%` 与原始宽高比 `760 / 250`，展开时图形随容器宽度填充且不裁切纵横比；仍由既有 `chart_hs_y_histogram_collapsed` 状态控制展开/折叠。

**痛点**

- 统一 body gap 在摘要和直方图之间保留 10px 空档，直方图顶边再次绘制分隔线；按钮若显示向下箭头代表用户已折叠直方图，折叠状态下自然只显示标题带，图形本体不会渲染。

**闭坑**

- 调整此处需检查摘要底线与直方图容器的相邻关系、折叠记忆状态以及 SVG 100% 宽度和宽高比；不能仅凭折叠截图判断展开图高度异常。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`（96 项）与 `git diff --check` 均通过；未启动 Tauri/WebView2，展开态宽度和间距仍需桌面截图复验。

### 2026-12-14：HS Y 图表与双表格贴齐内容栏边缘

**亮点**

- `.chart-map-hs-y-panels` 增加 `margin: 0 -12px`，抵消 `hsYBodyStyle` 水平 padding；Final 表靠左贴齐 HS Y 内容边界，动态表靠右贴齐，既有 10px 中缝保留。Grid 的 stretch 对齐让两张表卡顶边一致。
- 直方图 wrapper 继续以 `margin: -10px -12px 0` 同时抵消纵向 gap 和水平 padding；测试显式检查直方图与表格区各自的边缘扩展、列比和顶部拉伸行为。

**痛点**

- HS Y body 的 12px 水平 padding 约束子项默认宽度，导致图表栏与底部两张表卡整体内缩，虽表格两列在 wrapper 内并排，左右边缘仍未对齐到内容区域边界。

**闭坑**

- 当子区域需贴齐 padded body 边界时，必须显式抵消父级水平 padding；同时保留双表之间的 gap，并确保 grid items stretch，避免边界贴齐后表卡高度或顶部错位。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`（97 项）和 `git diff --check` 均通过；未运行 Tauri/WebView2，贴边视觉效果仍需桌面截图验收。

### 2026-12-14：HS Y 直方图标题卡移除内缩

**亮点**

- `.chart-map-hs-y-histogram` 保留负边距以抵消 body padding，但移除之前为“补回”边缘加入的 `padding: 0 12px`；直方图标题卡显式 `width: 100%`，让浅紫标题背景延伸至包装栏左右边缘。
- `scripts/face-link-target.test.mjs` 断言 wrapper 不再有水平 padding，并检查直方图卡自身宽度为 100%。

**痛点**

- wrapper 的负边距已将包装栏扩展至 HS Y body 边界，内部 12px padding 又把直方图标题背景推回栏内，造成截图中左右各有明显空带。

**闭坑**

- 用负边距扩展至父容器边缘时，需检查包装层的 padding 是否重新造成子卡内缩；宽度贴边由子卡 `width: 100%` 保证，不应再补回同量水平 padding。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`（98 项）和 `git diff --check` 均通过；未运行 Tauri/WebView2，仍需桌面截图确认标题卡实际贴边。

### 2026-12-14：HS Y 双表底角贴齐外卡片

**亮点**

- `.chart-map-hs-y-panels` 底部外扩 12px，抵消 `hsYBodyStyle` 展开态的底部 padding；grid items 保持 stretch，使 BT Y Final 左表底边与 BT Y 动态插值右表底边落在相同高度，并贴近 HS Y 外卡片底边。

**痛点**

- 双表区此前只抵消左右 12px padding，body 底部仍保留 12px 留白，因此两个表格的底角都高于 HS Y 卡片底角。

**闭坑**

- 要求内容边缘贴齐外卡片时需分别核对四个方向的父级 padding；左右负边距并不能自动抵消底部 padding，折叠态不渲染此双表区，因此其 12px 外扩只对展开内容生效。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs`（98 项）和 `git diff --check` 均通过；未运行 Tauri/WebView2，底角贴合仍需桌面截图复验。

### 2026-12-14：HS Y 动态插值卡片上角对称圆角

**亮点**

- BT Y 动态插值标题专用样式 `hsYBrightInterpolationTitleStyle` 只将左上、右上圆角设为 7px；动态表格内容 wrapper 保留原来的下方 7px 圆角，不改动其余角。
- 继续由内容 wrapper 持有唯一表格外框，不给父卡新增描边，避免重现双边框。

**痛点**

- 动态插值标题栏与数据 wrapper 使用方角上沿，卡片底部已经圆角而顶部仍直角，视觉不对称。

**闭坑**

- 动态插值卡只需调整标题栏左上、右上两个角时，限定使用专属标题样式；内容 wrapper 的底角及其余边框保持原值，不改动 HS Y Final 等共享标题栏。

**验证**

- 已将内容 wrapper 圆角恢复为 `0 0 7px 7px`，只保留标题栏上角 7px 圆角；本轮 `npm run typecheck`、Node 回归与 `git diff --check` 待执行。未运行 Tauri/WebView2。

### 2026-12-14：HS Y Final 标题栏上角圆角

**亮点**

- BT Y Final 数值对照表使用专属 `hsYFinalComparisonTitleStyle`，左上和右上设为 7px，复用现有语义背景、字号和底部分隔线；表格框线及底角样式保持不变。
- Node 回归检查 Final 与动态插值两个标题栏上角均为 `7px 7px 0 0`。

**痛点**

- BT Y Final 仍使用方角共享标题栏，而动态插值标题已经设置上角圆角，两个并排表卡标题视觉不一致。

**闭坑**

- 两个 HS Y 表标题可复用视觉属性，但圆角修改用各自专属样式，以免影响其他共用 `hsYSubcardTitleStyle` 的区域。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 与 `git diff --check` 均通过；未运行 Tauri/WebView2。

### 2026-12-15：BT Pseudo_Y 散点叠加到参数网格

**亮点**

- BT Pseudo_Y 的散点按钮现复用 Face `fd_th_tbl` 的 Canvas 图层叠加模式：按 BV/Clip% 轴插值定位点，叠加在数值网格区域，选中图片使用品牌色、未选中图片使用黄色；最近点悬浮显示 BV/Clip%/ΔY，点击最近点选择图片，Ctrl/Meta 点击切换选择。
- Canvas 只在散点模式启用且轴有效时挂载，尺寸由局部 `ResizeObserver` 更新并在卸载时断开；不再把额外 SVG 散点图作为表格底部行，移除旧独立图表实现。

**痛点**

- 旧散点图插入表格下方并使用独立坐标区，无法像 `fd_th_tbl` 在对应表格网格内呈现点位，且额外撑高卡片。

**闭坑**

- 表格覆盖层必须跨越数据网格行并排除 caption、BV/Clip 轴标题行和行标签列；指针坐标以覆盖层自身尺寸映射，避免包含轴标题偏移。Canvas 观察器必须随模式关闭或组件卸载清理。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 与 `git diff --check` 均通过；未启动 Tauri/WebView2，散点叠加和选择交互需桌面验收。

### 2026-12-15：BT Pseudo_Y 状态行与换算字段扩展

**亮点**

- 散点悬浮 BV/Clip%/ΔY 从点旁浮动框移至 BT Pseudo_Y 标题左侧单行状态，移除覆盖表格数值的 tooltip。
- 换算表将 Final_LTM_OE 与 Clip% 合并显示为 `OE(Clip%)`，两数各自四舍五入到整数；Pseudo Delta-Y 仍按原 EXIF 整数、参数一位小数格式。新增 GreenS Delta-Y 与 BT_Y，复用 Final 对照表的 Green Suppress 和 BT Final 计算；EXIF 行标签使用五语种新 key，简体为“EXIF数值”。
- 换算表标题行和两条数据分隔线统一为 1px 主题边框；Node 测试覆盖四舍五入、列映射、hover 状态行及五语言键存在性。

**痛点**

- 散点 tooltip 会遮挡 BT Pseudo_Y 单元格值；旧换算表独立显示 OE/Clip 两列，且没有 GreenS Delta-Y、BT_Y 对照。

**闭坑**

- 参数侧 BT_Y 应按 `BT_ORIG_Y + Pseudo Delta-Y + (EXIF BT_Final_Y - EXIF BT_OECORR_Y)` 复用左侧表格算法；参数 GreenS Delta-Y 当前与 EXIF GreenS Delta-Y相同。新标签必须同步五种语言；小数格式只针对 OE/Clip 列取整，Pseudo Delta-Y 沿用已有精度规则。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 和 `git diff --check` 均通过；未启动 Tauri/WebView2，桌面排版和 hover 状态仍需验收。

### 2026-12-15：BT Pseudo_Y 换算表长标题保持单行

**亮点**

- 可见换算表改为按字段语义分配五列：来源 48px 起、Final_LTM_OE(Clip%) 130px 起、其余三列分别按短标题分配空间；标题和 EXIF/参数来源标签使用 nowrap，避免长 OE/Clip 标题折行并增加表头高度。

**痛点**

- 五列等比例分配宽度时，Final_LTM_OE(Clip%) 标题宽度不足而换成两行，挤压相邻数据列并增加表格首行高度。

**闭坑**

- 混合技术字段的表格不可平均分列；为最长标题设置明确最小宽度，并给短字段缩小轨道，同时检验来源标签在窄列内不折行。

**验证**

- `npm run typecheck`、Node 22.24.0 执行 `node --test --test-reporter=dot scripts/face-link-target.test.mjs` 与 `git diff --check` 均通过；未运行 Tauri/WebView2，目标窗口下的单行效果仍需桌面截图确认。

### 2026-12-15：应用界面/等宽字体设置与 OE 数据居中

**亮点**

- 通用设置新增 `FontSettings.tsx`：字体搜索、右侧预览、应用/取消和分别恢复默认；Fluent Dialog 管理模态焦点，颜色使用现有主题令牌。新增五语言资源。
- `src/theme/fonts.ts` 统一家族转义、界面/等宽回退栈及 fixed-pitch 筛选；App 与列设置窗口应用相同偏好。源码、公式、Normal/Face 表、数值网格、提示及 Tailwind 字体接入变量，避免固定字体屏蔽用户选择。Canvas 直方图标签和图片列表文字宽度缓存同步字体变化。
- `settings.font_family` / `settings.monospace_font_family` 经现有串行设置接口保存；旧 TOML 缺失字段默认为空字符串。系统字体通过 `list_system_fonts` blocking 任务枚举，最多返回 4096 个家族名称和字宽属性，完成即释放原生 GDI DC；列表关闭释放引用并隔离迟到结果，不缓存字体二进制。
- HS Y 换算表两行的 Final_LTM_OE(Clip%) 数值使用专属居中样式，其他列格式保持原值。

**痛点**

- 原界面、源码和公式存在多处固定家族，仅修改 body 无法影响 Fluent 控件和内联字体。使用统一令牌代替逐个页面设置不同的用户偏好。
- GDI `TMPF_FIXED_PITCH` 位含义反向，未置位才为固定字宽；若直接按标志名判断会错误过滤列表。配置保存失败必须留在弹窗显示错误，不能先应用后静默吞掉异常。
- 浏览器组件验收使用模拟 IPC；本机没有编译新的 Tauri 接口，因此原生字体列表与重启后 TOML 恢复尚未实测。

**闭坑**

- 新字体只通过 `src/theme/fonts.ts` 构造回退栈；需要定制局部字体的预览区不得被全局样式属性选择器强制覆盖。字体字段的新增/重置同时检查 Rust schema、前端默认值与串行保存逻辑。
- Windows 字体枚举仅由设置弹窗按需请求，使用 `DEFAULT_CHARSET` 且剔除竖排 `@` 家族；关闭后不将进行中结果重新写回列表。
- 新增 Rust 命令同步注册 `commands/mod.rs` / `lib.rs` 和类型化 IPC，核对现有 capability 后无需新增系统权限。旧桌面二进制没有新命令，需 CI 生成新产物才能原生验收。

**验证**

- `npm run typecheck` 通过；Node 22 执行 sync:test 所列全部八个测试文件通过，新增字体搜索、回退、取消/应用/独立重置、保存失败及五语资源测试，现有 HS/Face/Tone/图片/工作区回归通过。
- `rustfmt --check --edition 2021 src-tauri/src/commands/font_cmds.rs src-tauri/src/config/font_settings_tests.rs` 通过；既有 schema、commands/mod.rs 和 lib.rs 使用 `rustfmt --emit stdout --config skip_children=true` 解析通过。本地未执行 Cargo 或 Tauri 编译/测试；新增旧 TOML 往返和 Windows 枚举测试交 CI。
- Edge 无头浏览器组件夹具：深浅主题两个字体弹窗共四种组合、应用设置、等宽列表过滤、560×620 小窗口操作区边界检查通过；枚举和保存 IPC 为模拟值。样式截图归档于 `docs/engineering/evidence/FONT_SETTINGS_{DARK,LIGHT}.png`。
- `git diff --check` 通过；临时浏览器夹具、辅助脚本和隔离浏览器配置目录已清理，仅保留两张样式证据截图。

### 2026-12-16：详情 bcompare 与 Tone.cpp 底角改为直角

**亮点**

- `Isp6sAeVisual.tsx` 的 `DetailsPanel` 统一使用 `8px 8px 0 0`，移除 bcompare/tone_cpp 的四角圆角特例；外卡片顶部圆角保持原样。
- 两页共用的 `ImagePane/ParaCheckMode.tsx` 将内容卡片 `cardStyle.borderRadius` 从 `0 0 7px 7px` 改为 `0`，使内部表格底边不再被圆角裁切。

**痛点**

- 外层详情卡片和内部对比表容器分别裁切底角，仅修改外层仍会留下内表圆角。检索确认 ParaCheckMode 仅在 bcompare 与 Tone.cpp 详情页挂载。

**闭坑**

- 核对外卡片与内表容器两层 overflow/radius；其他详情页原先已为底部直角，无需改动其内容组件。

**验证**

- `npm run typecheck` 与 `git diff --check` 均通过。未启动 Tauri/WebView2，实际桌面底角效果尚未截图复验。

### 2026-12-16：HS/NS 切图保留完整 EXIF 快照消除缺失态闪烁

**亮点**

- `useSelectedImageToml.ts` 接管选中图的显示快照：同一数据集切图时保留完整对象，读取完成后一次替换；以目录、entries 引用、元数据 revision、workspace session 限定范围，失败/无选图/数据集变化显示空数据，迟到请求不更新状态。
- `Isp6sAeVisual.tsx` 点击处理器与显示 effect 共用局部进行中读取，保留已有 loadRevision 检查；`ImagePane` 用 aria-busy 表达正在读取，不增加布局占位、不卸载图表。
- `ChartMapMode.tsx` 的 live HS 阈值/权重和 NS 概率同时绑定源码身份与 EXIF 快照，避免新图应用前一张图的插值结果。重复相同回传结果仍返回原 state。

**痛点**

- 原选中图 effect 每次先执行 `setSelectedTomlData({})`，数值、缺失提示和 Target 背景在空值/有效值之间切换，是可定位的闪烁来源；卡片 key 本身稳定，未发现图片 key 导致这些卡片重挂载。原点击处理器和 effect 还各自读取同一 TOML。
- live 子卡结果原先只认参数文件，图片已切换而子卡 effect 尚未回传时会短暂使用旧图计算值。
- 第一轮浏览器夹具参数缺省值不合理导致 renderer 退出，修正为真实回归参数轴及缺失字段返回空后完成验证；没有将失败夹具或实际桌面性能写成通过。

**闭坑**

- 无闪烁不能通过永久忽略新 EXIF 或取消请求隔离实现；切图时保留旧完整结果仅限同一数据集的加载期，最终失败必须清空，快速 A→B→A、换目录/换 entries/元数据更新都需回归。
- 组件需要随数据变化重新执行计算和 React 协调，但 DOM 结构应保留；不要随图片改卡片 key，也不要在 loading 时用整卡占位替换已有组件。
- 只有当前显示快照及既有最后选中图快照，无全目录新增缓存；进行中请求完成释放引用，卸载后不 setState。

**验证**

- `npm run typecheck` 通过；Node 定向 EXIF 53 项通过，覆盖同目录无空帧、共享读取、迟到回复、目录/entries/revision/session 隔离、失败清空和卸载。Node 22 执行 sync:test 所列全部八个测试文件通过，覆盖图片同步、工作区持久化、EXIF、标题栏、Face/HS/NS、Tone、排序和字体设置。
- Edge 无头组件检查通过（真实 ChartMapMode 与 useSelectedImageToml、模拟 IPC）：200ms 切图延迟，HS 123 / NS 39 个 section/input 节点保持原实例，空数据帧 0、参数源码重读 0、输入焦点保留。证据在 `IMAGE_SWITCH_COMPONENT_CHECK.json` 与两张 HS/NS 截图；未在 Tauri/WebView2 运行产物中验收，未测量 CPU/内存或承诺具体性能降幅。
- `git diff --check` 通过；临时浏览器夹具及专属配置目录已清理，保留 JSON 与两张截图证据；未运行本地 Rust/Tauri 编译。
