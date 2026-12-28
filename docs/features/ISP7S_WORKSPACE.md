# ISP7S 独立 AE 工作区

## 范围与初始基线

ISP7S AE 从当前 ISP6S 页面分叉为独立源码，不以包装组件或运行时分支复用 ISP6S 业务页面。顶部为 `AE / Tone / Pline`：只有 AE 接入工作区，Tone / Pline 仍是待开发标签。

AE 包含图片列表、仅有 `EXIF / bcompare` 的详情面板，以及源码/图表映射卡片。图表标签顺序为 `CAE / MainT / HS / NS / ABL / Face / Face_FLT / Touch`。CAE 目前只显示待配置说明，不执行猜测的字段查询或计算。

**重要：字段路径、EXIF 映射和数值算法是从 ISP6S 复制的初始基线，不代表真实 ISP7S 调参数据已经验证。** 后续 ISP7S 差异在下列独立模块和资源维护，不回改 ISP6S。

## 代码归属

| 内容 | ISP7S 独立入口 |
| --- | --- |
| 工作区、布局、会话及页面组件 | `src/views/mtk/isp7s/` |
| AE 模型、计算、列表达式、排序 | `src/features/mtk/isp7s/` |
| 视觉状态和默认值 | `src/stores/isp7sVisualStore.ts` |
| 视觉/schema 契约 | `src/types/isp7s.ts` |
| 页面主题样式 | `src/views/mtk/isp7s/isp7s.css` 及复制组件内样式 |
| 列设置窗口与样式 | `src/views/mtk/isp7s/TablePane/ColumnSettingsWindow.tsx`、`columnSettings.css` |
| 列设置窗口装配 | `src/isp7sColumnSettingsMain.tsx` |
| 参数字段映射 | `src-tauri/resources/Isp7s.toml` |
| Rust schema、视觉类型和列状态写入 | `src-tauri/src/config/isp7s_*.rs` |
| Rust 命令 | `src-tauri/src/commands/isp7s_cmds.rs` |

ISP7S 业务模块不应导入 `views/mtk/isp6s`、`features/mtk/isp6s` 或 `isp6sVisualStore`。业务代码是有意分叉，修复不自动同步两侧；需分别修改与测试。复制目录中保留了支持模块，详情面板不再挂载 Normal / Face / LCE 内容。

## 隔离的状态和配置

- 图片目录、选中图片、参数导入：既有 `mtkStore` 的 `ISP7S|0`，不映射到 `ISP6S|0` 或 `ISP6S|1`。
- AE / Tone 图片选择配对暂不启用，列表隐藏无可用对端的同步开关。外部图片联动仍复用公共服务的唯一匹配/歧义拒绝规则。
- 视觉配置：`state.toml` 的 `isp7s_ae_visual`；顶部分割比例也在此处的 `picker_ratios`，不写入原 `mtk.inner_splitter`。
- 图片列表列配置：`isp7s_image_table_columns.isp7s`，预留 `.tone`；原 `image_table_columns` 不被 ISP7S 保存入口修改。
- 视觉配置缺失时使用独立默认值；旧 TOML 无需迁移 ISP6S 设置到 ISP7S。
- 列设置的保存、预览、取消及 scope 事件使用 `luxe:isp7s:*`；bootstrap、历史输入和旧存储读取也有独立命名空间。
- 列设置窗口标签为 `column-settings-isp7s`（预留 `column-settings-isp7s-tone`）。复用现有 `column-settings.html` 和 Vite 入口，通过 `isp=ISP7S` 路由到独立装配，不改变原 ISP6S 分支的组件/持久化模式。
- 样式中的自定义类名和组件内注入的 CSS 均使用 ISP7S 命名，避免两个 lazy 页面加载后互相影响。Fluent、Tailwind、字体和主题变量仍是应用级基础设施。

## 允许复用的公共能力

保留现有图片扫描、缩略图、TOML/EXIF 读取、DP 解析任务、IPC 客户端、串行状态写入队列和 `StateRuntime` 的单一 writer/debouncer。ISP7S 列配置通过新增 `save_isp7s_image_table_mode` 在同一 StateStore 锁下只修改自己的字段。

源码的 canonical 路径、正文、dirty/history、patch、输入缓冲、保存/另存为、退出屏障继续由原文档基础设施管理，不复制第二个 documentStore 或文件保存系统。不同页面如果显式打开同一个实际文件，编辑的是同一文档；同一个图片目录的 EXIF 替换也会影响同一批磁盘 sidecar。页面隔离不等于复制磁盘文件。

内存与异步生命周期沿复制基线：ISP7S 会话最多 16 个，每会话最多 8 个源码滚动位置；它是独立会话缓存，不持有第二套图片目录索引。原图片/解析服务预算、文档总预算和 `trimMemory(true)` 清理入口保持共享，不因分叉绕过限制。未测量复制模块对 bundle、WebView heap、CPU 或 GPU 的实际影响。

## 验证和限制

前端回归包括独立 store、工作区 key、顶部分割比例、独立事件与旧键、schema/列设置 IPC、串行 flush、MTK 实际 JSX 路由，以及复制列配置窗口的编辑→保存→flush。复制 NS Probability 回归执行 ISP7S View/controller/input→原文档 patch/store 链；不是 DOM/WebView2 端到端测试。

Rust 测试覆盖旧 TOML 默认值、独立视觉配置 round-trip、ISP6S/ISP7S 列状态并发保存与重新加载、非法模式拒绝，以及独立 Isp7s.toml 读取。**本地不编译运行 Rust 测试，等待 GitHub Actions。**

桌面验收仍需新 Windows 产物：旧运行中的 Tauri host 没有新命令，单纯前端热更新不能验证 `get_isp7s_schema` 和 `save_isp7s_image_table_mode`。

检查清单：导入独立目录/参数，切图、搜索、排序、列配置预览/取消/保存、EXIF、bcompare、源码编辑/保存、CAE 空状态、MainT 等复制页；确认 ISP6S 设置未变，并覆盖重启恢复、深浅主题、折叠、拖拽、缩放和双页面打开同一路径的保存保护。

截至本轮，运行前已存在的两项 Node 失败未通过刷新 fixture/提高预算掩盖：ISP6S ChartMap 的历史 AST 预算及 NS Card 的历史声明指纹。已在独立 TEMP 导出基线 `9af86e100cf37def91d35e2d385d57d484c3a7ca` 复现同两项失败；ISP6S 页面、业务 feature、视觉 store 和原 schema 资源逐文件摘要保持不变。
