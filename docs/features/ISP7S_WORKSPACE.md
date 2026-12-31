# ISP7S 独立 AE / Tone 工作区

## 范围与初始基线

ISP7S AE 从当前 ISP6S 页面分叉为独立源码，不以包装组件或运行时分支复用 ISP6S 业务页面。顶部为 `AE / Tone / Pline`：AE 与 Tone 共用左侧图片及详情工作区，Pline 仍是待开发标签。

AE 包含图片列表、仅有 `EXIF / bcompare` 的详情面板，以及源码/图表映射卡片。AE 参数通过目录选择或拖拽导入，自动扫描 `ae/cstruct/ae_group_Param` 的头文件；不再加载单个 AE.cpp，也不再显示 DP 解析工具路径。

源码卡片依次为：标题及模式操作、数值下拉框和匹配状态、`CAE / MainT / HS / NS / Face / Face_FLT / ParamID` 标签、内容。第二栏固定为 32px，与图片列表搜索栏同高，移除可见的 `ae_group_ParamID` 前缀但保留控件 aria-label；第三栏与图片表头共用 `workspaceLayout.ts` 的 36px 高度常量。参数编号沿用Fluent small Select，宽88px、高24px，不再撑高；以当前品牌实色底、on-brand文字、加粗等宽数字和同色下拉箭头凸显编号。顶部 ISP 选择器在 ISP7S 自己的组件中保持与 ISP6S 一致的 140×32 主题化外观，含悬浮、焦点与弹出列表，不直接复用 ISP6S 页面代码。CAE 显示 Bright Tone、Bright Tone Ctrl、Middle Tone、Dark Tone 四卡片，并在下方增加 Face Tuning 嵌套预览卡片；HS 恢复为分叉时的 HS Target/Y/Weight/Area 页面，具体字段适配仍以已明确的业务规则为准。

源码第二栏中的选中文件名使用浅品牌色标签，包含装饰性文档图标、品牌描边与加粗等宽文件名，悬浮仍查看完整路径。`ImagePane.tsx` 从当前parameterHeaders/selectedParamId派生名称，不新增选择state；未选头文件时不画空文件标签，合法编号0照常显示。`isp7s.css` 的局部class分别绑定Fluent Select的root、select和icon槽位，实色/hover/pressed/focus-visible/disabled与option前景背景均取语义主题令牌；不能只给root染色而让原生select仍覆盖为灰白。控件保留原生select的键盘/读屏/禁用语义和原onParamIdChange，不改自动AEDB匹配、输入屏障或重试。文件标签可收缩并对长名称省略，匹配状态仍在右侧，不改32px栏高或下方AE标签位置。Node回归覆盖锁定Fluent的实际SSR槽位和LUXE两套主题的主要文字对比度；原生菜单/焦点/缩放的Windows实际外观仍需桌面验收。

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
- 路径展示通过 `features/mtk/isp7s/ae/parameterPath.ts` 的 `formatParameterPath` 隐藏 Windows canonical 路径的系统前缀：盘符形式显示为 `D:\...`，UNC 显示为 `\\server\share\...`。顶部目录文字/title、头文件及DB悬浮提示/复制反馈使用可读值；扫描、持久化、文档身份、保存和剪贴板仍用原始canonical值，保留长路径语义，未知设备命名空间原样显示。
- AE / Tone 共用 `ISP7S|0` 的图片目录、选择和左侧组件实例，不建立第二份 Tone 图片索引或触发重复导入；列表无需两个工作区之间的选择配对，同步开关继续隐藏。外部图片联动仍进入原 `ISP7S|0` 索引，保留公共服务的唯一匹配/歧义拒绝规则。
- 视觉配置：`state.toml` 的 `isp7s_ae_visual`。顶部“设置项目参数根目录(支持拖拽)”组件通过 MtkView 原分隔线回报/注册通道定位，按实际 workspace 分隔线中心加半个 12px 间距对齐源码卡片左缘，右缘同为 12px 外边距；拖动分栏、移动窗口和根栏 resize 后重算，未找到有效分割位置时用两栏回退。观察器只测量根栏、不反向 resize 工作区，变化小于 0.5px 不发布；卸载/切换占位标签解除注册和 observer。独立于 ISP6S 文件/DP 栏，不读写原 `mtk.inner_splitter`；先前预留的 `picker_ratios` 字段兼容保留。
- 图片列表列配置：`isp7s_image_table_columns.isp7s`，预留 `.tone`；原 `image_table_columns` 不被 ISP7S 保存入口修改。
- 图片列表按图片条目复用缩略图地址。切换到另一个图片目录时临时缩略图可能已回收，因此坏链会被淘汰并重新生成一次。仍无法读取时显示占位图。
- 视觉配置缺失时使用独立默认值；旧 TOML 无需迁移 ISP6S 设置到 ISP7S。
- 列设置的保存、预览、取消及 scope 事件使用 `luxe:isp7s:*`；bootstrap、历史输入和旧存储读取也有独立命名空间。
- 列设置窗口标签为 `column-settings-isp7s`（预留 `column-settings-isp7s-tone`）。复用现有 `column-settings.html` 和 Vite 入口，通过 `isp=ISP7S` 路由到独立装配，不改变原 ISP6S 分支的组件/持久化模式。
- 样式中的自定义类名和组件内注入的 CSS 均使用 ISP7S 命名，避免两个 lazy 页面加载后互相影响。Fluent、Tailwind、字体和主题变量仍是应用级基础设施。

## 允许复用的公共能力

保留现有图片扫描、缩略图、TOML/EXIF 读取、DP 解析任务、IPC 客户端、串行状态写入队列和 `StateRuntime` 的单一 writer/debouncer。ISP7S 列配置通过新增 `save_isp7s_image_table_mode` 在同一 StateStore 锁下只修改自己的字段。

源码的 canonical 路径、正文、dirty/history、patch、输入缓冲、保存/另存为、退出屏障继续由原文档基础设施管理，不复制第二个 documentStore 或文件保存系统。不同页面如果显式打开同一个实际文件，编辑的是同一文档；同一个图片目录的 EXIF 替换也会影响同一批磁盘 sidecar。页面隔离不等于复制磁盘文件。

内存与异步生命周期沿复制基线：ISP7S 会话最多 16 个，每会话最多 8 个源码滚动位置；它是独立会话缓存，不持有第二套图片目录索引。原图片/解析服务预算、文档总预算和 `trimMemory(true)` 清理入口保持共享，不因分叉绕过限制。未测量复制模块对 bundle、WebView heap、CPU 或 GPU 的实际影响。

## Tone LTM / TNC 参数入口

- 顶部切换 AE / Tone 保留同一个 `Isp7sAeVisual key="ISP7S|0"`、同一左右/详情分栏、图片列表组件及 EXIF/bcompare 详情组件。图片目录、选中行、搜索/详情标签和已读 EXIF 作用域不随源模式重建；不启用历史复制代码中的 `toneMode` 布局/列配置。bcompare 始终读取当前图片对应的 AE 编号头，不借用右侧 LTM/TNC 源码或其编辑绑定；通过独立 AE 文档 reader 共享原 canonical store，保持输入/保存与精确来源校验。Tone 中按图片 AEDB 精确选 AE 头（含0），缺失/无匹配不以 Tone 文件替代；右键源码跳转显式回 AE 并携带原字段位置，旧图片/旧文件回调拒绝。
- Tone 源码卡片第三栏只显示 `LTM / TNC`，不显示 AE 的 CAE/MainT/HS/NS/Face/Face_FLT/ParamID；首次进入默认 LTM 和图表映射，此后恢复上次的组、视图及 TNC 子标签。LTM 展示当前编号头的参数；TNC 图表映射在 `TNC` 的同一行右侧显示 `GTM / BCE` 子标签，默认 GTM，说明 TNC 组成、ISP6S/ISP7S 版本差异、GTM 用途与 CAE 统计来源。BCE 保留独立图表占位。子标签只切换当前视图，不改变 TNC 参数编号或源码映射；两组都不挂载旧 Tone.cpp/CA-LTM 图表。
- LTM 扫描项目根下 `tone/cstruct/tone_groupltm_Param`，按 `tone_groupltm_Param_<数字>.h` 枚举；TNC 使用 `tone/cstruct/tone_grouptnc_Param` 和 `tone_grouptnc_Param_<数字>.h`。只从当前组编号头建立目录，不展开 include；支持头仅检查、不参与编号匹配。仍支持从 tone/cstruct/精确组目录导入并规范到项目根。
- 两组均复用 `useSelectedImageParamId → useImageAeParamMatch` 按当前图精确 `AE_TAG_AEDB_ID` 匹配，包括编号 0；目录完成后不猜测最小编号，等待匹配或用户手选，缺失/非法/无匹配显示原状态。两组 DB 身份均为 `tone/ParameterDB_tone.db`，缺少时允许项目根同名文件回退；只检查路径/metadata，不读取或解析 DB，缺失时不伪造徽标。
- `scan_isp7s_ae_directory` 保持原注册与响应形状，新增可选 `group: "ltm" | "tnc"`；省略仍扫描 AE，其他字符串拒绝。所有组复用同一个原生 semaphore 串行扫描，AE/Tone 各自前端 loader 仍最多 active+latest，无完成结果缓存；快速切组/换根/退出/StrictMode replay 拒绝迟到结果。原生已开始 IO 不能被物理取消。
- `useToneParameterDirectory.ts` 只在内存保存当前组目录、编号选择和加载/错误状态；LTM/TNC 标签保存为 `tone_group_tab`，Tone 参数编号不持久化且不覆盖 AE 的 `ae_param_id`。项目根仍复用历史字段 `isp7s_ae_visual.ae_directory` 及原状态写入队列。Tone 中换根后旧 AE 清单立即隐藏，切回 AE 扫描新根，不再短暂显示旧项目 .h。
- 源码模式仍走原 `useSourceDraft/ParamMapMode` 与 canonical 文档、输入屏障、编码/undo/保存保护。片段解析只扩展已知 LTM/TNC 文件名及各自 `tone_groupltm_Param_groupltm+++` / `tone_grouptnc_Param_grouptnc+++` 标记；内存补声明后恢复原行号和 UTF-8 列，变量名保留所属组。普通 C 声明和其他头文件不走片段适配。
- `ToneLtmChartMap.tsx` 经 `useToneLtmSource.ts` 使用当前 canonical 路径或脏稿句柄，一次读取 LTM20 的 `[3]` 字段。`ltmParameters.ts` 将 `[3][2].0` 映射到 `param_version`、`[3][3–5]` 映射到 `lct_multiplier` / `contrast_strength_lct` / `contrast_strength_y`、`[3][6].0` / `[3][7].0` 映射到 `use_predicted_ct` / `predicted_wb_gain`，`[3][8]` 映射到 `predicted_wb_gain_lv`。数组按点号后的下标填入，不压缩缺位；LV 表显示 LV0–LV13，缺值为 `—`，真实 `0` 保留。LTM 使用源码卡片的局部容器宽度：宽栏行名与数值并排，变窄先将行名放到上方，再将 14 格改为两排 7 格，最窄时按可用宽度继续换行。每个 LV 标签和数值为同一个格，布局变化不重挂载输入，也不新增横向滚动容器。
- LTM 图表中的十进制整数字段左键可编辑，Enter/失焦提交草稿，Esc 取消；版本行右侧保存图标保存当前 `.h` 的全部草稿改动。右键先经过共享输入屏障，再按当前文本的 UTF-8 列范围定位并选中该数值。接受的纯数值变更保持输入及表格挂载，结构变更重新读取字段；旧文件/会话和过期结果不会复用。
- LTM 版本行左侧用当前所选图片的 `SW_LTM_block_ct_result_0_4` 显示 `EXIF.param_version`；两个有效版本不一致时标色并提示。两张 LV 表的标题在左，后接 `SW_LTM_lv`、换算和插值结果。两表共用 `SW_LTM_lv / 10` 作为轴，但分别用各自数组线性插值并高亮命中列。整数 LV 只取一列，越界取 LV0/LV13，缺值不跳过缺口计算；图片 EXIF 等待期间不显示上一张图的比较和插值。仅复用现有 EXIF 数据，不为这两个字段发起额外读取。`Raw_Clip_Protection` 的白平衡提示放在标题栏右侧，窄栏可在标题栏内换行。
- Node 回归覆盖真实 hook/IPC/JSX 及左侧 identity/同 dataset/同 selection/详情标签保留，平台响应和 React 调度为窄适配，不能代表 Windows WebView 像素或原生落盘已验。新增 Rust TEMP 扫描及片段坐标测试需由 CI 编译执行，本地只做 rustfmt 静态检查。

## 编号头文件的外部修改自动刷新

- `useSourceDraft` 为已加载的 `.h` canonical 文档注册共享 `headerFileRefresh` 读取器。当前打开的 AE、LTM、TNC 等源码及独立 AE bcompare 复用同一条刷新链；同路径多个 reader 只探测一次，不因右侧切标签重建左侧对比来源。未打开的目录头文件不预读正文，进入其页面后再加载/检查。
- WebView 可见时每轮结束后间隔 1500ms 串行检查当前 reader；focus/visibility 恢复额外触发检查。隐藏时不做磁盘探测，最后 reader 离开释放 timer/DOM 事件，已开始 invoke 只拒绝发布、不能物理取消。无全目录 watcher、全文完成cache或新依赖。
- `refresh_document_file(diskToken)` 根据原有 baseline 精确比较受16MiB上限的磁盘字节，不单靠mtime/长度；未变返回null且不生成新lease，变化才沿原严格解码和baseline预算产生快照。前端清理磁盘parser缓存后，在同一个store内核对旧session引用、reader代次、输入epoch、保存fence并接纳新干净文档，推进version/loadVersion、保留importRevision；旧/未采纳token按原lease入口释放。
- 有未保存草稿、IME/待提交输入或保存任务时不自动覆盖；读取期间发生编辑/undo/save或页面切换也拒绝迟到快照。磁盘临时删除、读锁或解码失败保留旧文档并显示已有错误提示，后续检查可恢复；保留原保存时的磁盘冲突保护，不自动合并外部修改与本地草稿。
- Node测试覆盖真实hook/typed IPC/store/独立bcompare联动、共享去重、相同大小修改、dirty/输入/保存/卸载/恢复与lease释放；Rust字节/错误/lease测试仍需CI，不把这些适配测试当作真实WebView或外部编辑器验收。

## bcompare 保存确认与共享脏稿解析

- `ParaCheckMode.tsx` 在同一文件/import/session的解析等待期可用既有 `locateParaCheckField` 将旧字段定位到当前数字投影，仅作为只读显示；编辑/patch仍必须使用完全一致的parser revision。换文件、import或session不能借旧投影授权。结构变化不能定位时不以旧字段数值冒充新值。
- `ParameterCell` 不将临时 `—`/不可编辑投影同步进输入buffer；已提交的数字保持到ACK完成，只有有效新投影才更新上一权威值。非法数字、IME或真正过期的输入继续阻止保存，不因readOnly暂变而静默ACK。保存按钮dirty同时考虑整个共享文档草稿，避免解析等待期间错误禁用。
- 多个 `useSourceDraft` reader（例如右侧CAE与左侧独立AE bcompare）共享同一 `(canonical path, sessionId, version)` 的解析句柄。`features/source/sharedSourceParser.ts` 只管理至多32个leased/in-flight条目、一个全局解析worker及有界等待意图，不保存第二份正文/历史，也没有无reader的完成缓存；新版本/不同文档仍隔离，队列正文引用仍由原hook reservation预算约束。
- 最后reader释放才退休native handle；未开始的过期任务直接丢弃，已开始的invoke必须真实settle后释放，取消后的同key remount不得认领旧结果。沿用 `latestSourceParser` 的有界busy retry；不扩大Rust admission，不以并发重试冲撞原生单worker。普通Save/SaveAs、磁盘token、输入epoch和退出fence核心保持原样。
- 回归先在旧实现复现“同版本两个native parse”和“保存ACK前输入被替成破折号”两项失败，再验证完整hook/store/bcompare/CAE八表链：两字段连续Enter/保存、输入后直接点击保存、每版本仅一次native调用、保存后八表仍可读及句柄精确释放。React调度及native端口是适配，不代表真实WebView或文件落盘验收。

## 参数数值同步与界面连续性

同文件内的本地修改、保存ACK、外部工具改值不再等同于重新打开界面：

- `ImagePane.tsx` 的图表key只绑定文件/session身份，不含loadVersion。外部刷新仍推进文档version/loadVersion以拒旧，但不因此丢失图表组件、布局或滚动子树；不同文件/真正新session仍隔离。CAE的表头、行、单元格继续使用稳定索引/业务key，而不是参数数值或revision作key。
- `paraCheckSource.ts::sameNumericSourceStructure` 用原三文本行索引检查整个源的行/token结构，只有独立初始化/赋值数字字面量可以变化；注释、字符串、宏/预处理及续行、数组维度/designator、表达式或其他结构变化不进入快路径。`projectParaCheckFields` 同时核对原字段value与UTF-8位置，再把字段精确投影到当前文本，不能以旧revision授权新输入。
- CAE八表、306/305两增益列在该证明和原尺寸/字段校验都成立时直接派生当前值、dirty和插值，不重新发42项字段查询，不在dirty→snapshot→保存后的canonical切换中清表或闪loading。bcompare同样重算当前9项的精确位置/值，纯数字更新不再拉取一次完整parse_cpp_file；新回调仍带当前session/revision，旧回调拒绝。
- 结构/尺寸/宏等变化仍正常走解析器并校验新结果，不用“只更新数字”掩盖表格形状、字段路径或来源变化。没有关闭错误/输入/外改/保存保护，也没有用忽略回调的memo比较器来隐藏过期版本。
- `ParamMapMode.tsx` 更新能力时只刷新高亮范围；逻辑导航未变化不重复增加jumpKey，待解析时不查询旧磁盘能力。`SourceCodeView.tsx` 的聚焦、选择和滚动只响应明确跳转或文件/session变化，不因loadVersion重放；行路径元数据仍跟随version更新。必要React协调和局部浏览器绘制仍存在，不能宣称零render/零paint。
- 完整hook/store/native-probe适配回归证明本地改格、保存、外部改格和bcompare值替换保持单元格type/key与焦点state，CAE只一格value变化、42项字段查询和完整比较解析次数均不增加；独立测试覆盖图表key、源码textarea身份/滚动/聚焦调用及显式新跳转。它们不是实际DOM/WebView2绘制trace，真实焦点/选区、滚动与截图仍待原生验收。

## 输入保护的非模态反馈

- `sourceTransitions.ts` 不再用原生message警告框处理输入拒绝；composition、待提交失败、ACK进行中和flush代次变化使用不同五语言提示。退出时真正放弃未保存草稿的confirm仍保留；所有输入/文档/写队列/退出fence原样校验，关闭提示不等于放行、提交或丢弃输入。
- `SourceInputNotice` 是App中的独立订阅叶子，复用原Toast，duration=0且可关闭，不抢焦点、不阻塞窗口、不启动自动消失timer。`sourceFeedbackStore` 只保留一条瞬态消息，不存输入/文档/历史、不写TOML。提交ACK、no-op确认、Esc或控件释放完成后，只有全部输入都settled才清输入类消息；旧关闭回执不能清新消息。文件I/O/恢复信息不被输入类提示覆盖，成功重试仅可关闭该次保存自己发布的通知，或由用户明确关闭。
- bcompare将loadError与actionError/fieldErrors分开，参数解析成功只清读取错误。字段非法数字有持续红色边框、aria-invalid和完整title，并在详情面板显示字段名；pending和fieldErrors按字段登记，一格修正不能隐藏另一格的问题。格式修正并成功提交、恢复到已接受值后确认、或Esc取消才解除输入错误；读取结果到达不能再让保存错误闪一下就消失。
- bcompare保存有request/文件/import/session隔离和重复点击保护；旧保存的catch/finally不能覆盖新文件状态或结束其正在进行的保存。CAE/源码保存也使用相同通知入口，保留原严格ACK、期望文本及磁盘token保护。右键只在flush成功且action receipt仍有效时跳转；失败提供非模态反馈，不用原生对话框打断。
- 只有已经自行经过runSourceNavigation的侧边导航、ISP7S顶部/AE/Tone/详情标签、编号/源码模式与返回图表入口标记data-source-input-barrier，让它们等待合法输入ACK而不是在全局click capture抢先拒绝；普通折叠等入口仍受保护。只读复制/源码区域滚动和提示关闭标记passive，不得把该标记用于未经保护的文件切换或整页卸载。点击已经选中的普通标签不重复发起导航。
- 外部图片联动遇到本地待提交输入仍返回local-selection并拒绝状态变更，但不主动覆盖本地提示或弹窗。输入完成订阅随notice/详情组件卸载解绑；Toast的默认临时模式也会清理自动消失和fade-out两个timer。
- 回归覆盖非法Save后异步parse完成仍保留错误、右键非模态且无跳转/写入、修正/返回原值/Esc、多个非法格、旧Save结果、新旧通知回执、合法ACK等待、IME、真实退出确认和恢复诊断优先级。真实WebView焦点、读屏及截图仍需构建产物验收。

## AE 目录与头文件适配

用户授权检查的 `D:/Tuning/Auckland/0-para/GL/ae/cstruct/ae_group_Param` 有 81 个 `.h`，其中 79 个是 `ae_group_Param_<数字>.h`，另有汇总头和 ID 清单；约 8.17 MB，数字 ID 范围为 1–800。该目录仅只读检查，没有将用户参数内容加入仓库。

- 目录入口接受 GL 根、ae、cstruct 或精确 ae_group_Param 目录，只扫描目标目录直接子文件，不递归到 groupcustom/pline，不展开任何 `#include`。
- 扫描用公共严格源码解码器逐个读取全部 `.h` 并立即释放正文，只保留文件名/路径/ID。支持头文件也会检查，但只对编号参数片段生成下拉选项，按数值排序，重复 ID 拒绝。
- 原生限制：单进程一个扫描，最多 4096 个目录条目/1024 个头文件、单头 16 MiB、总量 64 MiB；拒绝指向目录外的头文件。前端最多 active + latest 两项扫描意图，过期结果不发布。
- 导入目录时默认保留可匹配的已选 ID，否则选择最小 ID；当前图片的 `AE_TAG_AEDB_ID` 窄投影可用后即可优先自动匹配，无需等待完整EXIF详情。目录和最终 ID 经原队列保存 TOML。切换目录/ID 经过源输入屏障，取消的扫描不能覆盖新目录或卸载后的状态；支持 StrictMode effect replay 后恢复。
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

`features/mtk/isp7s/ae/imageParamMatch.ts` 的共享 `imageAeParamId` 只接受当前图片精确键 `AE_TAG_AEDB_ID` 的十进制uint32文本值（包含合法0）。图片名称列由独立 `TablePane/ImageParamName.tsx` 在单元格右上角显示Fluent Badge；没有标签/非法值不显示猜测ID，未知但合法的ID仍显示原数值。Badge不读取文件、不抢占行选择，使用主题/等宽字体及五语言辅助名称。

列表可视字段请求统一附带AEDB键，原来定义在TablePane内的同一弱dataset键/4096项LRU移到 `features/mtk/isp7s/imageTable/fieldCache.ts`。完整行和AEDB窄投影共用总预算，不建立第二份全量EXIF缓存；缺键缓存为{}、未缓存为undefined，标量原文限32字符，revision变化与entries数组身份变化使旧数据不可用，LRU淘汰和dataset释放维持原生命周期。角标从当前entries/revision的窄投影读取，避免刷新瞬间沿用上一代tomls状态。

`useSelectedImageParamId.ts` 优先同步读取该LRU；缓存未命中时使用 `imageParamIdLoader.ts` 和既有typed IPC，仅请求当前一个sidecar的一个AEDB键，与完整EXIF加载并行。每工作区最多一项active和一项latest pending，快速切图取消旧发布资格，不声称物理abort已开始的IO。完整EXIF若已就绪可复用其精确键；其失败的{}不能擦除同一entries/revision窄读取已确认的ID。`useSelectedImageToml` 暂存前图数据时仍必须看pending，不能当当前图ID。

`useImageAeParamMatch` 的上下文只依赖当前精确ID、图片、目录、revision和实时资格，不依赖整份EXIF对象身份。窄读取完成即可匹配；后续完整EXIF同ID到达不会重启自动选择，更不会覆盖已经确认的手动参数。测试证明热缓存零新增查询、冷读在完整详情仍未完成时已匹配，不将这项调用链缩短描述为实测桌面毫秒或内存降幅。

- ID 成功命中导入的编号头文件后，切换当前文件，并在源码第二栏显示 `已匹配：AE_TAG_AEDB_ID = …`。只有实际选中 ID 一致才显示成功。
- 新图片、元数据 revision 或目录变化会重新匹配；同一已挂载图片上下文中手动改选后保留手动选择，不因普通 render/源码编辑反复切回。离开并重新进入工作区时重新按图片 EXIF 优先匹配，不持久化一个额外的“禁止自动匹配”开关。
- 图片缺失标签、值非法或没有对应头文件时，明确显示状态，不猜测相邻 ID、不清除当前手动文件。
- 输入屏障拒绝切换时保留原文件，提示结束编辑后重试；新图片/目录/元数据、手动操作和卸载都会撤销旧异步动作资格。还会同步复查 mtkStore 当前选择，覆盖 store 已切图但 React 尚未提交新 render 的窗口。

### 切图时保持详情结构，只更新当前数值

不同AEDB图片会同时改变图片sidecar和匹配的参数头文件，但不应把整个详情表重建。`TablePane/ExifTable.tsx` 现在以 `DetailsPanel` 传入的entries数组身份+metadataRevision作为显示作用域：同一作用域换图时保留唯一的已完成只读文档，模块标签、当前模块、正则搜索和行表保持挂载；根容器aria-busy、data-exif-stale及可见“读取中”标记配合内容淡显，明确这些仍是上一张图的临时展示，不将其发布给AEDB匹配或计算。新图就绪时一次替换数据。换目录/entries身份、刷新revision、无图片会立即停止展示旧作用域；当前请求失败清空旧文档并提示不可用，迟到结果和卸载仍由原effect取消资格保护，没有新增完成缓存或额外读取。

普通ExifRows的key只保留模块名/搜索条件，不再包含图片路径或revision；AE_Table也使用稳定类型key，保留所选统计块及横纵滚动，不为一次数值更新重挂wheel监听。ExifRows复用原ResizeObserver；字段列表缩短或容器高度变化时钳制虚拟窗口和scrollTop，避免移除路径key后因旧滚动偏移显示空表。选中格按字段key而不是行号跟踪，排序变化不会高亮/复制错误字段。表格字段key确实变化时仍由React按实际结构增删行，不承诺不同元数据布局完全不发生DOM更新。

ExifTable增加memo边界，只有参数文件ID/源码编辑绑定变化而图片sidecar、entries和revision不变时，不重新计算或读取EXIF。保留Source ImagePane和参数数值输入原有文件级key/会话隔离，不能为了避免视觉重绘复用旧编辑权限。bcompare移除随currentSnapshot加载状态临时插入的表格行，行数/字号网格仅由schema固定项目决定；加载提示放在固定标题栏状态位，参数字段尚未绑定当前文件时仍为不可编辑的“—”，而不是借用旧文件的参数。右键源码跳转补同一file/import/session检查，旧回调不能因两文件行结构相同而跳到新文件；保存/patch原有版本及输入屏障不变。

该优化保留了详情页主动切换EXIF/bcompare、模块/搜索及折叠卸载的既有语义；它避免不必要的清空/重新挂载，不声称数值变化完全没有React render或浏览器绘制。实际WebView视觉、焦点和耗时仍需桌面验收。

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

## CAE：四张 Tone 数据卡片与 Face Tuning 预览

### CAE 图表统计与工作区恢复

- ISP7S 的 AE 图表标签和既有卡片开关继续走 `isp7s_ae_visual`；Tone 组/TNC 子标签、Tone 视图模式、工作区隐藏侧、详情标签及 EXIF 模块、CAE 排列和 Face 单表编号也通过同一 TOML 写入队列恢复。CAE 按卡片分别保存热力图/散点图开关（`chart_face_heatmap_modes` 的 `CAE.*` 键）。不保存加载态、样本和临时输入。
- Bright Tone、Bright Tone Ctrl、Middle Tone、Dark Tone 各有两个图表开关。Face Tuning 的两个开关统一放在主标题栏右侧：田视图同时控制 Face THD、Yellow FT、White FT、Black FT，口视图只控制当前 idx，仍分别保存每表状态。统计以当前图片的有效 `AE_TAG_AEDB_ID` 为准，参数头编号必须与它一致；同目录中其余编号、缺失/非法 AEDB 或缺少该表所需坐标的图片不参与。编号 `0` 合法。按表使用现有 BV/B2D、BV/B2M 或 BV/M2D 字段。
- CAE 热力图沿用 `fd_th_tbl` 的插值节点计数：区间内一张图对参与插值的每个角格各计一次，精确命中/越界按实际单节点处理，重复轴不绘图。颜色用同一对数色阶。右键热力图按钮切换「命中数 / 参数值」，命中数格左键选中其图片，右键仍能定位源码；参数值模式可编辑。散点图叠加在各表的数值矩阵内，与表格共用横向滚动。顶部和左侧的带箭头轴线沿数值区边缘绘制，数值格以虚线分隔；坐标区从 BV 行标题和 MaxGain 列之后开始，散点按各表自己的轴节点定位。空心点、实心点和双环分别表示普通样本、已选图片及当前图片。鼠标悬浮时用描边突出所在散点，在点的上方紧凑显示 BV、第二轴值及适用的重叠点序号。键盘浏览时另显示文件名和坐标辅助线。只有散点命中区接收选图点击，其余格子继续编辑、选热力图命中或右键跳源码。左键散点选图和定位，Ctrl/⌘ 多选，重叠点重复点击可轮换。键盘聚焦散点图后，方向键按图上位置浏览，必要时水平滚动到目标；Enter 或空格选中，Esc 收起提示。
- CAE 散点和提示叠层限制在数值矩阵内，开启散点不会额外撑开表格滚动区。卡片底部一行显示当前统计、MaxToneGain 或错误信息，右侧问号支持悬浮查看和点击固定完整状态、编辑及保存说明。Face Tuning 的统计汇总在父卡，单表模式只显示当前 idx 的统计开关对应的状态。
- `useCaeStatistics.ts` 复用现有批量 EXIF 字段读取，每批最多 512 个去重 TOML 路径，只保留当前数据集、元数据版本及 AEDB 下的三个有效坐标/路径数组，没有不同 AEDB 的完成缓存或额外 EXIF 全文读取。选中另一张图、等待 EXIF 时，仅当该路径已被当前数据集、修订及 AEDB 批量验证时保持同一份图表，否则立即隐藏；等待期间不接受图表选图。重复/空轴不绘热力图；散点图对应轴无有效节点时仍按同组实测范围显示。表格按实际单元格状态更新，热力图矩阵不因同组切图、散点高亮或命中数/参数值切换重新归档。关闭所有 CAE 统计开关、换组、文件失配或卸载不再显示旧结果；在途批次返回后停止旧任务，不能物理取消已调用的 IPC。

ISP7S 的 CAE 标签由独立 `ImagePane/CaeToneThdPage.tsx` 呈现四卡片，顺序为上排 `Bright Tone / Bright Tone Ctrl`、下排 `Middle Tone / Dark Tone`，均读取当前编号参数文件的各自路径。默认最多两列，不因宽屏变成三列或四列；窄容器（小于892px）自动单列，布局按钮也可切换全单列，DOM顺序始终不变。HS 标签仍由既有 `ChartMapMode.tsx` 中的 HS Target/Y/Weight/Area 渲染与逻辑负责；本轮不更新其字段路径或公式，也不改变 ISP6S 本身。

四张卡片的字段和坐标明确区分：

| 内容 | Bright Tone | Bright Tone Ctrl | Middle Tone | Dark Tone |
| --- | --- | --- | --- | --- |
| 纵向行标题 BV | `[4][287]` | `[4][318]` | `[4][292]` | `[4][297]` |
| 横向列标题 | B2D | B2D | B2M | B2D |
| 列轴数据 | `[4][288]` | `[4][319]` | `[4][293]` | `[4][298]` |
| 表格数据 | `[4][289]` | `[4][320]` | `[4][294]` | `[4][299]` |
| 最左侧 MaxGain | 无 | 无 | `[4][306]` | `[4][305]` |
| BV 实时值（共用） | 当前图片 `AE_TAG_FACE_20_REAL_BV_X1000` | 同左卡 | 同左卡 | 同左卡 |
| 列轴实时值 | `AE_TAG_DRV6_B2D` | 同左卡 | `AE_TAG_DRV6_B2M` | `AE_TAG_DRV6_B2D` |
| 阈值显示标签 | BT_THD | BTC_THD | MT_THD | DT_THD |
| 阈值左值（EXIF） | `AE_TAG_HSV6_BT_THD` | `AE_TAG_MTV6_MAINT_THD` | `AE_TAG_HSV6_MT_THD` | `AE_TAG_HSV6_DT_THD` |
| 阈值右值 | 各自表格双线性插值 | 各自表格双线性插值 | 各自表格双线性插值 | 各自表格双线性插值 |

四张表都按原数组顺序逐行排列，每个BV行连续读取其自身列数个值，不转置。Middle Tone 只使用自己的 B2M，不能借用 B2D 或 Corr_B2M；其他三卡共用 B2D 坐标。轴节点、矩阵、参与高亮范围和插值结果各自独立；结果显示一位小数。任何精确EXIF关键字缺失/非法时相应位置显示 `—`，不借用其他卡片的阈值或列坐标。

`features/mtk/isp7s/ae/brightToneThd.ts` 负责纯校验、矩阵组装与插值。轴字段通过数组下标定位，不靠IPC返回顺序、不过滤掉无效数值后挪位；常规计算表按声明的有效行列数取数组前缀，要求有效轴有限且无重复、有效矩阵恰好等于两轴乘积；物理容量仍限单轴64项/矩阵4096项。完整显式全零初始化在八张CAE表中统一处理，细则见下文。支持端点夹取和降序轴的原索引映射，缺失EXIF或参与角点时显示 `—`，不补0、不重新归一化不完整角点。用非方阵及64项非对称方阵测试明确源下标到单元格的映射：`values[bvIndex][columnIndex] = flat[bvIndex * columnCount + columnIndex]`；历史表模型和路径的 `b2d` 属性为兼容原 API 保留，Middle Tone 在该属性下传入的是 B2M 列轴，Face Tuning四表传入各自M2D列轴，实际显示和插值均由该卡自身列坐标决定。完整8×8只是实际参数形状，不是硬编码。此前将一维表当成需要转置的数据不符合用户提供的排列参考，现已移除。插值和高亮使用同一修正矩阵：行按BV定位、列按该卡B2D/B2M定位，因此插值结果可能与错误转置版不同，显示仍保留一位小数。

表格自身使用与上边框相同的 `var(--normal-sheet-line)` 绘制底部边框，浅深主题随变量变化；末行单元格仍不重复绘制底线，避免双线。卡片底部说明与表格之间由这条完整边线分隔，不依靠更下方的圆角外壳边框代替。

`useBrightToneThdTable.ts` 每个实例查询当前parser capability对应的三个数据数组及两个有效尺寸标量，默认计划保持Bright Tone，另外各表显式指定路径。这四实例独立持有当前表格、loading和error，Tone部分每份合法能力发起20项字段查询；下述四张独立Face Tuning表另需20项，基础八表共40项，另加Middle/Face共用的306与Dark独立305两项增益查询，当前源合计42项；可选颜色FT表缺少整组数组时返回当前empty状态而不是伪造0；同一源路径/revision改变查询计划也立即隔离旧结果及empty状态，计划通过路径字符串标识，不因新建等值配置对象反复读取。选择文件、capability 或 revision 变化时立即隔离旧结果，dirty解析pending时不读旧盘/旧handle，卸载拒绝迟到结果；没有完成结果全局缓存，单卡保留预算仍为最多4096数值。当前图片EXIF pending时四卡同时遮蔽上一张图片暂存值，表格保留但坐标与计算结果不冒充当前值。阈值错误提示显示各自实际三条路径，增益错误另显示其独立路径；源码按钮跳转各自表格，Middle/Dark同时包含本卡增益路径；一张表缺失或失败不清除其余卡片，不能从成功表回退借值。

### CAE 表格编辑、精确源码定位和保存

八张真实参数表的数值、BV行坐标、B2D/B2M/M2D列坐标均可左键编辑。沿用 `chartNumberCell.tsx::EditableNumberTableCell` 和原输入缓冲：Enter/blur提交、Escape取消、IME或非法非有限十进制值阻止提交/保存/导航，严格ACK成功才清理待提交标志。全“—”占位没有源码字段，保持不可编辑。输入中即通过可选pending回调点亮对应保存按钮，不必先blur。

`ImagePane` 向CAE传递同一 `useSourceDraft` 的完整编辑绑定。`useBrightToneThdTable` 在同一次数组/尺寸读取中附上原解析FieldEntry及file/importRevision/session/revision/text来源；`caeThdEditing.ts` 复用既有 `locateParaCheckField`，只在同一文档会话及数字之外结构一致时重映射字段，保留UTF-8字节列、中文/emoji/CRLF和重复同值的精确身份。accepted edits只通过 `onPatch` 的expectedText+UTF8范围+当前session/revision提交canonical documentStore，undo/redo继续共用原历史，没有第二份表格草稿。

`CaeThdTable.tsx` 从原页面抽出同一renderer，通过字段路径和有效列步长映射每个格子；右键经过输入flush/action receipt后调用原源码模式入口，并携带当前原文中的line/ordinal/byte列范围，选中确切token而不是搜索第一个相同数值。文件/会话/导入代次或未获ACK的旧编辑不能重定向写新文件。源数字提交后在原120ms parser同步等待期内，表格可从同源字段投影当前canonical草稿，不闪回旧值/不额外读盘；改变尺寸/行结构则停用旧投影并等待新解析。正在配置的重复轴可继续修改，插值仍返回`—`而不伪造有效结果；真实读取失败保留错误提示。

四张Tone卡各自比较本表及增益源字段与savedText并联动保存图标；Face四张子卡保持无图标的紧凑标题，修改任何子表点亮Face Tuning父卡保存按钮。Middle和Face共享306字段，已接受的增益修改会同步两处数值并点亮两卡保存；Dark的305字段独立，未提交输入先只点亮输入所在卡。按钮复用原 `FaceTableSaveButton` 的pending/失败提示/重试，并调用原 `useSourceDraft.onSave` 输入flush、基线冲突/原编码保护、串行写入和精确保存ACK。**保存写入当前参数文件的全部草稿修改，不是仅保存一张表**；失败不能标成已保存。五语言提示明确该范围。热力图和Face组合算法仍未接入。

### Face Tuning：四张独立 BV/M2D 参数表

四张 Tone 卡片下方保留横跨当前网格所有列的 `Face Tuning` 卡片，保持「标题及操作 / BV、M2D 与 FT_THD 摘要 / 嵌套卡片 / 说明」四栏。第三栏默认使用“田”形四卡视图，按两列两排依次放置；也可切换“口”形单卡视图，各表仍读取当前编号参数文件的独立三路径：

| 嵌套卡片名称 | 标题旁独立标签 | BV行标题 | M2D列标题 | 表格值 |
| --- | --- | --- | --- | --- |
| `Face THD` | `idx0` | `[4][302]` | `[4][303]` | `[4][304]` |
| `Yellow FT` | `idx1` | `[4][342]` | `[4][343]` | `[4][344]` |
| `White FT` | `idx2` | `[4][347]` | `[4][348]` | `[4][349]` |
| `Black FT` | `idx3` | `[4][352]` | `[4][353]` | `[4][354]` |

父卡第二栏左侧显示 `BV 数值1 / M2D 数值2`：BV继续只取当前图片 `AE_TAG_FACE_20_REAL_BV_X1000`，M2D只取 `AE_TAG_DRV6_M2D`，不能借用 B2D/B2M。右侧显示 `FT_THD:数值3|数值4`：左值只取 `AE_TAG_HSV6_DT_WET`（按明确需求保留该键，不推测为 FT_THD 或 DT_THD）；右值仍暂用Face THD（idx0）表格在当前BV/M2D下的双线性插值，与该子卡标题直接消费同一结果。新增三张表不会改变父卡数值4的来源，不平均、不加权四张表；后续FT组合算法仍待补充。

四张子卡统一采用嵌入式直角样式：名称旁保留 Fluent `Badge` 标签idx0–idx3，取消第二栏、底部第三栏说明及标题栏保存/热力图/源码/布局图标；正常有表时严格只保留“标题栏+表格栏”，右侧显示该表插值结果（一位小数）。子卡无独立圆角/外框/阴影，父卡第三栏padding为0，四表贴住其外围，只有子卡之间保留12px横纵沟槽形成“十”字。四卡视图两张上排表格底线保留，贴父卡底部的两表取消自身底线、由父栏统一画边界；单卡视图则保留表格自身完整底线，并移除紧贴其外侧的父栏重复底边。加载/错误显示在原表格区域，空数据的说明移到结果悬浮提示，不再增加第三栏。`CaeToneThdPage.tsx` 的 `faceCards` 将每组当前state、paths、有效table、error和result一一配对，并通过同一map渲染，避免复制四份JSX后误用其他卡的数据。每张表均从自己的values路径，按自己的M2D列数连续逐行切片，BV行/M2D列不转置；四张表的轴节点、形状和参与高亮互不借用。兼容API的`b2d`属性在这四张表中都明确表示M2D。

四表复用原模型的校验、单轴64/矩阵4096项预算、端点夹取及完整精度策略；缺失值显示`—`，不补0。全零初始化在所有CAE卡片中统一处理；缺数组的纯显示占位仍仅适用于Yellow/White/Black，细则见下文。每张表共用 `isp7s-ft-card` 样式：有表时仅取消标题底线，由表格顶线承担分隔；无表/加载/失败时仍保留标题分隔线。网格行内子表拉伸同高，确保横向沟槽连续。`isp7s-face-tuning-grid` 与上方Tone的 `.isp7s-thd-cards` 分开，四卡模式始终两列，两列都使用minmax(0,1fr)且超宽表格在卡内滚动；不受Tone的窄屏自动单列规则影响，窄面板可用单卡模式阅读全文。

父卡标题栏的Fluent `TableSimple24Regular`（田）/`Square24Regular`（口）图标表示当前视图，左键切换。每次进入单卡模式默认Face THD，并仅在父标题旁显示一个品牌色idx下拉标签，使用Fluent Dropdown选择idx0/idx1/idx2/idx3，对应Face THD/Yellow FT/White FT/Black FT；选项包含卡名，选中标签只显示idx。单卡时仅挂载所选卡片DOM并铺满第三栏，无内部间隙；恢复四卡显示全部，父标题idx选择器隐藏。上方四张Tone卡的两列/纵排控制不变且独立。

布局切换和idx选择都通过原 `runSourceNavigation` 输入屏障：先提交合法待编辑值，IME/非法值阻止隐藏当前输入；Escape取消后可重试。不复制草稿或保存状态，隐藏卡的dirty仍联动父卡保存，父卡FT_THD依旧按idx0计算而非悄悄改成所选idx。四个表格reader始终由原页面持有，布局/idx变化不重读这四张阈值表；单卡增益复用Middle Tone已经读取的同一组MaxToneGain数组，进入单卡、切idx或往返视图都不额外读取；异步视图请求以最新请求序号、页面挂载状态、文件/会话/导入身份隔离，不能在切源或卸载后回写视图。新视图状态仅在组件内，不新增TOML持久化字段。

四组 `*_PATHS` 及 `FACE_TUNING_EXIF_KEYS` 集中维护于 `features/mtk/isp7s/ae/brightToneThd.ts`。八个静态 `useBrightToneThdTable` 实例各持一张表的当前状态，每个有效源代次发起40项字段查询（每表3数组+2标量，Tone四表20项、Face Tuning四表20项）；不因重渲染重复读取。没有新增EXIF任务、完成结果缓存、监听器或文档owner，单表加载/失败不会阻塞其他表。父卡busy聚合内部Face/Yellow/White/Black及单卡可见时的306增益读取；田模式不会因为Middle/Face共用增益尚未完成而让Face父卡持续busy，Middle/Dark各自聚合其增益loading。

父卡源码按钮汇总四张Face Tuning表的12条实际路径，不再包含原来临时使用的318/292/297等Tone路径；所有子卡无源码图标，统一从父卡跳转。没有当前能力、正在解析、源加载失败或缺少跳转回调时禁用。单张表非法/读取失败只清除自身表格与结果并提示该卡实际路径；可选颜色表缺数组时保留全`—`显示框架。只有idx0失败会清除父卡FT_THD右值，其他三卡失败或缺值不会影响该值。图片EXIF pending时遮蔽BV/M2D/记录值和四子卡/父卡结果；路径/capability/revision切换和卸载继续沿原hook隔离迟到结果，不从Tone或其他Face表回退借值。五语言已移除“临时复用Tone数据”旧文案，仅保留“父卡组合算法待补充”的真实边界。单元格编辑/保存已走上述共享文档链路，热力图仍未接入。

#### Middle / Dark Tone 左侧紧凑 MaxGain

`Middle Tone` 和 `Dark Tone` 第三栏在各自原表格最左侧显示 `MaxGain`，与Face单卡的列序一致，不另建滚动表：分别为 `MaxGain / BV / B2M数值区域`、`MaxGain / BV / B2D数值区域`。Middle严格使用当前参数文件 `[4][306]`，与Face单卡共享同一次字段读取及canonical数字投影；Dark严格使用 `[4][305]`，两个源绝不混用或互相兜底。增益列按各自有效BV行的原索引纵向对应，只显示前有效行数个值，尾部容量不改变阈值矩阵stride。列头与BV斜分角共用主题底色，数据格仍绿色，按各自BV的一维区间高亮，不依赖B2M/B2D是否有效。

`CaeThdTable.tsx` 的 `COLUMN_WIDTHS` 集中定义colgroup和最小宽度使用的同一份布局数据。Middle/Dark显式传入 `compact`，增益列60px、BV斜分角/行轴列48px、每个B2M/B2D数值列最低44px；八个数值列时最小宽度从原 `76 + 76 + 8×48 = 536px` 降为 `60 + 48 + 8×44 = 460px`。CSS最小宽度消费与实际colgroup相同的 `--isp7s-thd-axis-width`、`--isp7s-thd-extra-width` 及 `--isp7s-thd-column-min-width`，避免只缩表头而仍被旧536px规则撑出横滚。表格保持100%宽、fixed布局和卡内overflow-x:auto；没有缩小字号、隐藏滚动条或裁切最后一列，真正低于可读预算或列数很多时仍可横滚。实际列数参与预算，不写死8列。

所有MaxGain现在都在最左侧，移除已无调用方的 `maxToneGain.position` 尾列分支。Face单卡及未启用compact的表保持原76px轴/76px增益/48px数值列预算，Bright Tone、Bright Tone Ctrl及Face田模式不受本轮紧凑样式影响。MT_THD/DT_THD继续仅由原二维阈值表插值，不乘增益；MaxGain作为独立结果显示，不替换原第二栏阈值。

Middle/Dark各自第四栏（表格下方、操作说明上方）显示 `MaxGain: 数值`，复用Face已有的主题品牌色、等宽字体和一位小数格式。`CaeToneThdPage.tsx` 的 `cardGainResult` 保留原先只用于行高亮的 `interpolateMaxToneGain` 完整返回值，结果与参与高亮共用同一次计算：只使用该卡当前有效BV轴、对应306/305增益前缀和图片 `AE_TAG_FACE_20_REAL_BV_X1000`，不依赖B2M/B2D/M2D，也不借Face所选idx的BV。保持完整计算精度，最后显示一位小数；节点命中、上下界夹取、降序轴和合法0沿用原算法。图片元数据pending/无效BV、阈值表不可用、BV重复、增益缺失/不足/非法时结果为`—`，不补0；真实参数读取错误继续保留既有路径提示。

已接受的增益或BV编辑、undo/redo在同源canonical数字投影中立即更新结果，包括parser同步等待期；未提交输入不会提前充当已接受结果。切参数文件/capability/revision及卸载继续由原reader拒旧结果，不增加state/effect/字段查询，当前源仍是原42项读取。Middle/Dark结果标签通过五语言相同的 `MaxGain: {{value}}` 模板插值数值；Bright Tone和Control不显示该项，Face田/口选择及原MaxToneGain标签/算法不变。

增益缺失/不足的格显示不可编辑`—`，合法0保持0；增益读取失败/非法数组只在本卡第四栏使用现有五语言路径提示，不清掉原阈值网格，也不波及另一组增益。新格继续复用原输入、pending、精确UTF-8源码选择、expectedText patch、undo/redo和卡片保存；Middle/Dark源码按钮额外包含本卡306/305路径。任一卡保存仍写当前文件全部草稿。`useMaxToneGain.gainPath` 是快照/请求effect/投影/编辑及跳转回调身份的一部分，同源切路径也不能沿用前一列或让旧回调改写错误字段。

#### 单卡视图的 MaxGain 列与第四栏结果

仅在“口”单卡模式下，`CaeThdTable.tsx` 将显示名为 `MaxGain` 的增益列放在当前所选子表最左侧，顺序为 `MaxGain / BV / M2D数值区域`，仍是同一个table/colgroup，不另画独立表。增益和BV的colgroup均固定76px，thead标题及每行tbody内容同步移动；阈值矩阵仍按M2D列数寻址，不按新增显示列偏移源码下标。标题格与截图参考的BV/M2D斜分角单元格共用 `--isp7s-thd-corner-background`：品牌浅背景20%与中性背景2混合，两者均取当前Fluent主题变量，深浅主题自动换色，不硬编码截图的浅紫灰色。`th.isp7s-max-tone-gain` 定向覆盖名称格底色，数据格仍用原绿色`--hs-weight-bv-bg`和`--hs-weight-cell-fg`，参与BV节点用原品牌文字色高亮。单卡底部恢复表格本身的主题横线、末行格仍不重复画底线；父第三栏在有表时取消重复下边框。田视图不显示该列及结果，四张表的布局和边线行为不变。

数据严格读取当前参数文件的 `[4][306]`，按原数组下标0、1、2…从上到下对应当前显示BV的行；不是按IPC返回顺序、不按M2D列展开，也不除以1024或做未指定的单位换算。`features/mtk/isp7s/ae/maxToneGain.ts` 复用原CAE数组校验（精确路径/连续唯一索引/有限十进制/最多64项）与 `boundsForTableAxis`。仅使用当前子表有效BV和图片`AE_TAG_FACE_20_REAL_BV_X1000`做一维线性插值；换idx后沿用同一gain数组，但改用当前所选卡片自己的BV轴，M2D缺失不影响此结果。只消费前有效行数个增益，容量尾部值不参与，缺行值显示`—`；图片pending/无效BV、BV轴重复或缺值、增益不足/非法时结果`—`，不去重、不补0。零是合法增益，节点/端点夹取及降序轴保持原规则。

列标题简写为MaxGain只改变呈现，内部MaxToneGain字段身份及第四栏标签保留；结果暂在Face Tuning第四栏显示 `MaxToneGain: 数值`（完整计算精度，最终一位小数），与原操作说明同栏；不替代FT_THD数值，也不将其混入Face组合算法。读取失败/非法数组只在第四栏展示五语言路径提示，不清除已有阈值表；完全缺数组时该列/结果显示`—`，占位格没有编辑权限。

`useMaxToneGain.ts` 接受精确306/305增益路径；当前能力可用、非解析pending时每组只读一次。原八表40项加两个增益组共42项，与Face视图/idx无关；页面仅持当前source的两份快照（各最多64项，合计最多128项增益，不是每卡一份），306直接在Middle和Face之间复用。换文件/capability/revision/import/session/增益路径及卸载拒旧结果。未新增缓存框架、EXIF任务、观察器或第二文档owner。增益字段继续用共享 `caeThdEditing.ts` 的数字定位/expectedText+session/revision字节patch/源码精确selection与原输入控件；左键修改、Enter/blur/Esc/IME、右键选中 `[4][306].index`、父卡pending/dirty与保存/undo-redo沿用原链路。增益修改隐藏回四卡后仍联动父卡保存，保存仍写当前文件全部草稿；source解析等待期允许同源canonical数字投影立即更新增益及结果，不读旧磁盘。

#### CAE 表格有效尺寸、全零初始化与缺值显示

`ae_group_Param_7.h` 暴露的是固定存储容量和实际有效尺寸不同：轴数组各8项、values数组64项，但BT/DT/Face的尺寸字段为7×5，Middle为8×5。有效BV中确实有一个合法0，轴末尾也可能有多个0占位；BT的values尾部甚至有非零旧值，不能按“删除0”或“去掉零尾巴”推断形状。前一版只给三张颜色FT放行完整全零表，没有读取其余表的有效长度，因此会将合法0和容量填充混在一起，判重复轴错误。

所有八张表现在共用 `brightToneThdSizePaths` / `buildCaeToneThdTable`，计数路径只在整组数据路径匹配时使用：

| 表格 | BV有效行数路径 | 列有效数路径 |
| --- | --- | --- |
| Bright Tone | `[4][285]` | `[4][286]` |
| Bright Tone Ctrl | `[4][316]` | `[4][317]` |
| Middle Tone | `[4][290]` | `[4][291]` |
| Dark Tone | `[4][295]` | `[4][296]` |
| Face THD | `[4][300]` | `[4][301]` |
| Yellow FT | `[4][340]` | `[4][341]` |
| White FT | `[4][345]` | `[4][346]` |
| Black FT | `[4][350]` | `[4][351]` |

- **正有效尺寸**：计数必须各为一个有限整数、0–64，且不超过已提供轴长，`rows×columns`不得超过已提供values数。只取轴的有效前缀和values的前`rows×columns`项，再以有效列数逐行切片（例如7×5使用前35值、步长5），不按物理容量8分行。只对有效轴做唯一性检查；有效范围内的0节点和0单元格全部保留，尾部容量数据即使非零也不进入显示、插值或高亮。不改写源参数或新增另一份编辑草稿。
- **尺寸字段兼容/错误**：两项尺寸字段都不存在时兼容原数组长度规则，仍要求完整矩阵与唯一轴，绝不通过过滤0、去重或补值猜测有效范围；只有一项缺失、非整数、负数、越界、多个计数值、声明范围内数据不足均报原格式错误。一项为0而另一项非0也不猜测矩阵形状。
- **完整显式全零**：八张CAE表统一支持；尺寸为0/0时只有轴和矩阵均完整显式全零才能按初始化表展示，保留原始容量形状和0，不产生空除法、不压成1×1。正尺寸则先裁出有效区域再检查是否全零；无尺寸字段时只在完整原矩阵全零时采用此状态。标记`zeroInitialized`后，在当前BV及本表B2D/B2M/M2D均有效时结果为`0.0`，不对重复零轴猜测区间/高亮；坐标缺失或图片pending时结果仍为`—`。普通唯一轴配全零values保持正常双线性插值和高亮。`buildBrightToneThdTable`仍保留为严格整数组构造器，未全局放开重复轴。
- **缺少整组颜色FT数组**：Yellow/White/Black的三个数组中任意一组完全没有字段时，先验证已提供字段和尺寸的合法性及预算后返回null，原hook只为有效当前快照发布`empty=true/error=null/loading=false`。UI仅借当前可用Face THD行列数生成全NaN/全`—`显示框架，无参照时8×8；不复制Face轴值、格值或计算结果，占位不传入插值/快照/保存。Tone四表和Face THD缺数组仍保留错误，不把缺失伪造为零初始化。
- **仍属错误**：有效区内混合/非零重复轴（包括重复的合法0）、非有限值或宏、错误字段下标、超预算、无尺寸时矩阵不完整、正尺寸有效数据不足继续拒绝。IPC/文档读取失败仍展示原错误，不变成empty/zero。`zeroInitialized`计算分支也重新确认完整零矩阵，不能仅凭标签跳过校验。

每张表的三个数组与两个计数在同一源能力和修订号下完成后才发布；`pathKey`同时包含数组及计数路径。旧文件/旧revision晚到的计数不能与新文件数组拼成表；sourcePending不读旧能力、切源立即隐藏旧表及旧尺寸、卸载不回填。原始轴/values仍限64/4096，标量计数每项限1；无新增完成缓存、观察器、EXIF任务或文档owner。父卡FT_THD仍只使用idx0结果。

只读词法结构探针核对了本机7.h的上述八组实际数组/计数路径，并执行真实TS loader/model：7.h从原五卡invalid_table变为BT7×5、Ctrl全零8×8、Middle8×5、Dark7×5、Face7×5；401.h的八张表形状与计算结果前后完全一致。探针在TEMP中运行，客户原始数组未加入仓库；这是独立只读探针/TS模型验证，不等于原生Rust parser或Windows WebView端到端验收。

## 验证和限制

前端回归包括独立 store、工作区 key、顶部分割比例、独立事件与旧键、schema/列设置 IPC、串行 flush、MTK 实际 JSX 路由，以及复制列配置窗口的编辑→保存→flush。复制 NS Probability 回归执行 ISP7S View/controller/input→原文档 patch/store 链；不是 DOM/WebView2 端到端测试。

Rust 测试覆盖旧 TOML 默认值、独立视觉配置 round-trip、ISP6S/ISP7S 列状态并发保存与重新加载、非法模式拒绝，以及独立 Isp7s.toml 读取。**本地不编译运行 Rust 测试，等待 GitHub Actions。**

桌面验收仍需新 Windows 产物：旧运行中的 Tauri host 没有新命令，单纯前端热更新不能验证 `get_isp7s_schema` 和 `save_isp7s_image_table_mode`。

检查清单：导入独立目录/参数，切图、搜索、排序、列配置预览/取消/保存、EXIF、bcompare、源码编辑/保存、图片名称AEDB角标/快切图缓存及冷读/手动参数不被完整EXIF回填覆盖、CAE八表左键编辑与右键精确选择/IME/Enter-blur/Esc/保存失败重试/undo-redo/有效尺寸与尾部容量隔离/合法0节点及0单元格/401→7→401切换、Face Tuning父卡摘要/四张独立BV-M2D表/idx标签及标题结果/贴边十字间距/田口视图与idx选择及输入屏障/单卡MaxToneGain同表列与BV一维结果/底横线及列编辑保存/颜色表全零与缺数组占位/单表失败与组合算法边界、HS原有页面和MainT等复制页；确认 ISP6S 设置未变，并覆盖重启恢复、深浅主题、折叠、拖拽、缩放和双页面打开同一路径的保存保护。

截至本轮，运行前已存在的两项 Node 失败未通过刷新 fixture/提高预算掩盖：ISP6S ChartMap 的历史 AST 预算及 NS Card 的历史声明指纹。已在独立 TEMP 导出基线 `9af86e100cf37def91d35e2d385d57d484c3a7ca` 复现同两项失败；ISP6S 页面、业务 feature、视觉 store 和原 schema 资源逐文件摘要保持不变。
