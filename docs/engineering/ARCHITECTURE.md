# 架构与渐进重构

## 导航

- 当前边界：[当前方案](#当前方案) · [依赖规则](#依赖规则)
- 分批优化：[P1](#p1应用生命周期编辑合同与存量热点约束) · [P2](#p2图表局部共享-ui-与缩略图解码有限拆分) · [P3](#p3测试归属生成文件例外与文档导航)
- 验证入口：[测试入口](#测试入口) · [已完成与后续边界](#已完成与后续边界)
- 实施细节：[NS Probability](#a3-首个有限纵切ns-probability) · [列设置](#a4-首子切片自定义列存储与表达式) · [排序](#a4-排序有限片纯规则与有界-loader)
- 专项边界：[canonical session](#c1-首有限片host-可证相同-canonical-路径的共享-session) · [图片同步接纳](#a5-首有限片hiviewer-source--sequence-接纳规则) · [Copy 恢复](#copy确定性partial服务链与恢复诊断)
- 日常维护：[测试与仓库维护](MAINTENANCE.md) · [经验导航](LESSONS_INDEX.md)

## 当前方案

LUXE 保留标准的 `src/` + `src-tauri/` Tauri 单仓库骨架，逐步采用“业务模块 + 共享基础设施”，不引入多包 monorepo 或完整 DDD/FSD。目录迁移不是目标，明确计算、数据访问、状态和 UI 的依赖边界才是目标。

```text
src/
├─ App.tsx / main.tsx / columnSettingsMain.tsx  应用装配和独立窗口入口
├─ features/
│  └─ mtk/
│     ├─ model/isp.ts                         稳定 ISP 身份类型
│     ├─ config/ispTabs.ts                    ISP/标签配置
│     └─ isp6s/ae/
│        ├─ model.ts                         计算输入和参数源的类型
│        ├─ targetCalculations.ts            AE 纯计算及其共享常量
│        └─ targetCalculations.test.mjs       整模块行为测试
├─ views/                                    页面和尚待拆分的业务 UI
├─ components/                               应用外壳与真正共享组件
├─ stores/                                   既有 Zustand 状态，迁移不创建副本
├─ services/                                 任务编排、同步和更新服务
├─ ipc/                                      Tauri 传输适配
└─ types/                                    跨模块/进程契约
src-tauri/                                   Rust/Tauri 工程，位置不变
plugins/                                     实际插件实现和协议诊断工具
docs/integrations/hiviewer/                   外部宿主接入和历史参考
tests/
├─ helpers/                                  测试工具
└─ integration/                              跨层边界、维护文档链接回归
scripts/                                     开发/发布工具和历史测试
```

`config/ispTabs.ts` 当前包含既有标签文案和被服务读取的 ISP/标签映射；不依赖 React。新 UI 展示逻辑不能继续放入供服务读取的配置中；后续按需拆开稳定能力表与显示配置，不改变 ISP 顺序或 `${IspId}|${tabIdx}` 身份。

## ISP7S 独立业务分叉

ISP7S AE 的页面和业务计算复制至 `views/mtk/isp7s/` / `features/mtk/isp7s/` 独立维护，不从 ISP6S 视图或 feature 导入实现。独立视觉 store、TOML 字段、schema 资源、列配置事件和 CSS 名称避免页面互相修改；这不是为同一工作区创建平行数据权威。图片任务、`mtkStore` 工作区索引、canonical documentStore、输入/保存/退出屏障及 StateRuntime 仍是唯一公共基础设施。详情只保留 EXIF / bcompare，CAE 已有四张独立 Tone 阈值卡片及 Face Tuning 嵌套区域，其中Face THD、Yellow FT、White FT、Black FT均接各自独立BV/M2D表，所有CAE表按独立尺寸字段区分有效前缀与存储容量，统一支持完整显式全零初始化，idx1–3另支持缺数组的纯显示占位，CAE八表编辑/精确跳转/保存复用同一canonical草稿和输入屏障，图片AEDB角标与快速匹配共用原表格LRU和单键typed读取；FT_THD仍只用idx0插值、组合规则待补充；Tone 现与 AE 保持同一 `ISP7S|0` 图片/详情组件和布局，只切换右侧 LTM/TNC 源参数目录；两组按当前图 AEDB ID 匹配编号头，共用 Tone DB 身份，左侧bcompare独立绑定AE编号头而不读取LTM/TNC；片段解析/文档与输入保存屏障沿原入口，图表暂为占位；Pline 仍未接入。范围、资源和未验证边界见 [ISP7S 工作区](../features/ISP7S_WORKSPACE.md)。

`useSourceDraft` 的多个canonical reader共享同一文档/版本的脏稿解析租约，薄调度位于 `features/source/sharedSourceParser.ts`，仍由原store持正文/dirty/history、原Rust snapshot cache持不可变解析结果。最多32个leased/in-flight条目和一个全局worker，队列借用原reservation保护的文本，不建立第二份文档store或无reader的完成cache；最后reader释放handle，过期queued任务不执行、在途取消等真实settle。bcompare待解析时的数值投影仅只读，不能用旧revision patch或把占位值写入尚未完成ACK的输入。

同文件数字同步不再以loadVersion重建ISP7S图表。既有三文本行索引提供完整numeric结构证明，CAE/增益/bcompare在来源与尺寸都有效时直接投影当前值和UTF-8位置、保留DOM业务key，避免重复字段IPC；结构/宏/维度或来源变化仍按原解析/版本合同处理。源码高亮能力更新与用户导航分离，不重放旧focus/scroll；不取消必要React协调或隐瞒真实浏览器绘制成本。

输入拒绝的呈现与安全接纳分离：`sourceTransitions` 继续执行原barrier/fence，改为单槽瞬态 `sourceFeedbackStore` + App叶子 `SourceInputNotice`/原Toast提供非模态反馈，保留真实dirty退出confirm。通知不持文档、队列或持久化；按ID隔离关闭/成功回执，completion订阅仅在全部输入settled时清输入提示。ISP7S bcompare分别维护读取错误、保存动作错误和字段校验；读成功不能清掉保存失败，旧请求不能改新文件UI。仅已自行异步guard的导航入口可绕过全局同步click guard，passive仅用于无损操作；背景图片同步仍拒绝本地未确认输入但不打断用户。

## 依赖规则

- 页面可以组合 feature、service、store 和 IPC，但基础设施与业务模型不能反向导入 `views/`（包括类型导入）。
- `ae/model.ts` 仅依赖源码字段的共享类型；`targetCalculations.ts` 仅允许类型导入，不加载 React、Zustand、Tauri、缓存或后台任务。
- MainT/HS/NS/Face/Touch 原有数值精度、无效输入的 `NaN`、零权重、上下界、缺失角点策略和参数/EXIF 区分保持原样。不要在移动代码时顺手“统一”不同公式的边界策略。
- 参数加载和源码编辑仍由既有页面与 IPC 管理；没有新增并行 repository、store 或缓存。共享常量只有一个定义，页面与计算模块共同消费。
- 按需创建目录，不为简单组件生成全套空分层；暂不搬动未建立边界的图片工作区服务。

以上依赖由 `tests/integration/architecture.test.mjs` 检查，覆盖 import、re-export、类型查询及字面量 `import()`。运行时循环检查先由锁定 TypeScript 擦除类型，再使用项目 tsconfig 的官方模块解析构建本地 TS/TSX 图，因此不会把纯类型引用环误报为运行时环；声明文件无执行节点。该图不覆盖计算生成的动态路径、第三方包内部图或跨进程运行行为，也不是桌面验收。

## P1：应用生命周期、编辑合同与存量热点约束

- UI 隐藏/退出/重启统一从 `src/services/appLifecycle.ts` 进入。该 service 复用原 `sourceTransitions`、input epoch/settled 检查及 `stateIo.flushStateNow`；隐藏仍在 flush 后复验 epoch，退出/重启仍走同一文档 operation/dirty/确认/flush/最终 commit 屏障，不新建 owner、队列或 store。
- `src/ipc/shell.ts` 的 `hideMainWindowCommand` / `quitAppCommand` / `restartAppCommand` 只封装原 Rust 命令；应用调用方仅允许上述 service。原 UI 调用者 `useShellBootstrap`、`CloseBehaviorDialog` 改读 service，不保留 IPC → service 的兼容重导出。IPC 不得静态导入或重导出 service。
- `ImagePane/contracts.ts` 是局部共享的 `PreviewMode`、`SourceEditorBinding`、`ChartSourceJumpDetails`、`SourceOverride`、`ChartPreviewTarget` 唯一定义；所有调用方直接类型导入，不再从 ImagePane/ChartMapMode/ParamMapMode 组件或 renderer 绕行。模块仅类型导入，发射结果为空模块，不移动正文、dirty/history、patch 或投影权限。
- `tests/fixtures/legacy-view-budgets.json` 固定本批开始时 `ChartMapMode.tsx` / `TablePane.tsx` 的运行时 AST 节点预算及 `ChartMapMode` / `ImageTab` 两个协调函数预算。测试先用锁定 TypeScript 去掉类型并排除 import/re-export，再计节点；注释、格式和类型拆分不影响预算，压缩行数不能绕过。新增实现应先提取内聚模块；确需调整预算须明确边界审查，不能例行重新生成基线。后续真实提取后应下调相应预算。
- 预算是防继续膨胀的有限门禁，不是职责/复杂度或性能的数学证明；本批没有宣称拆完整张 ChartMap 或 TablePane，也没有新增卡片框架、并行缓存或状态。

行为回归执行真实 appLifecycle → 原 IPC adapter → native call 替身、source barrier/store/write queue，覆盖隐藏 flush/迟到输入/失败重试及退出重启的原 operation 链。复制边界回归保留原 fixture，只将 ParamMapMode 的比较切到完整发射运行时代码，以允许类型合同迁出且继续禁止 UI/保存运行时变化；并非更新 golden 掩盖差异。

Node/npm 的固定版本、双源码审计的版本文件位置和包管理器决策见 [工具链与包管理器](TOOLCHAIN.md)。

## P2：图表局部共享 UI 与缩略图解码有限拆分

### 图表局部共享边界

`ImagePane/chart/` 只服务现有 AE 图表，不上提到应用级 `components/common/`：

- `ProbabilityCurveChart.tsx`：原概率曲线 SVG、坐标测量、标签避让及覆盖编辑网格；保留屏幕裁剪与数值计算的区分，ResizeObserver 安装/变化比较/卸载清理原样迁移。
- `ProbabilityTableCells.tsx`：原概率表活动列与数值单元格适配；仍进入既有 `chartNumberCell.tsx` 的严格 ACK/IME/输入屏障，不建立第二份输入或文档状态。跳转类型只读 contracts，不依赖卡片 controller。
- `SourceTableSaveButton.tsx`：原共享保存按钮（沿用 `FaceTableSaveButton` 导出名，避免同时改变调用合同），保持 dirty/pending/error/retry 与输入屏障属性。
- `styles.ts`：原卡片/数值网格/曲线的局部样式和语义变量；无运行时导入。历史固定曲线配色仅等价迁移，不混入主题外观改造。
- `faceBvDrLayoutStyles.ts`：Face BV/DR 卡片、表格框架和角标的布局样式，共用 HS 表格边框令牌。表格坐标、编辑和热力图交互由现有图表实现管理。

`NsProbabilityCard.tsx` 从 1098 行缩为约 222 行，保留卡片组合和插值表布局，展开和折叠的回调由 `useNsProbabilityController.ts` 提供。`ChartMapMode.tsx` 直接引用共享模块，`chartNumberCell` 和 `chartSourceFields` 继续提供局部共享入口。迁移布局样式和回调后，`ChartMapMode.tsx` 和 `NsProbabilityCard.tsx` 的运行时 AST 预算分别是 96,078 和 1,243 个节点。

迁移基线 `tests/fixtures/chart-shared-declarations.json` 从 69f03bd 原完整模块记录 64 个声明的发射代码指纹与新 owner。经过审查的声明在原条目内增加 `reviewedSha256` 和 `review`，当前记录覆盖 `NsProbabilityCard` 的按钮样式及展开回调迁移，还有 `FaceTableSaveButton` 的按钮样式与干净状态呈现。测试仍逐项比较精确指纹，并校验声明总数及唯一 owner。完整模块回归覆盖 NS 编辑、展开、定位、保存失败重试及测量变化后的观察器清理。历史 AST 选择测试读取实际迁出模块，测量与 React 调度由窄适配器模拟。

### Rust 解码边界

`image_scan/thumbnail_decode.rs` 接收原路径、尺寸与 fallback flags，迁出原约 429 行 embedded JPEG/平台缩略图/TurboJPEG/通用 image decoder/PNG 编码/TIFF helper；只以 `pub(super)` 暴露三个原 parent 调用入口。原 `EncodedThumbnail` 与解码预算仍由 parent 定义，公共 image_scan API、错误文字、方向处理与回退顺序不变。

`image_scan/mod.rs` 从 2158 行降为约 1733 行。缓存与预算、CACHE_GENERATION/写锁、线程池、磁盘发布与淘汰、跨目录清理、prepared metadata/source 选择都仍在原 owner；不在解码叶子添加缓存、后台任务、服务或权限。该叶子仍使用原 host AppError，不宣称整个 image_scan 已 domain-pure 或拆分完成。

Node 仅比较原完整 parent 去掉精确迁移块后的原文，及迁出解码块（忽略 rustfmt 空白/末尾分隔符/导入成员排序，逐字比较全部字符串）；不能替代 Rust 执行。新增三个真实 Rust 单测覆盖 PNG 尺寸与源文件不变、TurboJPEG 方向、大小端 EXIF/截断/越界，须由新 SHA 的 Windows CI 编译运行。新叶子可独立 rustfmt；parent 存量格式差异不随本批扩散。真实 COM/平台缩略图和整应用缓存生命周期仍需适用原生验收。

## P3：测试归属、生成文件例外与文档导航

- 历史更新元数据测试迁至 `tests/integration/update-check.test.mjs`；图片表格映射测试迁至同模块 `TablePane/imageTableMapping.test.mjs`。仅修改源码加载 URL，原断言/适配保留，无旧 `.test.mjs` 转发壳；更大的跨模块/AST 历史测试留待建立完整边界后再迁。
- `scripts/test-suites.mjs` 是 release/sync/plugin 快速子集唯一清单，原 npm 命令全部复用 `run-tests.mjs --suite`。全量仍自动发现；子集缺失、拼写错误、空清单或重复条目明确失败，`test:suites` 与 `test:list -- --suite` 用于核对，而不是执行结果。
- 插件四份既有 `native/gen/schemas/` 快照暂留作兼容/编辑器参考；忽略其他新 gen 输出。权限/版本权威在 capability/config/锁文件，不手改 schema 扩权；本轮不删除输入、不改 Rust，插件工作流仅补 runner/catalog 的 push/PR 路径过滤器，不改执行或发布步骤。静态生成链路与后续移除门槛见 [维护说明](MAINTENANCE.md)。
- 长账本正文与历史标题不迁移，用 `scripts/index-lessons.mjs` 生成 [经验导航](LESSONS_INDEX.md)，完整测试检测陈旧。新增记录后运行 `npm run docs:index`，不把旧候选、旧 CI 或旧工具链记录改写为新验收。

## 测试入口

`npm test` 和主 CI 均调用 `scripts/run-tests.mjs`。它从 `scripts/`、`src/`、`tests/` 递归收集 `.test.mjs`，跳过符号链接、隐藏目录和依赖/产物目录，排序后以当前 Node 进程版本启动 `node --test`；无测试、发现目录错误、启动失败或测试失败均不得返回成功。`npm run test:list` 可核对清单。

- 纯计算通过 `tests/helpers/load-pure-ts.mjs` 使用锁定 TypeScript 转译并导入完整模块，不提取函数片段，也不挂载 UI。
- 现有 `scripts/face-link-target.test.mjs` 继续覆盖 UI、加载与编辑链；其历史 AST 选择器在需要公式时使用真实业务模块的导出。仍存在 UI 内部声明提取，不能视为全部测试边界已治理。
- `release:test`、`sync:test`、`plugin:test` 仅是兼容旧命令的子集，精确路径统一在 `scripts/test-suites.mjs`，不再分散硬编码在 npm 命令中。
- `.test.ps1` 不由 Node 发现器直接执行；已有 Node 包装测试和插件 CI 继续管理它们的平台及原生产物条件。Rust 测试仍由主 CI 执行。

## 已完成与后续边界

本轮完成第一批可独立验收的基础重构：

1. `plugins/` 恢复为实际实现目录，7 份宿主通用文档迁至 `docs/integrations/hiviewer/reference/`，明确未知上游版本和未随附文件。
2. 统一 Node 测试发现和主 CI，纳入原遗漏的同目录测试，增加执行器的失败传播测试。
3. 从页面目录迁出 ISP 类型及配置，服务和 store 不再依赖视图目录。
4. 从 `ChartMapMode.tsx` 原样提取 91 个声明（23 个类型、68 个函数/常量），形成可直接导入测试的 AE 计算边界。没有改变公式、IPC、TOML 或 UI 布局。
5. [公共开发规范](../../CONTRIBUTING.md) 独立于被忽略的本地智能体规则，维护入口进入 [文档索引](../README.md)。

尚未完成，不能计为本轮已交付：

- `ChartMapMode.tsx` 仍很大。NS Probability 的首个 A3 有限纵切见下节；其余 NS/HS 卡片、整页加载/布局/热力图协调仍未拆分，不能将单卡提取视为全 Chart 迁移。
- `TablePane.tsx` 的渲染、选择、排序和元数据协调需分别建立边界；图片工作区与图片同步的内聚应继续复用原 store、共享任务与缓存清理。
- Rust `image_scan/mod.rs` 的解码叶子已有限迁出（见 P2），扫描、prepared 读取与缓存的其余拆分仍需按 owner 分批处理；公共 API 与清理代次保持稳定，编译/行为测试由 CI 验证。
- 插件 `native/gen/schemas/` 当前采用四份历史快照例外，其余输出忽略；删除例外仍待干净检出/CI 生成与编辑器处置验证，应用/插件安装与桌面交互仍需 CI 产物实测。

## A3 首个有限纵切：NS Probability

生产入口仍是 `ImagePane.tsx → ChartMapMode.tsx` 的 `nsProb` 卡，不增加路由或第二份文档状态：

- `NsProbabilityCard.tsx`：原卡组合与插值表布局；原曲线 renderer、单元格及样式在后续 P2 迁入局部 `chart/`，供本卡与旧卡直接复用。`ResizeObserver` 仍只随图表挂载并在卸载断开。
- `useNsProbabilityController.ts`：展开、局部数值预览、计算回传与提交协调；编辑合同是既有 `SourceEditorBinding` 的窄 `Pick`，不是平行 store。预览不写文档，严格 `onPatch(...) === true` 后才清本地待提交标记。
- `features/mtk/isp6s/ae/nsProbabilityProjection.ts`：复用 `targetCalculations.ts` 的 BV/CDF 插值与端点；输出概率及数值轴边界，不持有 DOM、视口、源码字段、命中区域或缓存。保留降轴、等轴无效、NaN、原浮点 padding 与未舍入的 `BV_Prob × CDF_Prob / 1024`；数值不新增 0–1024 clamp，只有旧 View 继续做屏幕裁剪。
- `nsProbabilitySource.ts`：原八字段路径加载、数值预览映射及精确 patch。异步查询前捕获 `{sessionId, revision, text}`，只有查询路径/版本与 editor 一致才附来源；缺来源只读。提交验证该来源正文中的解码 UTF-8 `column_start/column_end`、完整 token 与 `expectedText`，不以重复数字搜索或最新 revision 重定位。事务进入既有 `onPatch → documentStore.patch`，拒旧、全批拒绝与一次 undo 仍由同一 DocumentSession 合同执行。
- `chartNumberCell.tsx` / `chartSourceFields.ts`：只原样移出双方必需的既有数值输入、严格 ACK/IME/Enter-blur/Escape/action receipt、字段排序/跳转与显示格式化；不增加通用 controller 框架。

数据仍来自当前图片 TOML 的 `AE_TAG_NS_PROB`、`AE_TAG_NS_STS_BVPROB`、`AE_TAG_NS_STS_CDFPROB`、`AE_TAG_NS_STS_CDF` 及既有 BV 字段；参数为 BV `.38/.39/.40/.41`、CDF `[12].0/.1` 与 `[13].0/.1`（均在 `[0][3][1]` 下）。`ChartMapMode` 继续拥有批量加载的取消/identity 隔离、图片来源 identity、布局/排序和 live probability 回传。snapshot handle/pin/release、解析排队及逻辑文本预算仍由 M1 原 owner 管理，本卡不新建 lease/cache 或改变 Save/SaveAs/退出 operation/fence。

**剩余耦合**：卡 dirty 星标继续调用父页注入的既有 `nsTableHasUnsavedChanges`；共享 renderer/样式已在 P2 归到局部 `chart/`，但通用 path reader 及其他卡的加载/编辑协调仍有后续边界。NorT/BT/DT、Face 与批量公式读取器没有获得新的 controller/patch 来源合同；canonical、A4/A5 及完整 A/M3 原生验收不在本切片内。

测试新增完整模块加载的 projection golden，以及真实 View → controller → 输入 buffer → patch → store 事件链；平台 IPC、React 调度与帮助弹层展示为测试适配，不复制接受状态机。它们不等于真实 React DOM/StrictMode/WebView2 IME 或桌面视觉验收。

## A4 首子切片：自定义列存储与表达式

`TablePane.tsx` / `ColumnSettingsWindow.tsx` 直接消费 `features/mtk/isp6s/imageTable/`：

- `columnExpressions.ts` 无任何 import、React/store/IPC/localStorage/页面依赖。tokenizer → 数字或 join/list AST → compile 与 evaluate、compiled dependency keys 分离；外层兼容函数保留原 recognition 文案与旧词法 dependency 行为。没有 JS 执行、文件/网络权限、全局 AST/result cache 或新语法。原 256 正文 code units / 64 tokens 预算不变，AST 深度由 token 自然约束，不额外收紧合法输入。
- `columnStorage.ts` 只负责旧 localStorage key 读取、原 schema 筛选和按 all/face/normal 独立迁移 snapshot；两种模式 key、损坏/无存储/访问异常容错原样保留。旧 custom/override readers 也归此 adapter，但不是新的持久化权威。新设置保存仍从原 `src/ipc/stateIo.ts` 的 `saveImageTableMode → save_image_table_mode` 队列进入 host，继续传另一模式 legacy snapshot；不重写、删除旧 key。
- `columnSettings.ts` 保留原纯 normalize/显示 scope、阈值/列顺序与事件合同，避免 storage adapter 反向依赖页面。旧 `imageTableCustomColumns.ts` / `imageTableColumnSettings.ts` 只是兼容重导出，不留第二实现。

数据流：旧 storage 或 loadState → normalize/modeSettings → 列配置 recognition → 原 stateIo 保存/flush；TablePane 收集 source keys → 既有有界 metadata loader → 原 alias/TOML lookup → 纯 AST 求值/显示。AEGain、CWR/Normal/BackTar/FLinkTar alias 与内建 EV/delta 特判仍归原 TablePane，未把这些业务语义偷偷重写到表达式引擎。

保留历史不对称：recognition 对 abs/log2 严格一参，但旧持久化公式渲染仍求全部参数后取首参；无效算术依赖仍用词法 token 收集；raw key 不强套公式预算。编译会先拒绝语法非法的公式而不调用部分 lookup（显示仍 `-`）；合法公式求值顺序/缺失短路不变。golden 来自 base 完整原模块，不复制公式 oracle。列配置窗口为完整模块事件/原 stateIo 队列测试；TablePane renderer 使用原声明及其依赖，另有真实 import 边界约束，仍不等于整页 React DOM 或桌面验收。

首子片之后的排序规则/loader 有限边界见下节；它保留原 missing-last、原索引平手、单数值数组、1024 行分块及取消/代次合同。本次不称 A4/M2/完整 A 关闭。

## A4 排序有限片：纯规则与有界 loader

实际 `TablePane.tsx` 直接消费同一 feature 的两个窄模块，旧 `TablePane/imageTableSort.ts` 仅兼容重导出：

- `sortRules.ts`：无 import 或平台状态，仅原样 `parseImageSortNumber` / `sortImageRows` 与 direction 类型。解析顺序仍为 trim → 去逗号/下划线/空白后 Number → 原 regex 首数值 fallback；非有限为 missing。升降序都 missing-last，相等（含 ±0）/双 missing 始终按原 source index `i`，不是筛选后下标、路径、label 或 UUID。
- `sortLoader.ts`：runtime 只依赖上述纯 parser；保留原注入 readBatch，不直接发 IPC。`ImageSortContext` 仅把原 entries 引用 + metadata revision 结构显式命名，snapshot 的 `key` 仍是原字段 source/formula；不增加 dataset/column 全局 store 或身份权威。每表一个 active invoke + 一个 latest pending，1024 行分块，生成后立即把字段 map 转为每行一个 Float64 标量；无完成结果 cache。

TablePane 仍拥有 React sortState/方向/loading、源索引行、`entries/revision/key` 原展示 gate 与 effect cleanup。真实调用链是原 `loadImageTomlFieldsBatchShared` 注入 feature loader → 原表达式/text reader → 纯数值 parser → snapshot → 原三项 gate → 纯比较器。换数组/同路径新 revision/新 source key 会拒绝旧结果；方向和筛选不重读。取消只能阻止后续分块/旧结果，不能物理 abort 已开始的 invoke；单列完成结果由原 React state 持有，方向反转复用 8N 数组。

测试先由完整原 `imageTableSort.ts` 捕获 59 个 parser 与 64 组筛选/乱序行 golden（另含非有限/负零/极值标量），不复制比较器 oracle。完整 feature loader 以可控 Promise 覆盖边界分块/active+latest/取消/失败恢复/身份变化；TablePane 测试解析真实 import、执行原 initializer、effect 本体及其实际依赖数组、sortedRows callback/gate，平台调度为窄适配而非复制业务代码。后者不是完整页面/React DOM/StrictMode/WebView2，仍需精确 SHA 独审、CI 与适用原生验收；图片缓存、公式、UI、Rust、DocumentSession/canonical/A5 均未改。

## C1 首有限片：host 可证相同 canonical 路径的共享 session

主 WebView 仍只有既有 `documentStore.ts` 一份正文/dirty/history/undo 权威。`text_cmds.rs → document_files::resolve_document_path` 增加无正文、无baseline lease的现存regular-file身份解析，经 `src/ipc/text.ts` 的 typed `resolveDocumentFile` 返回OS实际 canonical 字符串；没有新crate、权限声明、Rust草稿或metadata/cache框架。绝对/相对/点段及可解析链接只在OS确实返回同一规范结果时共享，不做 blanket lowercase 或内容/size/mtime 猜测。

`useSourceDraft(displayPath, importRevision)` 每次挂载、显示路径/重导入变化重新resolve；每reader仅保一对轻量display/canonical路由。正文read之前，在同一store的原load ticket/reservation下 `loadCanonicalDocument` 按canonical key、generation和captured previous session共享在途Promise（无完成结果cache）；当前有效generation的并发alias只读一次、adopt一个baseline，reader取消不撤销其他reader的所有权。最后reader离开会撤销原ticket，已开始invoke仍须settle并释放自己未采用lease；其后remount可开启新generation，不假称物理abort旧IO。

adopt前验证实际open返回canonical与resolve预期完全一致，再沿原completeLoad的generation/previous守卫发布。原raw-key分裂记录若已知指向该canonical或匹配本次requested alias，拒绝冲突，不迁移/覆盖两份dirty历史或选winner。解析请求也用原64个reservation接纳预算（不含正文），取消后到真实settle才释放；全文/历史、reader保护、会话/逻辑文本预算及基线lease回收仍归原store。

源索引变化不涉及此片。DocumentSession的 `draft.filePath` / parse document_id现在是可信canonical disk identity，ImagePane展示/路由保留displayPath，干净字段查询也用resolved path；patch仍验证sessionId/revision，保存仍用baseline canonical/token，切显示alias不能retarget写入。mounted alias重导入发现重定向/不存在时保原session并报错，重新挂载则重新解析；dirty重导入不覆盖，R保存ACK只推进R，另一个alias的R+1仍dirty。SaveAs现有same_source/target_open/no-clobber/副本不重命名合同不改。

**明确未完**：不保证Windows所有大小写别名统一（目录可区分大小写，实际结果不同就不合并），不统一hardlink/file-ID；canonicalize不等于物理同文件，原子replace可能更换file-ID/分离链接，不能承诺所有链接保存或降级危险原位写。未知等价保守不合并，路径逻辑文档与磁盘版本冲突分开；无全盘watcher、跨进程草稿共享或OS compare-and-swap保证。hardlink/完整case-policy、A5/copy故障及M3仍在原A清单。

测试实际加载完整hook/store/typed IPC，以native-response gates驱动resolve/read/cancel/alias/预算/lease/parse/save链，并执行真实ImagePane binding effect；平台/React调度为适配，非完整DOM/StrictMode。Rust TEMP fixtures验证路径/metadata-only/原保存保护/删除replacement并尝试现权限symlink与当前目录case-policy，不改权限或cwd；不支持的symlink/相对跨卷/case-sensitive分支必须记未验，不能拿绿色test总数当该原生矩阵全覆盖。本地不Cargo，准确新SHA CI与独审结果另记。

## A5 首有限片：HiViewer source / sequence 接纳规则

`image_sync/protocol.rs` 原消息校验已无Tauri依赖（同文件仍有Tokio有界JSONL framing），`commands/image_sync_cmds.rs` 已是路径/主窗口/参数验证后的薄hub调用，二者不为目录整齐重拆。真正混合点在 `image_sync/mod.rs` 的connection-local source容量/stale sequence决定。

新同目录私有 `admission.rs::selection_rejection` 仅借用现connection的 `&HashMap<String,u64>`，返回原 `too-many-sources` / `stale-sequence` / None；只依赖std，无Tauri/Channel/State/Tokio/全局状态或新协议校验。Map仍由原pipe connection唯一持有，32源上限仍由原host常量注入。有效接纳后的sequence插入也仍留host，且先推进再reserve/emit，receiver-busy/发送失败/timeout不会因此允许同sequence重试。

mod原入口实际调用纯规则，其余整段生产host（framing、过滤luxe自身/非selection、pending/guard、emit、3秒等待、业务结果ACK、writer timeout）原文不变；ImageSyncHub仍是pending completion唯一owner。接纳通过不是accepted=true，只有实际应用completion决定accepted；late completion与guard取消合同不变，没有新状态机/effect/trait/executor/crate。

原完整host生产源码与两个真实hub测试在提取前留静态snapshot，Node仅核实际接线/只读依赖及原文不变，不能当作Rust执行。新增Rust定值golden覆盖正常/重复旧乱序/32源第33拒绝/不额外校验，真实原hub/oneshot测试覆盖busy与取消、应用正负结果、timeout后旧完成不伤新delivery，原两hub测试保留；它们必须由准确新SHA CI编译运行，本地不Cargo，也没有宣称真实Tauri emit/HiViewer桌面已验。

这只是A5的一个必要窄边界，不是domain error/AppPaths/metadata服务全部完成；已存在的DocumentFiles域服务、纯protocol校验/薄command不重复造权威，其他必要host边界、canonical完整case/hardlink/file-ID保存语义、copy故障与M3仍待后续。

## A5 StateStore bootstrap 有限片

`config/state_file.rs` 不再接 `AppHandle`：原load中的app_config_dir/current_exe/debug manifest装配移到既有host wrapper `state.rs::AppState::load_store`，`lib.rs`实际启动改调该入口，仍按原顺序snapshot shortcuts再 `AppState::new(store)` / manage唯一store。host中私有 `load_bootstrap_store` 仅接具体build-mode/manifest/executable/fallback值，调用原 `StateStore::load_development` / `load_paths`，供TEMP fixture同时覆盖debug/release分支；不是新AppPaths权威/trait/executor或第二状态。

state文件名复用原单一constant（仅crate可见），debug不查询current_exe、release失败用fallback，portable/resources/user/legacy迁移与坏TOML行为均沿原服务。除移除bootstrap及其AppHandle/Manager import、constant可见性外，完整state_file正文（含load_candidates、200ms debounce、writer lock、write_now/flush_now及原并发测试）逐字不变。原AppError::Path及启动expect错误不改，无错误/DocumentResponse/schema/权限变化。

新增Rust host参数/TEMP用例待准确CI，不本地Cargo；Node只做原文/接线比较，不能冒充Rust路径行为。StateStore仍保Tauri JoinHandle/runtime调度，**不是完全host-free或整个A5完成**；必要runtime/error/metadata、完整case/hardlink/file-ID、copy故障与M3保留。历史state_file/lib整文件rustfmt差异不扩散，本片新state.rs静态格式与完整原文对照分开记。

## A5 metadata source 叶子错误有限片

`image_scan/metadata_source.rs` 不再导入平台级 `AppError/AppResult`，只定义当前实际所需的 `MetadataSourceError::{Io, Invalid, NotFound, Other}` 与std I/O转换；不实现第二套host格式/wire。真实callee已定向确认：父 `read_jpeg_metadata` 返回std::io::Result，native decoder返回Result<_,String>，因此只改leaf错误类型即可解除它对Tauri/shortcut错误类型的依赖，不必重写decoder或协议。

依赖方向为 `error.rs` 的host AppError adapter → crate可见leaf error（由image_scan/mod.rs只重导出该类型）；一对一回原Io/Invalid/NotFound/Other，不增加前缀/丢native错误、不改原Display/Serialize字符串。mod/exif_document实际caller仍通过原 `?` 适配，叶子内部and_then链也保持同一leaf错误，prepared/cache/source选择/UTF8/16MiB/progress/decoder逻辑不变。

本片严格三生产文件；完整mod除类型重导出外逐字不变，exif_document全文不变，batch warn+空map、signature/generation/预算/任务owner均不移动。prepared只读TOML与compat惰性JPEG界限照旧，非TOML路径/missing/ambiguous/I/O/oversize/UTF8/native错误按原文构造。新Rust TEMP与原host变体Display/JSON golden待精确CI；Node只对完整父Git对象静态比较，不翻Rust成JS或冒认Rust基线/运行。

这不是整个leaf所有依赖可独立成crate或全metadata纯化：leaf仍复用原父JPEG reader、progress类型与现decoder，只把不必要的host错误类型出向依赖去掉。StateStore runtime/200ms、其他error/metadata必要边界、fullcase/hardlink/file-ID保存语义、copy故障和M3仍未完，无新框架/依赖/权限。

## A5 StateStore runtime 所有权有限片

StateStore保留原同步路径/读取/转换/写入与writer mutex，patch_section/save_image_table_mode只在原RwLock下更新成功后返回；不再持Tauri JoinHandle、sleep或debouncer。既有host `state.rs` 中具体 `StateRuntime` 持同一 `Arc<StateStore>` 与唯一 `Mutex<Option<JoinHandle<()>>>` cancel槽，AppState::new只构造一次并保留原state_store供所有读者；没有新trait、通用executor/global或第二store/debouncer。

host wrapper在原同步mutation成功后才schedule，完整保原cancel锁下take/abort旧→200ms spawn→存handle。task捕获同store执行原write_now，后台失败仍原log；flush_now持同一cancel锁take/abort后调用store.write_now（内部另有原writer锁）。已开始的同步write不能被abort强制中止，锁序和原串行语义不被包装成新CAS/物理取消承诺。

实际caller闭环只有state_cmds、shortcut_cmds、window_cmds三既有command的写/flush接收者切到state_runtime，读snapshot/path仍state_store；lib退出clone带正确import的Arc<StateRuntime>，原block_on flush→exit.allow_exit顺序不变。wire、错误、快捷键注册先于持久化、窗口取值先于patch均原文。六生产文件为真实必要闭环，不扩大全部command。

Rust新增6项使用真实Tauri/Tokio任务/Mutex和StateStore TEMP：200ms后台写、并发schedule取消与flush后无迟到写、真实锁队列下mutation/schedule/flush顺序、服务writer锁下flush持cancel锁、写失败恢复、非法mutation不排程；一个cfg(test)方法仅安全持实际writer锁作同步门，无JS模拟。原workspace/state并发与6bootstrap测试保业务断言，仅真实异步写API改接host owner。新SHA CI必须运行这些，Node仅原文/接线静态，不能当Rust。

本片仍不宣称完整A5/所有domain hostfree：平台错误adapter与其他必要边界按原清单，fullcase/hardlink/file-ID/atomic replacement、copy partial和M3保留，无新依赖/权限/路径/schema/UI/metadata队列或安全保存协议变化。

## Copy确定性partial服务链与恢复诊断

`DocumentFiles::save_copy_with`是原copy流程的私有具体operation seam：同步temp完成后门、原safe_replace commit、原hard-link publication、cleanup四个函数参数，production默认还是原具体操作；不新建trait/fault框架/cache或平行copy实现。safe_replace原backup/verify/replace/recovery逻辑完整不变，新unit TEMP测试直接穿过copy编码/verify/budget/token与实际helper，指定码1176/1177只在实际删/改本fixture目标后返回，不诱发危险native错误。

commit前失败且自有temp清理失败的已证诊断缺口，现仅在created且temp实际仍为file时转原recovery_required/精确temp路径。同token pin与原recovery生命周期一致；primary message保原操作为首、native_code仍原操作，cleanup码只辅助detail。成功commit清理失败仍成功/退休target，无误清source；release只释放lease不删材料。

重新prepare是新target快照并重新检查外改/no-clobber/预算，不是永久pin或自动恢复。partial删掉目标时，source仍原文件，旧target在独立backup，新副本在replacement；新prepare按new-target语义，不偷偷恢复/覆盖材料。前端useSourceDraft操作/finally原文不变，typed DocumentFileError与现template保主码/恢复路径，真实SaveAs catch展示；仅给现truncate span加合并err与actionMessage的完整title，保可视优先级并补鼠标全文，避免prior lookup error遮掉后发恢复路径，辅助cleanup detail并未被现template展示，不宣称复制/键盘/原生hover验收。

监督已按正式原A“一张NS或HS卡”核准本期NS Probability满足，其他卡仍耦合只架构残余/优化，不自动变本期必须全拆；最终集成/原生仍验已交卡，copy/canonical/hardlink/产物notice/M3真欠项保留。

不要为了表面目录整齐一次性完成剩余迁移。每一批都以类型检查、完整 Node 回归、适用的 CI/桌面验证和真实经验账本为交付边界。
