# LUXE 遥测与 Aptabase MCP

LUXE 使用 Aptabase 托管遥测。启用后，每个 Windows 用户在每种构建模式下每天最多发送一次成功的 `app_started` 事件，按 UTC 日期计算。Debug 事件进入控制台的 **Debug Data**，Release 事件进入生产数据。应用启动或打开遥测开关时尝试发送，设置中的「刷新状态」只查询 Rust 返回的本机状态。

## 数据范围

**设置 → 通用**底部的遥测卡片只有一个总开关。开启后，表格展示启动统计、设备厂商、型号、处理器名称和稳定机器码。时间和随机会话 ID 在发送时生成。

### Aptabase 事件字段

| 字段 | 数据来源与取值 | 统计用途 |
| --- | --- | --- |
| `eventName` | 固定为 `app_started` | 按启动事件过滤 |
| `timestamp` | UTC 事件时间 | 按小时或日期观察启动量 |
| `sessionId` | 本次事件生成的临时随机 ID | 会话汇总 |
| `systemProps.appVersion` | LUXE 打包版本 | 比较各版本覆盖率 |
| `systemProps.isDebug` | Rust 构建模式 | 分开查询 Debug 和 Release |
| `systemProps.sdkVersion` | 遥测客户端标记 `aptabase-luxe@1` | 识别发送端 |
| `systemProps.osName` | 固定为 `Windows` | 按操作系统归类 |
| `systemProps.osVersion` | Windows 大版本 `10`、`11` 或 `unknown` | 观察兼容性覆盖 |
| `props.architecture` | LUXE 编译目标，例如 `x86_64`。模拟运行时仍是编译目标 | 评估架构覆盖 |
| `props.cpuVendor` | Windows 返回的 CPU 厂商映射为 `intel`、`amd`、`other` 或 `unknown` | 比较厂商类别 |
| `props.logicalCores` | 进程可用逻辑处理器数量区间 `1-4`、`5-8`、`9-16`、`17+` 或 `unknown` | 观察并行处理能力分布 |
| `props.memoryGiBRange` | Windows 返回的已安装物理内存，按 GiB 分为 ≤8、>8–16、>16–32、>32–64、>64 或 `unknown` | 估计图像和解析缓存所需的内存档次 |
| `props.deviceManufacturer` | Windows 提供的设备厂商 | 比较整机厂商分布 |
| `props.deviceModel` | Windows 提供的设备型号 | 比较机型分布 |
| `props.processorName` | Windows 提供的完整处理器名称 | 比较处理器型号分布 |
| `props.machineCode` | 沿用旧版由 Windows 发布者设备标识派生的 `LUXE1-…` 机器码，无法取值时省略 | 跨日关联同一设备的启动事件 |

LUXE 仅在遥测开启时读取 Windows 发布者设备标识以派生机器码。相同的 Windows 发布者标识会生成相同的机器码，操作系统重装或硬件变更可能改变标识。事件不含原始标识、用户名、姓名、电子邮件、序列号、MAC 地址、图片、项目路径或参数文件内容。Windows 设备字段缺失时不发送。MCP 使用 `get_event_props` 查询属性分布。稳定机器码属于可跨日关联的设备标识，发布前应核对 Aptabase 对该用途的服务条款。[Aptabase 服务条款](https://aptabase.com/legal/terms)

根据 Aptabase 的隐私说明，服务端在接收请求时使用 IP 地址和 User-Agent 计算每日轮换的统计标识，原始值仅在内存中处理。内置的日用户指标仍使用该统计标识。[Aptabase 隐私说明](https://aptabase.com/legal/privacy)

开关和最近成功记录使用当前 Windows 用户的 DPAPI 文件。首次运行缺少设置文件时默认开启。已有关闭设置在升级和重启后继续生效。只有持有文件独占句柄并能读取设置的实例可发送。关闭后停止新的读取和发送，并取消仍可取消的在途请求。

旧草稿的受保护文件可继续读取总开关，其中单日记录沿用为 Debug 记录。旧用户名、档案字段和两个独立上传开关在读取时忽略，随下一次写入移除。生产构建只依赖 Aptabase App Key。

## 配置与 Debug 验收

1. 在 Aptabase 选择 Luxe 应用，从 Instructions 获取 App Key。开发机将它写入仓库根目录已忽略的 `.env.local`，格式为 `LUXE_APTABASE_APP_KEY=<Aptabase App Key>`，等号右侧填实际值，无需引号。构建环境中的同名变量优先；正式发布从 GitHub 同名 Secret 读取。
2. 首次启动新的 Debug 构建，在 **设置 → 通用**底部核对总开关默认开启，下一条符合日限额的启动事件包含可取得的设备信息和机器码。点击「刷新状态」只读取本机发送结果。关闭后表格和上报状态收起，重启后仍为关闭。
3. 点击「打开 Aptabase」，在 Luxe 中切到 **Debug Data**。用 **Select Event** 选择 `app_started`，或用 **Live View** 检查事件。顶部用户、会话和事件汇总与自定义事件图表分别显示，因此默认事件图表可能暂时为空。
4. 如网络请求失败，可在恢复网络后重启 LUXE 或重新开启遥测再试。同一天已经成功的构建仍按日限额去重。再用 Release 产物在 Aptabase 生产数据视图核对其事件。

## 接入 Aptabase MCP

Aptabase 托管的 MCP 地址是 `https://us.aptabase.com/mcp`，使用 Streamable HTTP 与浏览器 OAuth。事件写入使用构建时 App Key，MCP 查询权限由 Aptabase 账户给所选应用授权。

1. 在所用 MCP 客户端添加上述地址。Codex CLI 可以运行 `codex mcp add aptabase --url https://us.aptabase.com/mcp`。
2. 如客户端需要单独登录，在 Codex 中运行 `codex mcp login aptabase --scopes stats:read`。按浏览器提示登录 Aptabase、选择 Luxe 并授权读取汇总统计。Aptabase 的单会话读取权限可在授权界面按需另选。
3. 在新的 Codex 会话中调用 `list_apps` 获取 Luxe 的应用 ID。查询汇总使用 `get_metrics`，按事件统计使用 `get_breakdown`。传入 `buildMode: "debug"` 查询 Debug Data，查询正式版使用 `buildMode: "release"`。
4. Luxe 当前套餐单次支持最多 30 天的查询。使用 `period: "30d"` 可查询最近 30 天，使用 `period: "all"` 会收到套餐范围限制错误。

[Aptabase MCP 官方指南](https://aptabase.com/mcp) · [Aptabase 构建模式](https://aptabase.com/docs/build-modes)
