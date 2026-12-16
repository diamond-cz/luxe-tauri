# Face 表格实现与笛卡尔热力图维护说明

本文以 Face / Face_FLT 页面中的 `fd_th_tbl` 为二维表格基准，记录数据、选中、编辑和热力图的实现；`FaceProb`、`FDSZ_RA`、`FDDR_RA` 则复用其中的轴命中规则，按单轴统计。代码入口均在 `src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx`。

## `fd_th_tbl` 二维表格

| 环节 | 代码入口 | 约定 |
| --- | --- | --- |
| 源码读取 | `loadFaceBvDrTableSource`、`FaceFbtSource` | 分别解析值矩阵、BV 行轴和 DR 列轴，并保存每个单元格的 `FieldEntry`，供编辑和源码跳转使用；Face 与 Face_FLT 使用各自的路径常量 |
| 表格渲染 | `FaceBvDrTableCard`、`FaceBvDrEditableCell` | 左上角为 BV/DR 斜角单元格；表头和数据区保持固定网格；编辑态沿用 `EditableNumberTableCell` |
| 当前图片选中 | `boundsForTableAxis`、`hsDarkAreaDataCellStyle` | BV 和 DR 分别定位相邻轴点；两组索引的交集为选中数据单元格；普通模式通过背景色和字体颜色标示，轴表头只改字体颜色 |
| 预览和保存 | `previewCell`、`updateCell`、`FaceTableSaveButton` | 输入时先预览；提交时用 `FieldEntry` 定位源码 token，更新 `sourceDraftTextRef`、草稿和可编辑源；保存按钮调用统一的 `onSaveSourceDraft` |
| 源码跳转 | `jumpToCellSource` | 根据字段所在源码行、同一行内的序号和当前值定位并选中对应 token |
| 热力图状态 | `useChartTableHeatmapMode` | 以 `${faceTab}_${tableKey}` 保存开关及参数值/命中数模式；左键切换开关，开启后右键图标切换显示模式 |
| 命中统计 | `countFaceBvDrHits`、`faceBvDrHitPaths` | 仅统计 BV、DR 均有效的图片；NS 表另外要求 `NS_PROB` 有效且非零；分别用 `boundsForTableAxis` 判定行列命中，筛选结果按路径去重 |
| 热力颜色 | `faceBvDrHeatCellStyle` | 命中数先用 `log1p` 归一化，再混合 `--face-heat-low/high`；命中数单元格左键选中所有命中图片，右键跳转对应参数，加载中显示 `…`，失败显示 `-` |

`boundsForTableAxis` 先过滤无效轴值并按数值排序。恰好落在轴点上只命中该点；落在两点之间命中相邻两点；超出轴范围命中最近端点。二维表格对行、列分别执行该规则，所以一张图片最多命中四个数据单元格。新增表格时应先核对图片 EXIF 的单位与源码轴单位一致。

## 单轴表格接入

Face、Face_FLT 页面中的 `FaceProb`、`FDSZ_RA`、`FDDR_RA` 使用相同的轴边界规则，但只按首行横轴统计：

| 环节 | 现有实现 | 新表格接入方式 |
| --- | --- | --- |
| 图片数据 | `ChartMapMode.tsx` 中的 `loadImageTomlFieldsBatchShared` 批量读取图片 TOML | 把表格横轴对应的 EXIF key 加入批量读取列表 |
| 图片点 | `FaceHeatmapPoint` 保存图片路径、BV、DR 及 Face 相关轴值 | 在 `imageHeatmapPoints` 后派生 `{ path, value }` 点集 |
| 坐标命中 | `boundsForTableAxis(value, axis)` 计算相邻轴点的命中范围 | 使用 `faceAxisHeatmapData(source, points)` 得到每列的命中数和图片路径 |
| 颜色 | `faceAxisHeatCellStyle` 根据 `log1p(count)` 混合 `--face-heat-low/high` | 选中列只改变背景色和字体颜色，不添加外框阴影 |
| 网格边线 | `faceProbTableStyle` 绘制外框，`faceProbTableValueStyle`、`faceProbTableLabelStyle` 绘制单元格右边线和下边线 | 热力图样式从数据格样式继承边线，命中数模式也保持完整网格 |
| 控件 | `useChartTableHeatmapMode` 保存开关和显示模式 | 使用唯一 key，例如 `Face_faceProb`、`Face_FLT_fddrRa` |
| 交互 | 图标左键开关，图标右键切换参数值/命中数；命中数单元格左键选中图片、右键跳转参数 | 复用 `FaceProbEditableCell` 的 `heatmap*` 属性 |
| 折叠 | 三个卡片标题栏最右侧共用 `FaceAxisTableCollapseButton` | 只卸载各自的表格区域，保留标题、计算结果、保存及热力图按钮；折叠时暂停该表的命中统计 |

## 命中数模式（右键状态二）的点击契约

开启笛卡尔热力图后，右键标题栏热力图图标切换至命中数模式（`showHitCounts / showCounts`）。此时左键点击数据单元格，将该单元格的全部命中路径传入既有 `Isp6sAeVisual.onSelectHeatmapImages`：替换上一组热力图多选、按当前图片索引去重选中，并定位第一张命中图片，同时保留整组高亮。命中数为0时清空该多选，不跳转到无关图片。加载中、统计失败和没有选择回调时不触发选择；右键单元格只执行已有参数映射跳转，没有参数可跳时不再回退为图片选择。

这一契约覆盖 MainT 的 Base/Exp、HS Area、Face/Face_FLT 二维表、FaceProb/FDSZ_RA/FDDR_RA，以及 ToneMap LCE 的命中数单元格。普通参数值模式的左键编辑和图标的模式切换不变；不修改命中算法、NS统计资格、状态持久化和图片扫描。左右键均在各自处理处阻止冒泡，避免外层点击重复处理。

此前图片选择与源码跳转共用右键事件，新增跳转优先分支后，只要存在参数字段，图片选择分支就无法执行。现将左键选择独立接线，继续使用原有命中路径函数、工作区多选和图片列表高亮入口。`scripts/face-link-target.test.mjs` 执行五类单元格的实际事件处理，覆盖左右键隔离、加载/失败拦截、参数模式不选图，以及实际工作区多选/第一张定位链路；桌面交互仍需Windows产物验收。

## 接入步骤

1. 在 `FaceHeatmapPoint` 中增加图片轴值，并在批量 TOML key 列表中加入对应关键字。
2. 为表格生成 `FaceAxisHeatmapPoint[]`，无效数值直接过滤。
3. 调用 `faceAxisHeatmapData`，不要在组件内重复编写轴边界和路径去重逻辑。
4. 为表格使用稳定的热力图 key，并通过 `useChartTableHeatmapMode` 保存开关状态。
5. 单元格传入 `heatmapStyle`；命中数模式传入 `showHeatmapCount` 和 `onSelectHeatmapImages`。
6. 表格切换源码或图片目录时，依赖现有 `entries` 和 `heatmapRetry` 使旧请求失效，避免复用过期统计结果。

`FDSZ_RA` 的图片 `AE_TAG_FLT_FDSZ` 与源码 `face_sz` 轴按现有计算规则统一除以 100；Face 和 Face_FLT 的 `FDDR_RA` 分别读取各自的 FDDR key。FaceProb 读取 `FACE_PROB_KEYS` 中首个有效字段。单轴统计只要求对应的 EXIF 轴值有效；`fd_th_tbl` 的二维统计必须同时具有有效 BV 和 DR。

## Face Link Target 极值限制

详情面板 Face 页的 `FLT.Link_FACE_CWR` 与 Face_FLT 页的 `Face Link Target` 卡片均遵循**先加权、再钳制**，不在混合前限制 FLT Target：

```text
raw = FLTCwrTarget * FDSZ_RA / 1024 + NormalTarget * (1 - FDSZ_RA / 1024)
low = AE_TAG_AE_TARGET * low_bound / 1024
high = AE_TAG_AE_TARGET * high_bound / 1024
Face Link Target = limit(raw, low, high)
```

- **EXIF 链路**：`low_bound / high_bound` 分别来自图片的 `AE_TAG_FACE_LOW_BOUND / AE_TAG_FACE_HIGH_BOUND`。详情表资源 `src-tauri/resources/face_table.toml` 直接引用顶部已有的 `TOP.极值限制_low / TOP.极值限制_high`；`FaceTable.tsx` 的既有表达式求值器保留原始精度，仅最终展示四舍五入，悬浮提示同步显示带 `limit(...)` 的公式及代入值。`Cal_FLT / Cal_Gain` 自动使用钳制后结果。
- **参数链路**：AE.cpp 的标量路径 `[0][4][1].19 / [0][4][1].20` 分别提供下限/上限系数，基数仍是图片 `AE_TAG_AE_TARGET`，不是 `NormalTarget`，也不是 `[0][4][1][19] / [0][4][1][20]` 数组。`loadFaceCwrBounds` 在加载 Face_FLT 源码快照时读取两项，源码草稿变化时 `previewFaceCwrBoundsFromDraft` 用现有 token 定位更新派生范围，不写图片 TOML。
- **显示与复用**：`FaceLinkFormula.tsx` 使用 EXIF / 参数计算两行、五列“来源 → 加权值 → 边界显示 → 限制范围 → 最终值”摘要，并标明范围内/抬至下限/压至上限/数据不全；摘要统一四舍五入为整数。公式在表格上方直接显示，问号按钮通过 `FormulaHeader.tsx` 的 Fluent Popover 打开“变量、EXIF、参数计算、差值、来源”紧凑对照表；数值为一位小数，差值方向为参数计算减 EXIF，相同来源只展示一次，不同来源合并在同一来源列中区分。Face Link 除输入外还对照 raw/low/high/final；完整代入过程默认折叠，点击“展开完整推导”再显示，避免初次打开即重复展开两套来源与公式。参数 FDSZ_RA 仍列出真实轴路径。所有舍入只用于展示，不回写共享计算器或改变边界判断；标题和图片列表仍共享 `calculateFaceTargetMetrics`，不增加请求。
- **边界系数与数值跳转**：“边界显示”列位于加权值右侧，各来源行内显示原始下限/上限系数；不再在表格下重复展示独立边界行。原始系数与乘以 AE Target 后的“限制范围”分别展示。EXIF 系数只读，点击问号可查看 `AE_TAG_FACE_LOW_BOUND / AE_TAG_FACE_HIGH_BOUND` 及一位小数值；参数系数数值本身为 Fluent Link 按钮，AE.cpp 下限 `[0][4][1].19`、上限 `[0][4][1].20` 路径放在来源对照表和按钮无障碍名称中。`jumpToFaceCwrBoundSource` 复用既有 `onSourceJump → ImagePane.handleSourceJump → param_map` 路由，传入精确 path、当前源码 token、行号及同一行 ordinal，定位并选中对应参数，避免相同数值/同一行多个参数误选。参数值非有限、字段缺失、行号无效或没有跳转能力时禁用链接；零值有效。不打开浏览器、不新增 IPC 或自定义观察器，也不改写/保存参数。
- **派生 Target 公式摘要**：`DerivedTargetFormula.tsx` 的 FLT/FBT 均使用“来源、CWV、FLT_TH/FBT_TH、FDY、最终值”五列；Normal 使用“来源、MainT + HS、NS_Prob、NS_Target、最终值”五列。原悬浮说明位置直接显示计算公式，旁边问号按钮打开来源对照表与详细代入过程；移除行及数值的悬浮预览。CWV 标明实际命中的 EXIF key，参数行 CWV/FDY 仍来自 EXIF，只有阈值来自当前 AE.cpp 草稿推导。Normal 的 EXIF 与参数两侧同时保留 BT/MT/DT 六个明细和 HS_Tar/HS_Wt 汇总，按变量名匹配，参数来源保留真实表路径和计算表达式；具体契约见下节。结果直接消费共享计算器；摘要整数、对照/详情一位小数，舍入不参与计算。沿用折叠状态，折叠时卸载摘要与弹层。
- **字体与公式样式**：摘要继续使用 `--font-family-formula` 的 CJK 等宽字体栈。常显公式单独使用 `--font-family-formula-expression`（Cascadia Code、Consolas、Sarasa Mono SC、monospace），字号 13px、字重 500、正文级文字对比度；取消原顶部横线和公式行间横线，仅保留公式组底部分隔。来源弹层采用 Fluent/Segoe UI 正文无衬线字体、13px 数值及 tabular-nums，常规字重、浅色主题表头、细行线，来源次级显示；不继承卡片的高字重或中文衬线回退。全局应用正文和图片表格不受影响，没有字体下载。
- **Back Scene 与视口约束**：Back Scene Target 使用“来源、FBT_Target、FaceProb、Normal_Target、最终值”两行摘要，直接消费 raw EXIF/参数混合结果，不引入 Face Link 钳制。共用 Popover 使用 fixed 定位、窗口边界、16px 留白、自动翻转及可覆盖锚点的位移；`autoSize: "height"` 根据真实可用空间写入高度约束，不仅按总窗口高度限制。Surface 为纵向 flex，标题和关闭按钮固定，正文 `min-height: 0`、内部 overflow-auto，上限为 `min(60dvh, 520px)`；窄窗口表格横向滚动、纵向表头 sticky。关闭按钮是弹层首个可聚焦控件，避免默认焦点落在底部详情按钮。关闭/Escape/焦点约束、定位和监听器清理由 Fluent 提供，不增加自定义全局监听器。
- **异常边界**：缺少/非有限的基数、系数或加权输入时对应最终值显示 `-`，不能拿另一条链路的边界或未钳制值冒充成功；零边界有效，颠倒上下限沿用现有 `limitNumber / limit` 的排序语义。Face 页的 FBT `Back Scene Target` 不新增本次 FLT 限制。
- **验证**：`scripts/face-link-target.test.mjs` 执行实际 TOML 公式、Face 表求值器、卡片/列表计算器、源码边界加载与草稿映射，并执行真实公式栏 JSX 的渲染逻辑；由 `npm run sync:test` 接入既有 Windows CI。Rust schema 用例仅验证资源契约，编译/行为测试由 CI 执行。本次未通过本地 Tauri 编译验收真实桌面显示。

## HS Y 卡片

HS 页的 Histogram Stretch Target 下方显示 `HS Y` 卡片。摘要从当前图片 TOML 读取 `AE_TAG_HSV6_DT_FINAL_Y`、`AE_TAG_HSV6_MT_FINAL_Y`、`AE_TAG_HSV6_BT_FINAL_Y`，按 `DT_Y / MT_Y / BT_Y` 顺序展示。Y值直方图使用固定 20% / 60% / 20% 的 Dark / Middle / Bright 区域；DT 虚线与标签位于 Dark Tone 中心，MT 虚线位于 Middle Tone 中心，BT 虚线按 EXIF 数值定位，三项数值标签在同一水平线上。纵横坐标箭头端点相对 SVG viewBox 左右各留24单位，SVG 按当前卡片宽度保持 760:250 比例缩放；标题栏折叠按钮仅收起图表 SVG 和色区值，不影响下方 BT Y 表。标题栏显示 `DR's DT%` 参数值、`DR's MT%` 的 Mid%_L/Mid%_H 两个边界值和 `DR's BT%` 的当前 BV 插值结果；DT/MT 读数随参数预览更新，字段缺失时回退200、200/850，插值结果无效时显示`-`。动态范围值以仅显示数值的紧凑单元格叠放在图表底部对应色区内：Dark 显示 Dark% 值，Middle 并列显示 Mid%_L/Mid%_H，Bright 显示 Bright-Tone Y Metering range 根据当前 BV 插值得到的结果；三个参数值均来自同一 `brightInterpolation.value` 派生显示值，表格和图表一致。Dark% 读取 `[0][3][1].102`，Mid%_L/Mid%_H 读取 `[0][3][1][34].0/.1`；前三个参数沿用编辑、源码跳转及缺失时默认值。指标虚线绘制在文字下层，文字描边背景保证标签可读。动态插值的 DR's BT% 保留在图表标题提示中。该图仅为区域示意，不代表真实像素直方图统计，也不参与 HS Target 计算。

动态范围表的 Mid%_L、Mid%_H、DR's DT% 分别读取 `[0][3][1][34].0`、`[0][3][1][34].1`、`[0][3][1].102`，缺失时显示只读默认值200、850、200。第三栏右侧仍为“BT Y 动态插值表”，包含 `Bright-Tone Y Metering range` 和 `BT Pseudo_Y`。Metering表的BV/Brightest%七列严格对应 `[0][3][1][25].0~.6` 和 `[0][3][1][26].0~.6`，保持导入顺序并保留缺项。图片BV沿用 `schema.Image.BV`，配置缺少时使用 `AE_TAG_REALBVX1000`；按数值定位相邻节点并线性插值，结果填入移至上方的动态范围表 DR's BT% / Mid%_H 格。精确命中取该点，越界取最近端点；轴不完整、图片BV无效或参与值缺失时显示 `-`。此结果为metering范围，不作为第一栏BT_Y参数值，也不再重复显示独立BV/插值摘要。

`BT Pseudo_Y` 的Clip%列轴为 `[0][3][1][31].0~.7`，BV行轴为 `[0][3][1][29].0~.2`，3×8矩阵逐行对应 `[0][3][1][32].0~.23`，各行分别为0~7、8~15、16~23。表尾保留1000基数说明和只读Pseudo Delta-Y。`hsYPseudoInterpolation` 使用 `boundsForTableAxis` 组合两轴权重，精确命中取节点、越界取最近端点，最多组合四个值；任一轴不完整、输入无效或参与角点缺失均显示 `-`，不对剩余角点重分配权重。命中的行、列和角点分别高亮。此计算只在HS Y父卡片派生一次，供Pseudo表和左侧对照表共享。

当前图片 Clip% 来自 `AE_TAG_OEV6_Final_OE`。该OE以百分比的千分位整数保存，需先 `/1000` 得到百分数，再换算为表格的1000基数：`clipAxis = OE / 1000 * 10`（等价 `OE / 100`）。例如原始OE `11189` 表示 `11.189%`，用于表格的插值轴值是 `111.89`，不是 `11.189`；表轴 `60` 才表示 `6%`。转换在图片输入处执行一次，保留完整精度，同一值驱动列/角点高亮和Pseudo Delta-Y。沿用图片数据更新与参数草稿派生，切图或改参时重新计算；OE为0仍有效，缺失或非有限时显示缺少Clip%提示及 `Pseudo Delta-Y: -`。BT Final 对照表的Final_LTM_OE左列显示OE原始整数，右列独立显示混合公式计算值。

第三栏左侧原动态范围卡片改为 `BT Y Final数值对照表`，沿用HS Dark Area主题网格，按三列显示EXIF标签、EXIF数值和参数插值。Final表横向铺满标题栏下方卡片内部宽度，顶部两角为直角贴合标题栏，底部两角为6px圆角并裁切网格。右侧 `BT Y 动态插值表` 的 Metering 与 Pseudo 两张网格也横向铺满卡片；组合表块顶部为直角、底部为6px圆角。两列卡片按CSS Grid等高时，右卡使用纵向Flex铺满高度，将 Metering 表固定在顶部、Pseudo 表推至底部，确保表格底边贴合卡片内部底边；两表之间的剩余空间成为分隔带。表格包含以下数据行与两个机制分组：

| EXIF TAG | EXIF 数值 | 参数插值 |
| --- | --- | --- |
| HSV6_BT_ORIG_Y | 图片 `AE_TAG_HSV6_BT_ORIG_Y` | 同左侧EXIF值 |
| Pseudo-high AOE机制 | 全行合并并提供问号帮助按钮 | 说明两个OE ratio的混合方式 |
| LE_OE-Ratio | 图片 `AE_TAG_OEV6_RGBMax_OE` | `-`，透明背景 |
| ltm_blend_rt | 后两列合并，显示AE.cpp `[0][3][1].97`，真实字段可编辑 | 同一个合并格，保留悬浮说明、修改和跳转 |
| LTM_OE-Ratio | 图片 `AE_TAG_OEV6_LTM_OE` | `-`，透明背景 |
| Final_LTM_OE | 图片 `AE_TAG_OEV6_Final_OE` 原始数值 | 按 `ltm_blend_rt` 和两项EXIF ratio计算，显示一位小数；两侧均取消括号百分比 |
| Pseudo Delta-Y | `AE_TAG_HSV6_BT_OECORR_Y − AE_TAG_HSV6_BT_ORIG_Y` | 右侧Pseudo_Y表的双线性插值结果 |
| HSV6_BT_OECORR_Y | 图片 `AE_TAG_HSV6_BT_OECORR_Y` | 原始BT_Y + 参数Pseudo Delta-Y |
| GreenS Delta-Y | EXIF `AE_TAG_HSV6_BT_FINAL_Y − AE_TAG_HSV6_BT_OECORR_Y` | 暂复用该行EXIF差值 |
| HSV6_BT_Final_Y | 图片 `AE_TAG_HSV6_BT_FINAL_Y` | 参数 `HSV6_BT_OECORR_Y` + 参数列GreenS Delta-Y；GreenS参数值当前等于EXIF差值 |
| Green Suppress机制 | 全行合并并提供问号帮助按钮 | 说明BT Final Y来源 |
| HSV6_BT_Final_Y | 图片 `AE_TAG_HSV6_BT_FINAL_Y` | 暂共用参数侧 `HSV6_BT_OECORR_Y` 的实时结果 |

`loadHsYSource` 读取混合权重 `[0][3][1].97` 并加入草稿投影，沿用保存和精确源码跳转。其格的HoverTooltip显示 `LTM's OE% weighting, 500 = 50%, (1000 base)` 和公式 `Final_LTM_OE=(ltm_blend_rt*LTM_OE-Ratio+(1000-ltm_blend_rt)*LE_OE-Ratio)/1000`；合并后的参数格继续支持修改，Enter/失焦提交，Escape撤销，右键跳转并选中源码数值。两个机制标题的问号使用现有 `FormulaHelpPopover`，按钮有可访问名称，正文按参考图的介绍分段显示：Pseudo-high AOE解释OE ratio如何得到deltaY并增加BT Pseudo_Y、使BTTarget减小及高光压制增强，LE/LTM两项ratio如何通过ltm_blend_rt融合；Green Suppress解释绿色场景的MT/BT亮度降低和满足条件后使用新的BT_Y、MT_Y计算target。五语言同步提供说明。

Pseudo_Y表尾换算区使用“Clip%换算”标题和 `1000 base · 60 = 6%` 基数提示，下方按两行排布：左侧为转换步骤名称，右侧为具体代入公式，结果使用品牌文字色和13px粗体。第一行 `Final_LTM_OE (EXIF) → 百分比` 对应 `当前OE / 1000 = 百分数%`，第二行 `百分比 → Clip%表格轴` 对应 `百分数 × 10 = 千分轴值`；正文公式为12px，窄列允许换行，不重复居中堆叠完整变量公式。`HsYCard` 将同一原始EXIF OE及派生clipValue传入该格，说明与实际命中及插值使用一致输入；例如9190对应9.19%和91.9。这里只说明已有EXIF插值链，不能擅自换成左表独立混合计算的Final_LTM_OE或用格式化显示值重算。

BT Final表参数插值列的ORIG_Y、Final_LTM_OE、Pseudo Delta-Y、OECORR_Y、GreenS Delta-Y、Final_Y结果格统一使用透明背景和粗体，沿用既有边线；两项Ratio的 `-` 格继续透明。`parameterCorrectedText` 从原始BT_Y与共享参数Pseudo Delta-Y求和并显示一位小数。GreenS Delta-Y EXIF行计算为 `BT_FINAL_Y − BT_OECORR_Y`，参数列暂时复用同一个EXIF差值；Final_Y参数值为参数OECORR_Y + 参数列GreenS Delta-Y。修改参与Pseudo插值的参数时，焦点内预览、提交和Escape撤销均沿父卡计算源更新。OECORR_Y、GreenS Delta-Y任一必要输入缺失时，Final_Y参数列显示 `-`，不能回退为OECORR_Y结果。

缺少公式所需输入时显示 `-`，0值有效。所有参与表格计算产生的展示结果保留一位小数，包括DR's BT% Metering插值、Pseudo Delta-Y、EXIF侧 OECORR_Y−ORIG_Y差值、参数侧Pseudo Delta-Y、ORIG_Y+Pseudo Delta-Y和Final_LTM_OE（如6063.976显示6064.0、9190.938显示9190.9）。直接读取的OE、ORIG_Y、OECORR_Y、ratio及参数原值继续显示源精度。所有计算使用未舍入原值。下方两卡在大于780px容器中横排、否则纵排。

HS Y中的表格统一复用HS Dark Area的 `hsDarkAreaGridStyle`、绿色列头、行头、细网格边线、命中数据色及 `HsWeightEditableCell`。`HsYParameterCell` 仅使具有真实 `FieldEntry` 的路径参数可编辑，包括动态范围三项、Metering两行、Pseudo的行列轴和3×8矩阵。输入时通过 `updateHsYSourceField` 映射单个字段以预览插值和对照值，编辑框继续消费提交前原始token，避免预览值覆盖Escape恢复基准。Enter/失焦提交到现有源码草稿；Escape恢复，右键先提交有效输入再按 `field.path + sourceJumpDetails` 的行号、值、同行ordinal执行 `onSourceJump`，跳转既有参数映射并选中精确token。缺失字段的默认显示、EXIF值和计算结果不可编辑、不能伪造路径。

`loadHsYSource`、`previewHsYSourceFromDraft` 及 `mapHsYSourceFields` 共享同一组字段映射，已提交草稿、参数重解析和切换文件继续沿用现有HS快照身份隔离。HS Y标题栏复用 `FaceTableSaveButton` 和 `onSaveSourceDraft` 保存入口；修改状态包含焦点内预览，点击保存时先由失焦提交。表格使用可收缩CSS网格，不新增水平滚动条、IPC、持久化配置或观察器。

## Normal Target 的 HS 数据与图片列表联动

Face / Face_FLT 页的 Normal Target 使用 `readNormalTargetFormulaSource` 读取 EXIF，使用 `calculateParameterNormalTargetFormula` 计算参数结果；卡片和 `loadFaceLinkTargetCalculator` 共用这两个入口。

| 变量 | EXIF 来源 | 参数计算来源 |
| --- | --- | --- |
| `HS_BT_Tar` | `AE_TAG_HSV6_BT_TARGET` | HS Bright Area：BV 轴 `[0][3][1][25]`、EVD 轴 `[0][3][1][27]`、矩阵 `[0][3][1][28]` 双线性插值为 THD；`CWV × THD / AE_TAG_HSV6_BT_Final_Y` |
| `HS_MT_Tar` | `AE_TAG_HSV6_MT_TARGET` | HS Middle Area：BV 轴 `[0][3][1][33]`、CORR_B2M 轴 `[0][3][1][35]`、矩阵 `[0][3][1][36]` 双线性插值为 THD；`CWV × THD / AE_TAG_HSV6_MT_Final_Y` |
| `HS_DT_Tar` | `AE_TAG_HSV6_DT_TARGET` | HS Dark Area：BV 轴 `[0][3][1][37]`、B2D 轴 `[0][3][1][38]`、矩阵 `[0][3][1][39]` 双线性插值为 THD；`CWV × THD / AE_TAG_HSV6_DT_Final_Y` |
| `HS_BT_Wt / HS_MT_Wt / HS_DT_Wt` | `AE_TAG_HSV6_BT_WET / AE_TAG_HSV6_MT_WET / AE_TAG_HSV6_DT_WET` | HS Weight 的 BV/B2D/Mid 三线性插值；轴路径 `[0][3][1][40..42]`、值路径 `[0][3][1][43]`，通道顺序为 MainT、DT、MT、BT，须按通道名映射 |
| `HS_Tar` | `AE_TAG_HSV6_HS_TARGET` | 三个区域 Target 按各自插值权重求加权平均 |
| `HS_Wt` | `AE_TAG_HSV6_HS_WET` | 三个区域插值权重之和 |

以上 HS 的 CWV 来自图片 `AE_TAG_CWV`，缺少时沿用 MainT 的 CWV 来源；Area 轴沿用 HS 页的 `HS_BRIGHT_EVD_KEY / HS_MIDDLE_CORR_B2M_KEY / AE_TAG_DRV6_B2D`，不能替换为数值相似的其他 EXIF 字段。

```text
HS_Wt = HS_BT_Wt + HS_MT_Wt + HS_DT_Wt
HS_Tar = (HS_BT_Tar × HS_BT_Wt + HS_MT_Tar × HS_MT_Wt + HS_DT_Tar × HS_DT_Wt) / HS_Wt
Cal_mt+hs_tar = (MainT_Tar × MainT_Wt + HS_Tar × HS_Wt) / (MainT_Wt + HS_Wt)
Cal_final_tar = Cal_mt+hs_tar × (1024 − NS_Prob) / 1024 + NS_Target × NS_Prob / 1024
```

- **EXIF 与参数隔离**：EXIF 优先消费有效的两个 HS 汇总标签，六个原始明细用于对照，不与汇总重复计权。旧图片缺少有效汇总标签时，对缺失项由三项原始明细计算回退值，来源列显示推导公式。参数侧始终由当前 HS 表插值计算汇总，不能拿 EXIF 汇总替代修改后的参数结果。
- **草稿预览**：`previewHsWeightSourceFromDraft / previewHsAreaSourceFromDraft` 按已有 `FieldEntry` 的 path、line、index 和行内 token 次序覆盖数字，生成不可变派生快照。投影同时覆盖轴和值，无改动时复用原快照，变化映射只在本次调用中存在；HS 与 Normal 使用相同投影。结构变动后以现有草稿解析/重载链路更新坐标，不把旧坐标当作新源码坐标。
- **编辑期间保持挂载**：HS 的来源身份使用原参数文件 `sourceBasePath + HS`，临时文件路径或草稿版本更新时继续投影已有快照，后台重解析完成再替换字段数据。切换原文件会失效旧身份；原加载effect的取消机制仍隔离过期结果。已有Weight快照时不插入loading占位，避免编辑期间纵向布局跳动。BV分组key只使用稳定的行索引，不含可编辑数值；Weight布局观察器只随列数变化重建，普通数值预览由既有观察器响应尺寸变化，不反复解绑/注册。
- **HS Weight 保存**：标题右侧通过 `FaceTableSaveButton` 复用当前AE.cpp草稿保存入口，位于源码跳转和折叠按钮之前。`hsWeightHasUnsavedChanges` 对比BV/B2D/Mid轴与四通道权重的当前预览值、已提交草稿及已保存快照；合法聚焦预览即可启用按钮，点击时先失焦提交，再保存最新源码草稿。未修改/保存中禁用，修改显示星号，失败保留修改并支持重试，成功更新保存快照后恢复禁用。本卡片的修改标记只检查Weight字段，保存动作沿用整份源码草稿的边界，也会保存该文件其他已提交修改。
- **NS 编辑与保存**：NS同样使用 `sourceBasePath + NS` 作为逻辑来源，Probability、NorT、BT、DT在临时稿重解析时保留输入控件；已有数据时不插入loading占位。同卡片只保留一个当前单元格预览，后台快照到达时重新应用未提交值，提交/恢复原值后清除，原文件切换导致source失效时释放，避免连续编辑被前一次解析覆盖。Probability、NorT、BT标题增加共享保存按钮，`nsTableHasUnsavedChanges` 检查两条概率曲线、BV/THD表、EVD区间/百分比定义、平坦区参数及概率曲线的预览与草稿。支持聚焦时直接保存、失败重试和成功后清除修改标记；NorT与BT共用BV/flat_thd/NS_Flat_Prob，改动共享字段会使两个相关卡片都显示修改。NorT的两个EVD百分比定义必须全部保留在source.fields，支持同一行第二个token定位。保存仍写整份当前源码草稿，实际写入/编码处理复用原入口。
- **NS NorT/BT 的记录值与混合值**：Night Scene Target 的 `NS_OE_THD: recorded → calculated` 左值严格读取图片 `AE_TAG_NS_NORMAL_FINAL_THD`，`NS_BT_THD` 左值严格读取 `AE_TAG_NS_BT_FINAL_THD`，保留整数格式；缺失显示 `-`，不使用别名或插值值替代。右值为当前参数混合结果，显示一位小数。下方 Area 标题后的第二栏默认仅显示BV/NS_EVD及图片THD→当前计算THD，右侧问号点击后显示完整公式推导；表格折叠时仍保留此栏。基础 NorT/BT THD 分别取 `[0][3][1][56]` / `[0][3][1][55]`，按图片 BV 在共同轴 `[0][3][1][54]` 上插值；`FlatTHD` 共用 `[0][3][1].26`。`Pflat` 由图片 `AE_TAG_NS_EVD` 在 `.34/.35/.36/.37` 曲线上插值，`Psky` 由图片 BV 在 `.43/.44/.45/.46` 曲线上插值，概率原值均以1024为满量程。
  - NorT：`NS_OE_THD = NS_Normal_THD − (NS_Normal_THD − NS_Flat_THD) × Pflat / 1024`。
  - BT第一步：`NS_BrightTone_THD' = NS_BrightTone_THD − (NS_BrightTone_THD − NS_Flat_THD) × Pflat / 1024`。
  - BT第二步：`NS_BT_THD = NS_BrightTone_THD' − (NS_BrightTone_THD' − NS_Flat_THD) × Psky / 1024`。第二步必须消费第一步的完整精度结果；曲线无效或所需输入缺失时不可用，不补成零概率。`calculateNsAreaComputation` 供 Area、Night Scene Target、Normal 参数及目录应用共用，上方底部 THD 仍显示最终计算值的取整结果，Target计算不使用这个显示整数。
- **NS 问号公式推导**：两张Area的问号位于THD对照值右侧，`nsNorTOeReadoutStyle.alignItems=center` 使图标与同排文字垂直居中。复用 `FormulaHeader.tsx` 的 `FormulaHelpPopover`，与Face Target的来源问号保持同一点击浮层交互，独立管理开关。默认关闭、悬停不触发、打开才挂载内容；支持Enter、Escape、关闭按钮和点外部关闭。打开后的 `NsAreaFormulaDetails.tsx` 采用简短公式＋数据表：先说明FlatTHD/Pflat/Psky及加权混合公式，再按EXIF/参数计算/差值列出插值、概率和最终值，接着用“步骤/数值代入/最终值”三列展示NorT三步、BT五步；无对应EXIF中间值时显示“-”，不伪造数据。数值摘要保留一位小数、概率为百分比，代入表达式最多六位小数；负增量用减法显示。完整节点、横纵差值、比例、乘积、源码路径与最终EXIF差值保留在“展开完整推导与参数来源”中，默认折叠，NorT四组/BT六组推导逻辑不变。两种展示均消费原 `calculateNsAreaComputation` 完整精度值，格式化不回写计算；编辑参数/切图后再次打开读取当前值。五语言文案一致，窄浮层表格允许换行，无纵向表格边线；既有Face来源对照继续保留。
- **NS 与Face表格配色**：`nsCardPalette` 统一维护NS页语义色，主卡标题使用项目 `--colorNeutralBackground2`，嵌套卡/表格标题保留Face的20%品牌背景混合；字段标签和BV/EVD/CDF轴值使用Face的 `--hs-weight-bv-bg / --hs-weight-cell-fg`。普通数值恢复 `--colorNeutralBackground1 / --colorNeutralForeground1`，仅参与当前插值的概率/THD单元格使用Face相同24%品牌背景混合与加粗文字；命中轴仍保留绿色，仅改变字色和字重。结果、命中和聚焦文字使用70%的 `--colorBrandForeground2` 与正文前景色混合，兼顾绿色轴底和浅紫命中底上的可读性。焦点为2px品牌强调色 `nsCardPalette.accentForeground` 内描边，不把聚焦当作插值命中；外框使用Stroke1、内部单线使用Stroke2。NS专属主/子标题样式只接到NS组件，其他页面配色及曲线、缺失/Max状态语义保留；Probability零间距和三组四行布局保持原契约。
  - NorT/BT的BV轴控件使用 `variant="axis"`，THD行继续使用curve；`NsProbabilityTableValueCell.axisHeader/active` 区分轴与数据状态。BV/CDF/Flat/Sky概率表通过 `nsProbabilityTableActiveIndexes` 复用原 `locateLinearInterpolationIndexes`：内部值命中两端、精确节点或区间外命中单端，无效当前值/曲线不标命中。BV/CDF分别用图片BV/CDF，Flat用NS_EVD，Sky用BV；参数预览后重新派生高亮，不修改概率计算、原始参数或EXIF。
  - BV&CDF参数插值表中的八个参数数值格设置 `plainBackground`，普通、命中及聚焦时都为transparent，取消轴数字绿色底和概率数字命中底；表头/静态标签仍使用原语义背景，命中仅保留字重/文字色和聚焦描边。NorT/BT下方的EVD、Flat概率、Sky概率与Skysup参数值则使用 `plainValue` 或 `nsPlainParameterCellStyle`，同时取消底色并继承默认文字色，命中/聚焦不能重新染色，保留原焦点描边。Flat THD/Metering、BV/THD大表及DT仍使用各自配色。
- **NS Probability 公式栏**：沿用NorT/BT摘要栏，左侧保留图片BV/CDF，右侧为 `NS Prob: EXIF值 -> 参数计算值` 和水平居中的问号。左值读取图片 `AE_TAG_NS_PROB`，右值为当前参数曲线的BV插值概率乘以CDF插值概率再除以1024，编辑预览/撤销/提交不改变EXIF左值。`NsProbabilityFormulaDetails.tsx` 复用同一个点击式 `FormulaHelpPopover`，默认关闭，打开后以简短公式、EXIF/参数计算/差值对照表和三步代入表展示BV插值、CDF插值、最终合成；复用 `probabilityTrace` 解释端点/区间插值。BV曲线字段为 `.38/.40/.39/.41`，CDF横轴为 `[0][3][1][12].0/.1`、纵轴为 `[0][3][1][13].0/.1`；图片两项概率分别读取 `AE_TAG_NS_STS_BVPROB / AE_TAG_NS_STS_CDFPROB`。摘要右值及详情一位小数仅用于显示，计算仍使用完整精度，缺失值显示“-”。
- **NS NorT/BT 共享预览**：`previewNsNorTSourceFromDraft` 将已提交草稿和聚焦单元格投影到两份 Area 来源，按原文件身份隔离。共享BV、FlatTHD或Pflat预览会同步重算两个分支，BT独有THD或天空概率只影响BT；提交后在重解析前即可得到新值。聚焦预览仅改变计算数值，保留字段的已提交文本供Escape恢复，提交草稿才更新字段文本；不回写图片EXIF。BT的 `flatProb` 和 `skyProb` 分别保留真实曲线及字段坐标，天空概率编辑、跳转、修改标记和保存仍定位 `.43` 至 `.46`。
- **NS Probability 参数表与三卡布局**：在BV Prob图左侧新增 `BV&CDF参数插值表` 卡片，标题通过 `ns_probability.parameters_title` 提供五语言文案。两张 `NsProbabilityInterpolationTable` 上下排列，各为四行：BV Prob/CDF Prob标题、Interval与BV_L/BV_H或CDF_L/CDF_H、BV或CDF与x0/x1、Prob与y0/y1。BV按 `.38/.40/.39/.41`、CDF按 `[0][3][1][12].0/.1` 和 `[0][3][1][13].0/.1` 绑定原字段，输入保留原 `curveId.fieldId.path` 无障碍名称及原始field.value，复用 `NsProbabilityTableValueCell` 处理预览、提交、Escape、保存和源码跳转；回调携带curveId，跳转标签为 `NS.Probability.bv/cdf.fieldId`，不能混用两条曲线。数据缺失时不可编辑/跳转。两张图设置 `showTitle=false / showEditor=false / fitContainer`，图内不重复标题、不保留右上角输入表，坐标轴、横轴名称、端点与当前值继续显示。
  - `nsProbabilityBodyStyle` 作为命名容器，宽度大于740px时三卡横排且等高，参数卡内两表纵排；不大于740px时参数卡占首行、两表横排，两张图占次行；不大于440px时三卡及两表均纵排。容器查询按本卡片可用宽度响应，不依赖整个窗口宽度，不固定SVG缩放。BV/CDF曲线通过 `axisAlignmentRef` 复用已有图体ResizeObserver，测量左侧CDF表最后一个数值格的bottom，以该屏幕高度作为两图横轴基线；两表容器底部保留30px刻度空间。NorT/BT两图用同一机制对齐各自参数表最后一个数值格。目标表必须位于图体左侧且相对高度至少64px，viewport的minHeight取220px与目标高度+32px中的较大值；Area分割面板height=auto，按内容和刻度空间自然撑开，不再因原height-30px限制而退回错误轴线位置。参数表在上方而非左侧的换行布局恢复图体自身32px底边距。观察图体与表格容器，测量变化才更新状态，折叠时两实例随卸载disconnect；不新增轮询或全局状态。
  - 第三栏外层padding和三卡grid gap均为0，使用 `nsProbabilityEmbeddedCardStyle` 取消子卡自身圆角/阴影/外框，使三个区域贴合父卡片边界；横排只在后两卡左侧画单条分隔线，换行时改为对应顶部/左侧分隔，纵排只保留顶部线。分隔线由容器查询CSS控制，子卡inline style不能设置border shorthand覆盖它。参数表内部顶部/左右留10px，底部30px用于相邻图横轴刻度，表间距10px；NorT/BT/DT仍使用原独立卡片样式，不受此次边框规则影响。
- **四张概率图当前点联合标注**：BV Prob、CDF Prob、NS_Flat_Prob、NS_SKY_BV_Prob统一调用展示辅助函数 `layoutNsProbabilityPointLabel`。移除横轴下单独的当前输入文字；当前点上方空间能容纳时，以12px等宽字两行显示 `BV:801` 在 `P:497.1` 上方，实际横轴名分别为BV/CDF/NS_EVD/BV，行内通过共享tspan坐标对齐冒号和数值。上方不足42px、标签宽度不够或碰到端点/编辑表时改为 `BV,P:801,497.1` 的单行，尝试当前点上方或侧边位置，约束在SVG内。概率使用原始满量程数值的一位小数；百分比继续保留在Area标题结果中。辅助函数只排版，不改变插值/计算精度；标注使用NS可读品牌色，输入编辑、切图和尺寸变更后重新定位，所有曲线仍共用原计算入口。
- **NS NorT/BT 概率图布局**：这两张 Area 中的 `NsProbabilityCurveChart` 设置 `showTitle={false}` / `fitContainer` / `showEditor={false}`，仅卡片标题保留 `NS_Flat_Prob` / `NS_SKY_BV_Prob`，SVG不重复绘制名称，右上角参数表已移除；参数统一在左侧表格编辑。仍保留坐标轴、刻度、曲线及当前值，绘图区使用标题下方完整宽高，最小图体高度220px。解除共享图表的620px宽度限制，纵轴仅保留顶部箭头及底部刻度/当前值所需留白；隐藏图内编辑器时不再为其预留概率标注避让区域。`ResizeObserver` 仅观察本图viewport，尺寸实际变化才更新viewBox，卸载时断开。坐标按实际像素重排，当前值约束在视口内，相邻端点刻度过近时错行；图中文字不随整个固定viewBox缩放。BV/CDF Probability图也使用同样的绘图区适配，参数移至独立卡片，概率计算不变。
- **NS BT 参数表排布与编辑**：复用NorT的四行共享网格、细圆角外框和统一表头，三组从左至右为Flat THD/Metering、NS flat Prob、NS SKY BV Prob。左组依次为 `NS Flat THD`、`Flat THD / 数值`、`NS BT Y Metering%`、`Pcnt% / 数值`，原 `1000base,20=highest 2%` 说明行已移除。中组复用 `NsFlatProbabilityTable` 的标题、Interval/EVD_L/EVD_H、EVD/x0/x1、Prob/y0/y1四行；直接使用BT已有的共享 `flatProb`，字段 `.34/.36/.35/.37`，不复制参数或改用天空曲线。其预览/撤销/提交同时影响NorT与BT的平坦混合，右键标签以 `NS.BT.NS_Flat_Prob` 为前缀并定位真实字段。中组设置 `lastGroup=false`，仅由该组绘制通往右组的一条分隔线。
  - 右组原 `NS Skysup en` 标题改为 `NS SKY BV Prob`，删除原中间重复标题行；第二行保留 `ns_skysup_en / [0][3][1].42原文`，标签横跨前两列、值位于第三列，第三/四行为 `bv / x0 / x1` 与 `prob / y0 / y1`。外层保留带名称的table，`NsSkyBvTable` 作为最后两行的rowgroup，共享父网格行高。通过 `NsProbabilityTableValueCell` 编辑独立天空曲线 `.43/.45/.44/.46`，实时预览更新右侧曲线、概率、混合结果及Target；Enter/失焦写入草稿，Escape撤销，重解析保持最新值。
  - `.42`仍支持单个数值、布尔、宏标识符或带引号字符串编辑，原文保留且无title悬停提示；`replaceNsSkySuppressionValue` 定位源码token后替换并保留逗号/注释，拒绝分隔符、换行或表达式。其预览/草稿修改计入BT保存状态，保存前失焦提交；`skySuppressionField`与数字字段分开保存，仅当该值为数字时由 `nsNumericSourceFields` 合并进数字token序列，避免相邻数值错位。该标量不改变既有两阶段混合算法。原 `.26` / `.27`、BV/THD表及所有导入值继续支持编辑和源码跳转；缺失字段只读。
- **NS EVD define 数据来源**：NorT表中Darkest下方的Pcnt%数值严格读取 `[0][3][1].33`，Brightest下方严格读取 `[0][3][1].32`。两列分别保存对应标量 `FieldEntry`，显示、草稿预览/提交、修改标记、保存与右键跳转使用同一个字段；不能按路径数字顺序互换列，也不能使用旧 `.5/.6` 或 `.23` 替代。缺失字段显示空白、不可编辑，不从另一列复制值。测试使用不同数值验证左右列，避免两边均为120时掩盖错误。
- **NS NorT 三组参数表**：Flat THD/Metering、NS EVD define、NS flat Prob从左到右并列，共用父网格的四条行轨道，行高为 `repeat(4, minmax(28px, auto))`；各组及左侧两张参数表通过CSS `subgrid` 继承行高，窄列文字换行时整行一起增高。左侧两表之间与EVD内原10px间隔移除，三组每行的上下边界严格一致，禁止再次分别设固定高度或独立分配行高。外框使用单层1px `--colorNeutralStroke1` 与6px圆角，组间仅由前一组绘制右边线，最右列/最底行不重复画边线；标题共用 `nsNorTGroupedTitleStyle` 的语义背景，数值边框共用 `nsNorTGroupedValueCellFrameStyle`，保留原内嵌焦点样式。EVD三列等宽，Darkest/Brightest值之间保留竖线；末行拆成1:2的Tips/说明，Tips与上方Pcnt%同宽同底色，说明为 `1000 base,300=30%`、背景透明且文字色继承。`NsFlatProbabilityTable` 按标题、`Interval / EVD_L / EVD_H`、`EVD / x0 / x1`、`Prob / y0 / y1` 排列；四个数值通过 `NsProbabilityTableValueCell` 编辑当前 `flatProb`，路径依次为 `.34/.36/.35/.37`，预览/撤销/提交实时联动右侧曲线及NorT/BT共享平坦概率，不写死示例数字或显示时舍入后的值。NorT与BT参数/曲线面板均默认65%/35%，参数侧最小60%，保持三组表头可读；内部三列允许收缩和换行，沿用各自原分割比例保存key。上方Normal/BrightTone THD表通过整体overflow clipping绘制6px顶部左右圆角，单元格网格不变。数字编辑始终将原field.value传给输入框，防止以格式化显示值覆盖源参数精度。
- **NS 参数单元格右键**：所有从AE.cpp路径读取的数值单元格都应右键定位相应字段，包括左侧可编辑表格、Skysup原始字符串及独立Probability图内参数。新增概率表复用 `EditableNumberTableCell`，右键前提交有效编辑，再按对应 `FieldEntry.path` 和当前源码token发出跳转；数字携带行内ordinal，原始文本定位当前token的byte列。缺少字段、有效行号或跳转回调时不生成跳转处理器，不用相邻字段代替。静态说明、表头和图片EXIF不绑定参数路径；两张Area概率图右上角旧表不再提供重复编辑入口。
- **NS Metering 标题背景**：NorT 的 `NS Normal Y Metering%` 与 BT 的 `NS BT Y Metering%` 标题单元格通过 `NsNorTParamTable.transparentTitle` 设置 `background: transparent`，保留原文字、边框和共享行高。该选项只在这两个标题的共享调用点启用。
- **NS DT Target 联动**：`calculateNsTargetTerm` 供 Night Scene Target、Normal 参数计算及目录应用共用。DT 的计算 THD 与限幅下界均来自当前参数 `[0][3][1].30`，上界来自 `[0][3][1].31`；CWV 与 `NS_LOWBND_Y / AE_TAG_NS_DT_Y` 继续取图片记录。公式为 `raw = CWV × parameterTHD / recordedY`，`DT = clamp(raw, parameterTHD, parameterLimit)`；限幅沿用端点反向归一化，Y 缺失/非正或参数范围缺失时结果不可用，不回退到 EXIF 旧 THD。比如 CWV=432、Y=68、THD=160、Limit=280 时 DT=280；THD 改为16后，raw=101.6470588…，DT 显示101.6，范围显示[16.0,280.0]，中间计算不舍入。
- **NS DT 预览与来源边界**：DT Area 通过 `onBoundsChange` 将当前 THD/Limit 预览传回父级，Night Scene 的 DT 结果/THD/范围与最大分支实时更新；`previewNsDtSourceFromDraft` 复用字段坐标投影，提交后无需等待重解析才读到新参数，旧 parser 快照仍保留聚焦预览。预览按实际来源快照引用隔离，切换原文件不复用旧值。输入时不回写 EXIF，DT 标题内记录的原 target 及 DT Area左侧“图片EXIF”保持原值；列表依旧在原应用当前/全部入口更新 `Normal_new`，`Normal_old` 不变。NS 总值为三个分支最大值，DT 降至101.6时若 BT=349.9，NS 总值仍为349.9。DarkY Metering% 不包含可重建亮度分布的数据，编辑该百分比不伪造新的 recordedY。
- **NS DT 摘要与计量示意图**：摘要左侧为 `图片EXIF: THD … / Limit …`，右侧为 `参数: THD … / Limit …`，两侧共用13px、600字重、等宽字体和品牌前景色；参数数值读取当前源码/预览，不截断或写死示例值。DT分割面板覆盖组件默认100%高度为内容自适应。`NsDtLowBndChart` 的示意图外框顶部对齐左表 `NS DarkY Metering%` 标题格顶部，底部对齐末表Limit数值格（例如280）底部，图框上下几何边界误差不超过1px；图表在 `NS Y Metering%` 卡片内部左右各留12px，不横跨分隔条贴向左表。坐标轴、绿区、括号和百分比在外框内留白绘制。首张DarkY表通过roundedTop绘制顶部两角，末张Limit表通过roundedBottom绘制Up Limit左下/数值格右下圆角，内侧5px、外侧6px；编辑控件继续裁切到原表框内。分段Bezier按绘图区比例生成，峰谷拼接保持相同切线，拖动分割条时不回折。复用单个 `ResizeObserver` 观察图体、表格栈及三张表，仅尺寸或相对位置变化时更新，折叠卸载时disconnect；渐变ID使用 `useId`，绿区/标记随语义主题令牌显示。曲线仍是计量示意，不由百分比伪造图片亮度分布，也不参与Target计算。
- **NS DT 表格居中与Dark Y标注**：左侧三张参数表作为整体在 `NS_LOWBND_THD` 标题下的内容区垂直居中，`nsDtTableStackStyle` 使用flex扩展和 `justifyContent: center`。右图读取首张表标题格和末张表数值格的实际纵向位置，以右侧内容区为参照绝对定位SVG；横向使用卡片自身宽度减去24px及固定12px左内边距，不使用左表right计算负偏移。SVG不参与内容高度计算，避免反向撑高表格形成布局反馈。右侧Panel及卡片沿用 `overflow: hidden`，完整SVG与图框均须位于右卡片内容区内；分隔条保留原8px拖动区，示意图不拦截指针事件。百分比括号从纵轴延伸至绿色区域右边界，覆盖内部Dark Y标记线，百分比文字在该跨度内居中。`Dark Y …` 的数值单独读取当前图片 `AE_TAG_NS_DT_Y`，通过 `imageYValue → imageY` 传给示意图，位于绿色区域右边界外侧，避免边界穿过数值或最窄面板与 `Pixels #` 重叠；零值保留、缺失/无效显示“-”，不使用 `NS_LOWBND_Y` 别名、参数百分比或阈值替代。该展示不改变既有Target的Y读取与计算规则，不新增IPC或观察器实例。
- **数值编辑撤销**：共享 `EditableNumberTableCell` 在 Escape 时恢复原值/预览，并跳过该次 blur 提交，避免被取消的输入再次写入草稿；普通 Enter、失焦提交和源码跳转仍沿用原流程。不完整数字不能当作零或合法数值前缀参与 DT 计算。
- **图片列表**：批量字段请求包含两个 HS 汇总 EXIF 标签。`Normal_old` 是 EXIF 链路最终结果，`Normal_new` 是当前已应用参数的最终结果；通过既有 `normalCwr → imageTableFormulaAlias` 提供给列显示、差值及用户公式。修改草稿后，卡片预览随草稿更新；列表依照现有“应用当前 / 应用全部”提交的参数快照更新，保留单张应用及撤销范围。MainT 的 CWV 和 HS 的 CWV 回退规则与卡片一致，不借用 Face 专用 CWV 回退链路。
- **数值边界**：中间插值及加权不调用三位小数输入格式化，也不将缺失项变为零。非零权重对应的 Target 缺失、权重缺失或为负、NS 概率不在 `0..1024` 时结果不可用；零权重支路允许 Target 缺失。`NS_Prob=0/1024` 时只要求实际参与的支路有效。HS 页的 Target 汇总也复用同一加权检查。
- **自动化验证**：`scripts/face-link-target.test.mjs` 新增10项用例，执行实际 HS 路径加载、双线性/三线性插值、三个 Area 与 Weight 草稿修改、轴修改、同一行多 token、汇总 EXIF 优先/缺失兼容、零/缺失边界、列表两个别名以及公式来源 JSX；不需要 Tauri 运行时。用例中的 MainT/NS/Face 加载为隔离夹具，不代表真实图片或桌面应用已验收。

本轮在 Node `22.16.0` 执行 `sync:test` 对应六个脚本共131项通过，`npm run typecheck` 通过；未进行 Tauri 桌面切图、应用当前/全部或撤销的人工验收。建议在 Windows 产物中依次编辑三张 Area 表和 HS Weight，确认卡片的六个明细及聚合随之变化，再应用并核对 `Normal_new` 与卡片参数行最终值的整数显示一致，`Normal_old` 保持不变。

### Back Scene / Face Link 的 Normal 来源接线

两个下游卡片及图片列表的 `loadFaceLinkTargetCalculator` 必须消费 Normal Target 卡片的对应链路最终值。`FaceTargetInputs` 强制区分 `exifNormalTarget` 和 `parameterNormalTarget`，不再接受两条链路共享的单个 `normalTarget`：

| 下游链路 | Normal_Target 来源 | 来源对照表标记 |
| --- | --- | --- |
| EXIF | `calculateNormalTargetFormula(...).finalTarget`，即 Normal 卡片 EXIF 行的 `Cal_final_tar` | `Normal Target · Cal_final_tar(EXIF)` |
| 参数计算 | `calculateParameterNormalTargetFormula(...).finalTarget`，即 Normal 卡片参数行的 `Cal_final_tar` | `Normal Target · Cal_final_tar(AE.cpp)` |

```text
BackScene_EXIF = (FBT_EXIF × FaceProb_EXIF + Normal_EXIF × (1024 − FaceProb_EXIF)) / 1024
BackScene_new  = (FBT_new  × FaceProb_new  + Normal_new  × (1024 − FaceProb_new))  / 1024
FaceLink_raw_EXIF = (FLT_EXIF × FDSZ_RA_EXIF + Normal_EXIF × (1024 − FDSZ_RA_EXIF)) / 1024
FaceLink_raw_new  = (FLT_new  × FDSZ_RA_new  + Normal_new  × (1024 − FDSZ_RA_new))  / 1024
FaceLink_final = limit(FaceLink_raw, low, high)  // 每条链路使用自己的边界
```

此前下游两侧都直接读取 `AE_TAG_FACE_20_NORMAL_TARGET`，导致 Normal 卡片显示814/809，但 Back Scene 两行仍同为814；列表也未将新的 Normal 结果继续送入 BackTar/FLinkTar。现由 FaceTabContent 先计算 Normal 两个最终值，再传给共享计算器、摘要行、公式代入及来源对照。这里不再用该记录标量替代 Normal 卡片最终值；参数 Normal 缺失时不借用 EXIF 结果，EXIF Normal 无法推导时也不借用参数结果。计算沿用未舍入的浮点值，卡片及列表展示时才取整。

图片列表应用当前/全部时，同一参数快照的 `Normal_new` 会继续影响 `BackTar_new / FLinkTar_new` 及既有差值/AEGain。只改参数不会改变三个 `_old` 结果；Face Link 若已被上下限钳制，raw 可变化而 final 保持边界值，这是正常行为。该接线不改变权重来源开关、上下限来源或应用范围。

本次新增5项回归，执行真实 `FaceTabContent` 的 Normal 声明及共享计算器调用，再验证实际 JSX 传参、Back Scene 摘要/代入和 Face Link 来源/钳制；另验证缺失值隔离、HS 编辑经目录计算器传递至三个 `_new` 别名。Node `22.16.0` 专项44项、`sync:test` 对应六脚本136项及 `npm run typecheck` 通过。未运行本地 Tauri 编译，真实桌面切图、应用/撤销和截图仍待 Windows 产物验收。

## NS 参数页面的配色原则

适用于 `src/views/mtk/isp6s/ImagePane/ChartMapMode.tsx` 的NS卡片和参数表，配色统一从 `nsCardPalette` 引用现有Fluent与Face表格语义变量。

| 准则 | 当前实现 | 验收条件 |
| --- | --- | --- |
| 颜色表达数据角色 | 紫色标题形成模块层级，绿色为轴/标签，中性底为普通数值，浅紫表示当前插值命中；指定参数格采用透明/默认字色例外 | 普通数值不能整表铺紫；BV/CDF参数格透明，EVD/Flat/Sky/Skysup参数格额外继承默认字色，不恢复命中底色 |
| 强调随状态变化 | 插值命中用浅紫/品牌字色及700字重；正在编辑使用独立2px内描边 | 切换图片与编辑轴点后命中更新；无有效输入时清空高亮，聚焦不制造假命中 |
| 信息优先级可辨 | 正文和普通数据使用正文前景色，结果和当前输入用品牌强调，公式保持中性背景 | 标题、字段、数值和公式可在不依赖大面积彩底时识别 |
| 主题一致与可读 | 颜色全部引用语义令牌；品牌文字混合正文前景色增强深色可读性 | 深浅主题小字对比度≥4.5:1，焦点相对单元格底色≥3:1；需按浏览器实际颜色验证 |
| 边界轻量且连续 | 外框Stroke1、内部Stroke2单边分隔，无额外厚描边/阴影；原对齐布局保留 | 行列边界不叠加，聚焦不撑开尺寸，Probability边界零padding/gap |
| 状态色专用且有文字 | 缺失告警保留红色与Missing说明；Max保留原状态徽标，普通数据不借用告警色 | 缺失与零值不能混淆；状态同时具有文字提示，命中同时具有字重区别 |

## 性能约束

切图 EXIF 显示由 `useSelectedImageToml.ts` 管理：同一目录、entries、元数据代次和 workspace 中保留上一份完整快照，新图片读取完成后原位替换，不先提交空 `{}`；读取失败、无选中图片或数据集身份变化时显示为空。读取期间 `ImagePane` 设置 `aria-busy`，不会插入 loading 行或卸载卡片。显示更新允许 React 对数据差异进行协调，不阻止必要的计算与数据渲染。

点击处理器与显示 effect 共享当前进行中的 TOML 请求，不新增完成结果缓存；迟到结果由 effect 清理和现有 store 选择代次分别隔离。HS 区域阈值、HS 权重与 NS Probability 子卡回传结果须同时匹配参数源码身份和当前 EXIF 对象，避免新图片套用旧图片结果。

2026-12-16 前端浏览器组件检查使用真实 ChartMapMode、模拟参数和 200ms 元数据 IPC：HS 123 个、NS 39 个 section/input 节点保留实例，连续观测空 EXIF 帧为 0、切图新增参数源码读取为 0、焦点保留；并非 WebView2 桌面性能测量。证据：[检查数据](../engineering/evidence/IMAGE_SWITCH_COMPONENT_CHECK.json)、[HS](../engineering/evidence/IMAGE_SWITCH_HS.png)、[NS](../engineering/evidence/IMAGE_SWITCH_NS.png)。

- 图片 TOML 必须批量读取，不能在每个单元格内发起 IPC。
- 统计结果只在热力图开启时计算，并使用 `useMemo` 或等价的稳定输入缓存。
- 只保存图片路径集合，不保存图片对象、缩略图或完整 TOML，筛选完成后沿用现有图片列表清理流程。
