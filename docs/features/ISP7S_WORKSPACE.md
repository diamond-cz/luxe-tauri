# ISP7S 独立 AE 工作区

## 范围与初始基线

ISP7S AE 从当前 ISP6S 页面分叉为独立源码，不以包装组件或运行时分支复用 ISP6S 业务页面。顶部为 `AE / Tone / Pline`：只有 AE 接入工作区，Tone / Pline 仍是待开发标签。

AE 包含图片列表、仅有 `EXIF / bcompare` 的详情面板，以及源码/图表映射卡片。AE 参数通过目录选择或拖拽导入，自动扫描 `ae/cstruct/ae_group_Param` 的头文件；不再加载单个 AE.cpp，也不再显示 DP 解析工具路径。

源码卡片依次为：标题及模式操作、数值下拉框和匹配状态、`CAE / MainT / HS / NS / Face / Face_FLT / ParamID` 标签、内容。第二栏固定为 32px，与图片列表搜索栏同高，移除可见的 `ae_group_ParamID` 前缀但保留控件 aria-label；第三栏与图片表头共用 `workspaceLayout.ts` 的 36px 高度常量。下拉框采用 small 尺寸，不再撑高。顶部 ISP 选择器在 ISP7S 自己的组件中保持与 ISP6S 一致的 140×32 主题化外观，含悬浮、焦点与弹出列表，不直接复用 ISP6S 页面代码。CAE 显示 Bright Tone、Bright Tone Ctrl、Middle Tone、Dark Tone 四卡片；HS 恢复为分叉时的 HS Target/Y/Weight/Area 页面，具体字段适配仍以已明确的业务规则为准。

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

- 图片目录、选中图片：既有 `mtkStore` 的 `ISP7S|0`，不映射到 `ISP6S|0` 或 `ISP6S|1`。
- AE 参数项目根目录及选中 ID：`isp7s_ae_visual.ae_directory / ae_param_id`，扫描目录清单仅在当前页面持有。新的 scanner 同时返回真实 ae 目录和其父项目根目录，保存/显示项目根（如 GL）；旧已保存的 ae 目录仍可恢复，成功重扫后规范为项目根。旧 `mtk.cpp_paths["ISP7S|0"]` 不自动恢复；成功导入目录后清除该旧单文件绑定，不删除磁盘文件。
- AE / Tone 图片选择配对暂不启用，列表隐藏无可用对端的同步开关。外部图片联动仍复用公共服务的唯一匹配/歧义拒绝规则。
- 视觉配置：`state.toml` 的 `isp7s_ae_visual`。顶部“设置项目参数根目录(支持拖拽)”组件通过 MtkView 原分隔线回报/注册通道定位，按实际 workspace 分隔线中心加半个 12px 间距对齐源码卡片左缘，右缘同为 12px 外边距；拖动分栏、移动窗口和根栏 resize 后重算，未找到有效分割位置时用两栏回退。观察器只测量根栏、不反向 resize 工作区，变化小于 0.5px 不发布；卸载/切换占位标签解除注册和 observer。独立于 ISP6S 文件/DP 栏，不读写原 `mtk.inner_splitter`；先前预留的 `picker_ratios` 字段兼容保留。
- 图片列表列配置：`isp7s_image_table_columns.isp7s`，预留 `.tone`；原 `image_table_columns` 不被 ISP7S 保存入口修改。
- 视觉配置缺失时使用独立默认值；旧 TOML 无需迁移 ISP6S 设置到 ISP7S。
- 列设置的保存、预览、取消及 scope 事件使用 `luxe:isp7s:*`；bootstrap、历史输入和旧存储读取也有独立命名空间。
- 列设置窗口标签为 `column-settings-isp7s`（预留 `column-settings-isp7s-tone`）。复用现有 `column-settings.html` 和 Vite 入口，通过 `isp=ISP7S` 路由到独立装配，不改变原 ISP6S 分支的组件/持久化模式。
- 样式中的自定义类名和组件内注入的 CSS 均使用 ISP7S 命名，避免两个 lazy 页面加载后互相影响。Fluent、Tailwind、字体和主题变量仍是应用级基础设施。

## 允许复用的公共能力

保留现有图片扫描、缩略图、TOML/EXIF 读取、DP 解析任务、IPC 客户端、串行状态写入队列和 `StateRuntime` 的单一 writer/debouncer。ISP7S 列配置通过新增 `save_isp7s_image_table_mode` 在同一 StateStore 锁下只修改自己的字段。

源码的 canonical 路径、正文、dirty/history、patch、输入缓冲、保存/另存为、退出屏障继续由原文档基础设施管理，不复制第二个 documentStore 或文件保存系统。不同页面如果显式打开同一个实际文件，编辑的是同一文档；同一个图片目录的 EXIF 替换也会影响同一批磁盘 sidecar。页面隔离不等于复制磁盘文件。

内存与异步生命周期沿复制基线：ISP7S 会话最多 16 个，每会话最多 8 个源码滚动位置；它是独立会话缓存，不持有第二套图片目录索引。原图片/解析服务预算、文档总预算和 `trimMemory(true)` 清理入口保持共享，不因分叉绕过限制。未测量复制模块对 bundle、WebView heap、CPU 或 GPU 的实际影响。

## AE 目录与头文件适配

用户授权检查的 `D:/Tuning/Auckland/0-para/GL/ae/cstruct/ae_group_Param` 有 81 个 `.h`，其中 79 个是 `ae_group_Param_<数字>.h`，另有汇总头和 ID 清单；约 8.17 MB，数字 ID 范围为 1–800。该目录仅只读检查，没有将用户参数内容加入仓库。

- 目录入口接受 GL 根、ae、cstruct 或精确 ae_group_Param 目录，只扫描目标目录直接子文件，不递归到 groupcustom/pline，不展开任何 `#include`。
- 扫描用公共严格源码解码器逐个读取全部 `.h` 并立即释放正文，只保留文件名/路径/ID。支持头文件也会检查，但只对编号参数片段生成下拉选项，按数值排序，重复 ID 拒绝。
- 原生限制：单进程一个扫描，最多 4096 个目录条目/1024 个头文件、单头 16 MiB、总量 64 MiB；拒绝指向目录外的头文件。前端最多 active + latest 两项扫描意图，过期结果不发布。
- 导入目录时默认保留可匹配的已选 ID，否则选择最小 ID；图片 EXIF 准备完成后再按 `AE_TAG_AEDB_ID` 优先自动匹配。目录和最终 ID 经原队列保存 TOML。切换目录/ID 经过源输入屏障，取消的扫描不能覆盖新目录或卸载后的状态；支持 StrictMode effect replay 后恢复。
- 参数片段本身是带 `ae_group_Param_group+++` 标记的裸初始化列表，不是完整 C 声明。`cpp_parser/isp7s_fragment.rs` 只为匹配编号文件名且首个有效 token 是 `{` 的该类片段在内存补一行声明、用空格替换终止逗号；解析后回减行号，所有原行的 UTF-8 列保持原样。磁盘文本不变，读盘和 dirty snapshot 都进入同一适配；普通 AE.cpp 仍走原解析实现。
- 只在选中一个头文件时调用原文档加载和解析，不提前保留 79 棵树；编辑/保存仍使用原 canonical 文档身份、历史和写入保护。
- ISP7S 删除 DP 路径、DP 覆盖确认及调用；列表刷新只走原生 JPEG/sidecar 重读，保留已有的只读 TOML/EXIF 详情。ISP6S 顶部 DP 栏和解析动作不变。

编号头的语法适配不等于 MainT/HS/Face 等计算公式与字段路径已完成 ISP7S 业务适配；这些模块仍是独立副本基线，须按后续具体需求更新。

## ParamID 清单页面

原 Touch 标签更名为 ParamID，旧保存值 `Touch` 在独立 visual store 中映射到 `ParamID`。ParamID 不读取当前编号参数文件，而是读取本次目录扫描的 `ae/cstruct/ae_group_Param/ae_group_ParamID.h`。

- Rust scanner 利用已经严格解码的正文同步解析清单，不新增 IPC/全目录树缓存或第二次文件读取。目录清单一起携带可选 `param_id_table`，缺少文件时只该页显示明确空状态，不使其他编号参数不可用。
- 每个有效数据行是 `<十进制uint32>, // <名称>`，第一列展示 `//` 后完整文字，第二列显示逗号前数字，顺序和行号沿原文件；不执行宏/C表达式，不使用预置名称，不把注释头或 include 当行。块注释中的伪数据忽略；最多 4096 行、每个名称 1024 UTF-8 字节。
- 页面按每卡最多 40 行、响应式两栏/窄屏单栏展示，使用 ABL 同类主题渐变标题、分隔行与品牌色数值块。它是只读清单，不增加保存或隐式跳转动作；切换编号 ParamID 不改变清单来源，切目录/重新导入时整份替换，不保留旧目录行。
- 清单视图由 ImagePane 单独路由，即使未选编号文件或处于源码映射模式也能查看，旧 Touch 图表不再从标签入口挂载。公式/编辑仍由原编号文件的文档 owner 管理；清单不创建第二份可编辑正文。

## 图片 AEDB ID 自动匹配与 bcompare

`features/mtk/isp7s/ae/imageParamMatch.ts` 只接受当前图片精确键 `AE_TAG_AEDB_ID` 的十进制 uint32 文本值。`useImageAeParamMatch.ts` 复用 `useSelectedImageToml` 的已提交数据，不启动第二个 EXIF 请求；该 hook 会暂存上一张图片的数据，只有 `pending=false` 时才允许自动匹配。

- ID 成功命中导入的编号头文件后，切换当前文件，并在源码第二栏显示 `已匹配：AE_TAG_AEDB_ID = …`。只有实际选中 ID 一致才显示成功。
- 新图片、元数据 revision 或目录变化会重新匹配；同一已挂载图片上下文中手动改选后保留手动选择，不因普通 render/源码编辑反复切回。离开并重新进入工作区时重新按图片 EXIF 优先匹配，不持久化一个额外的“禁止自动匹配”开关。
- 图片缺失标签、值非法或没有对应头文件时，明确显示状态，不猜测相邻 ID、不清除当前手动文件。
- 输入屏障拒绝切换时保留原文件，提示结束编辑后重试；新图片/目录/元数据、手动操作和卸载都会撤销旧异步动作资格。还会同步复查 mtkStore 当前选择，覆盖 store 已切图但 React 尚未提交新 render 的窗口。

bcompare 标题和跳转名称使用当前真实文件名（例如 `ae_group_Param_401.h`），不再固定为 AE.CPP。文件名及参数数值列不设置 `title` 悬浮提示，保存按钮的动作提示保留。标题栏与源码第三栏复用 `chartSurfaceStyles.ts` 中 Normal Target 同款语义背景：品牌浅背景 18% 与主背景混合，当前浅色主题结果为 `#FCF4FB`，深色主题自动使用暗色混合结果，不硬编码白底。源码第三栏取消 ABL 入口，旧保存的 `ABL` 回退为 CAE，不恢复隐藏 ABL 页面；已选中标签继续用品牌色。字段只按以下精确路径读取，不使用子路径前缀回退；编辑/保存继续遵守原文档来源版本和字节范围保护。

| 行 | 当前编号 `.h` 的路径 |
| --- | --- |
| HW | `[0][0].0` |
| STAT | `[1][0].0` |
| FLOW | `[2][0].0` |
| METER | `[4][0].0` |
| FACE | `[5][0].0` |
| SMOOTH | `[6][0].0` |
| SYNC | `[7][0].0` |
| HDR | `[8][0].0` |
| BV_OFFSET | `[2][15].0` |

字段存在不代表与图片版本相同；真实数值不一致仍按既有规则标红，不为了消除红字替换数值。

## CAE：四张 Tone 数据卡片

ISP7S 的 CAE 标签由独立 `ImagePane/CaeToneThdPage.tsx` 呈现四卡片，顺序为上排 `Bright Tone / Bright Tone Ctrl`、下排 `Middle Tone / Dark Tone`，均读取当前编号参数文件的各自路径。默认最多两列，不因宽屏变成三列或四列；窄容器（小于892px）自动单列，布局按钮也可切换全单列，DOM顺序始终不变。HS 标签仍由既有 `ChartMapMode.tsx` 中的 HS Target/Y/Weight/Area 渲染与逻辑负责；本轮不更新其字段路径或公式，也不改变 ISP6S 本身。

四张卡片的字段和坐标明确区分：

| 内容 | Bright Tone | Bright Tone Ctrl | Middle Tone | Dark Tone |
| --- | --- | --- | --- | --- |
| 纵向行标题 BV | `[4][287]` | `[4][318]` | `[4][292]` | `[4][297]` |
| 横向列标题 | B2D | B2D | B2M | B2D |
| 列轴数据 | `[4][288]` | `[4][319]` | `[4][293]` | `[4][298]` |
| 表格数据 | `[4][289]` | `[4][320]` | `[4][294]` | `[4][299]` |
| BV 实时值（共用） | 当前图片 `AE_TAG_FACE_20_REAL_BV_X1000` | 同左卡 | 同左卡 | 同左卡 |
| 列轴实时值 | `AE_TAG_DRV6_B2D` | 同左卡 | `AE_TAG_DRV6_B2M` | `AE_TAG_DRV6_B2D` |
| 阈值显示标签 | BT_THD | BTC_THD | MT_THD | DT_THD |
| 阈值左值（EXIF） | `AE_TAG_HSV6_BT_THD` | `AE_TAG_MTV6_MAINT_THD` | `AE_TAG_HSV6_MT_THD` | `AE_TAG_HSV6_DT_THD` |
| 阈值右值 | 各自表格双线性插值 | 各自表格双线性插值 | 各自表格双线性插值 | 各自表格双线性插值 |

四张表都按原数组顺序逐行排列，每个BV行连续读取其自身列数个值，不转置。Middle Tone 只使用自己的 B2M，不能借用 B2D 或 Corr_B2M；其他三卡共用 B2D 坐标。轴节点、矩阵、参与高亮范围和插值结果各自独立；结果显示一位小数。任何精确EXIF关键字缺失/非法时相应位置显示 `—`，不借用其他卡片的阈值或列坐标。

`features/mtk/isp7s/ae/brightToneThd.ts` 负责纯校验、矩阵组装与插值。轴字段通过数组下标定位，不靠IPC返回顺序、不过滤掉无效数值后挪位；要求非空有限值、轴无重复、矩阵数量恰好等于两轴乘积，最大单轴64项/矩阵4096项。支持端点夹取和降序轴的原索引映射，缺失EXIF或参与角点时显示 `—`，不补0、不重新归一化不完整角点。用非方阵及64项非对称方阵测试明确源下标到单元格的映射：`values[bvIndex][columnIndex] = flat[bvIndex * columnCount + columnIndex]`；历史表模型和路径的 `b2d` 属性为兼容原 API 保留，Middle Tone 在该属性下传入的是 B2M 列轴，实际显示和插值均由该卡自身列坐标决定。完整8×8只是实际参数形状，不是硬编码。此前将一维表当成需要转置的数据不符合用户提供的排列参考，现已移除。插值和高亮使用同一修正矩阵：行按BV定位、列按该卡B2D/B2M定位，因此插值结果可能与错误转置版不同，显示仍保留一位小数。

表格自身使用与上边框相同的 `var(--normal-sheet-line)` 绘制底部边框，浅深主题随变量变化；末行单元格仍不重复绘制底线，避免双线。卡片底部说明与表格之间由这条完整边线分隔，不依靠更下方的圆角外壳边框代替。

`useBrightToneThdTable.ts` 每个实例只查询当前 parser capability 对应路径计划的三个数组，默认计划保持Bright Tone，另外三表显式指定各自路径。四实例独立持有当前表格、loading和error，每份合法能力最多发起12项当前字段查询；同一源路径/revision改变查询计划也立即隔离旧结果，计划通过路径字符串标识，不因新建等值配置对象反复读取。选择文件、capability 或 revision 变化时立即隔离旧结果，dirty解析pending时不读旧盘/旧handle，卸载拒绝迟到结果；没有完成结果全局缓存，单卡保留预算仍为最多4096数值。当前图片EXIF pending时四卡同时遮蔽上一张图片暂存值，表格保留但坐标与计算结果不冒充当前值。错误提示显示各自实际三条路径，源码按钮跳转各自表格；一张表缺失或失败不清除其余卡片，不能从成功表回退借值。

本轮仅提供只读显示、插值、参与行列高亮、源码定位和横/纵布局切换；保存/热力图按钮保留截图风格但禁用，并明确提示尚未接入。后续如增加编辑必须仍走原 `onPatch` / canonical documentStore / 输入和保存屏障，不能直接保存表格局部状态或重建另一份草稿。

## 验证和限制

前端回归包括独立 store、工作区 key、顶部分割比例、独立事件与旧键、schema/列设置 IPC、串行 flush、MTK 实际 JSX 路由，以及复制列配置窗口的编辑→保存→flush。复制 NS Probability 回归执行 ISP7S View/controller/input→原文档 patch/store 链；不是 DOM/WebView2 端到端测试。

Rust 测试覆盖旧 TOML 默认值、独立视觉配置 round-trip、ISP6S/ISP7S 列状态并发保存与重新加载、非法模式拒绝，以及独立 Isp7s.toml 读取。**本地不编译运行 Rust 测试，等待 GitHub Actions。**

桌面验收仍需新 Windows 产物：旧运行中的 Tauri host 没有新命令，单纯前端热更新不能验证 `get_isp7s_schema` 和 `save_isp7s_image_table_mode`。

检查清单：导入独立目录/参数，切图、搜索、排序、列配置预览/取消/保存、EXIF、bcompare、源码编辑/保存、CAE四卡片/逐行数据排列、HS原有页面和MainT等复制页；确认 ISP6S 设置未变，并覆盖重启恢复、深浅主题、折叠、拖拽、缩放和双页面打开同一路径的保存保护。

截至本轮，运行前已存在的两项 Node 失败未通过刷新 fixture/提高预算掩盖：ISP6S ChartMap 的历史 AST 预算及 NS Card 的历史声明指纹。已在独立 TEMP 导出基线 `9af86e100cf37def91d35e2d385d57d484c3a7ca` 复现同两项失败；ISP6S 页面、业务 feature、视觉 store 和原 schema 资源逐文件摘要保持不变。
