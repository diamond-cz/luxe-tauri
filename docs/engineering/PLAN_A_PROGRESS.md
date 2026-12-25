# 方案 A：实施与验收清单

## 范围与基线

只实施 React + Tauri 的渐进优化，不新增共享 crate，不迁移 UI 宿主，不整体迁移 TS 算法或会话权威到 Rust。

- 基线：`00d3627fdd643d8803414dd332e8cb63c6e89ad0`，既有第一批 AE 计算/测试/文档重构已提交。
- 隔离分支：`feat/plan-a-document-session`；不在 main 开发，不合并或发版。
- 本地 Rust 仅静态检查，编译/行为测试由 CI 验证；桌面验收另行记录。

## D老板批准的三里程碑（保留完整方案 A）

| 里程碑 | 本批验收边界 | 当前门禁 |
| --- | --- | --- |
| M1 文档闭环代码/CI阶段 | 当前文档编辑、内存解析、保存/副本、导航与受控退出；R1/R2/R3固定审查修复、R4完整operation以及已开始的总逻辑文本预算 | 固定R1/R2/R3关闭结论由小白给出；R4与预算待独审，形成一个唯一候选后冻结，未做原生不得写原生通过；仍Draft |
| M2 原A剩余实现 | canonical session alias/身份边界、A3单NS/HS卡片、A4公式adapter/受限AST及排序规则调度、A5现crate必要host隔离、copy自身partial故障及原清单其他未完 | M1验收后继续，无需另索普通授权；新依赖/破坏行为仍先报；不移B、不删范围 |
| M3 完整A最终验收 | 单一完整候选全量回归、准确CI、原生IME/窗口/tray/退出/更新及所有遗留决策 | 只有全部满足才完整A验收/讨论ready；当前无merge/release或客户参数授权 |

**M1 canonical支持边界**：现有文件服务已返回canonical路径、disk token绑定与外部冲突/SaveAs目标拒绝，本轮不改该合同；前端仍按raw路径持有会话，不保证大小写、symlink/junction、hardlink/file-ID等所有别名共享session。canonical新实现明确在M2，不能把M1预算/退出门禁称为全别名统一或完整A完成；后继C1仅host可证同canonical路径共享的有限候选见下节，不改变本段M1历史支持范围。

**A3本期范围纠偏（监督已核原授权）**：监督依据原始正式全A第3项“一个NS或HS卡片”（msg_c6085fe1d8ff）及原报告P1二选一核准，本期单卡合同由NS Probability已独审/CI成果满足；其他NS/HS/Face仍留大视图是架构残余/后续优化，不再列本期原A必做、不派全卡重写。最终单一集成/原生仍验证该已交NS卡，不豁免copy、完整canonical/hardlink、集成/主app制品notice与M3门禁。下列历史分片未验描述保留其当时上下文，当前范围以此核准为准。

## 完整阶段清单

| 阶段 | 范围 | 当前状态 |
| --- | --- | --- |
| A0 | 最新基线、规则、统一测试发现、既有重构确认 | 已核对；Node 22 基线 297/297，类型/版本检查通过 |
| A1 | 主 WebView 唯一 DocumentSession、跨页草稿、revision、dirty、事务 undo/redo、内存解析和版本化 patch | **部分实现**：真实编辑共享会话与版本化内存parse/patch；输入、保存、导航、退出屏障已接实际入口，R1/R2修复与入口切片待固定独审及原生验收；总预算/canonical与原生按后续分片记录核证；其他卡耦合不自动成为本期A3必拆项 |
| A2 | 磁盘 token、编码/BOM/换行、安全原子保存、外部冲突和保存期间编辑 | **部分实现**：原文件保存、独立 token lease、安全 SaveAs 副本、F4–F6恢复/权限/预算防线；保存前flush与受控退出已实现待独审，完整copy故障及原生矩阵仍待做，不能称完成 |
| A3 | 一个 NS/HS 卡片拆 View/controller/patch/chart projection | 监督按原授权核准本期一张卡，NS Probability已独审/准确CI阶段接受；最终集成/原生待验，其他卡不是本期必拆 |
| A4 | 自定义列存储 adapter、受限 AST/求值，排序规则与调度分离 | storage/表达式首片代码CI阶段接受由协调者记录；后继纯规则/1024分块loader有限边界已实现待固定独审/新SHA CI，保原排序/限流合同，非完整M2/A验收 |
| A5 | 现 Rust crate 内部隔离 domain error/paths/services 与 Tauri 适配 | HiViewer source容量/stale-sequence窄规则已提取候选，待固定独审/新SHA CI；error/paths/metadata必要余项未完，保缓存/取消/去重及安全ACK |
| A6 | 各阶段回归、候选 SHA、CI/原生验收与独立审查冻结 | 仅当前切片本地回归；完整方案未冻结 |

## A1 首切片：唯一草稿归属

`src/stores/documentStore.ts` 是主 WebView 内已接受编辑的唯一权威；`features/source/documentSession.ts` 是纯状态变换，`hooks/useSourceDraft.ts` 适配现有 IPC 和 React。`ImagePane` 的源码输入、参数映射和图表字段编辑沿用同一个 `onTextChange` 绑定，未建立第二草稿 store。

- 路由卸载仅释放 reader；已编辑会话保留，文件切换不会覆盖另一文件。
- 同路径 dirty 会话不会被重新导入的磁盘读无声替换；clean 会话在新导入 revision 时重载，revision 继续增长。
- edit/undo/redo 单调递增 version；undo 到成功保存内容可 clean；每次接受的字段/文本编辑是一条事务。
- 控件焦点内的未提交数值/IME 文本仍归既有控件，只有 `onTextChange` 提交的文本进入 session；未承诺尚未提交控件输入的跨页恢复或关闭屏障。
- 保存 R 完成只更新 R 的基线，不能把其间 R+1 的文本清 dirty；写失败不推进基线。
- reader 保护已挂载会话；最多 16 个会话，仅清理未挂载且 clean 的记录，容量全被保护时拒绝新会话，不丢 dirty 文本。
- undo 与 redo 各限制 100 步、8 MiB 估算 UTF-16 历史载荷；超额淘汰旧历史。当前历史仍使用全文 snapshot，变化区间历史及全局文本字节预算后续评估，不能宣称已实现增量文档引擎。

当前身份仍沿用现有绝对路径字符串，不新增大小写/链接/文件 ID 归一化，不改变多实例策略。会话仅进程内保存，不是崩溃恢复或跨进程文档服务。

## 验证与明确缺口

2026-12-22：隔离工作区安装既有锁定依赖 `npm ci --ignore-scripts --no-audit --no-fund`，未改 manifest/lock、未运行安装生命周期脚本。首次安装时命令仍使用环境 Node 24；随后发现 PATH 未切换，早期 Node 24 的测试结果不计规范基线，改为显式调用缓存中 Node v22.24.0，重新运行基线和后续验证；不下载 Node、不改全局配置、不共享主线 node_modules。

测试通过完整模块加载纯状态变换及真实 hook/store，并使用既有 `replaceParaCheckField` 走一次真实字段替换，未将测试用副本当生产入口。

| 检查 | 当前结果 |
| --- | --- |
| Node 22 自动测试发现、297 项原基线 | 已执行通过 |
| TypeScript noEmit、版本检查 | 已执行通过 |
| 单调 revision、undo 到保存点 clean、redo、旧 revision edit 拒绝 | 已执行通过 |
| 真实 hook 跨卸载/文件/重导入保留草稿与历史 | 已执行通过（模拟 hooks，非原生桌面） |
| 真实字段替换、中文/emoji 的解码 UTF-8 列与 UTF-16 文本 | 已执行通过 |
| 保存 R 时编辑 R+1、写失败 dirty 保留 | 已执行通过（IPC mock，非真实安全磁盘提交） |
| 旧异步读取丢弃、会话容量及 reader 保护、历史预算 | 已执行通过 |
| 外部冲突、安全原子替换、UTF-8/BOM/UTF-16/GBK 实际写入故障 | 已实现部分服务及Windows TEMP测试；F4/F5固定SHA CI通过，最新SaveAs/lease CI另记；不代表完整故障矩阵或用户桌面验收 |
| 版本化内存 parse/patch、临时解析文件移除 | 待 A1 后续，本切片仍沿用既有临时解析路径 |
| 全入口审计、IME 未提交状态关闭/切页屏障、退出保存确认 | 待做，不能以接入 hook 等同完整完成 |
| 图片取消/缓存预算、HiViewer ACK | 本切片不改实现；既有 Node 回归覆盖部分合同，原生行为未验收 |
| Tauri 窗口截图、实际路由/跨屏/中文输入与安装包交互 | 未执行，等待 CI 产物或授权现成运行版本 |

## A2 首切片历史（b3f21fb，当时并非完整 A2 验收）

`document_files.rs` 仅保留磁盘原字节和编码基线，不保留可编辑草稿或撤销历史。open 返回 canonical_path、text、disk_token、encoding、newline；save 返回新 token，错误是结构化 status/code/message。token 为进程内唯一序号，并通过保留的原字节做精确比较，不新增摘要/密码算法依赖。基线最多 32 项、总原字节 64 MiB，单源码 16 MiB；旧 clean 会话淘汰后释放对应 token，极端取消/失败读取残留仍受此容量限制，完整 lease/refcount 后续治理。

实际源码保存入口改走有 token 的服务：严格编码完成后同目录 create_new 临时写、sync_all、提交前再次比较原字节，Windows 使用既有 windows 依赖的 ReplaceFileW，不先删除原文件。失败清理仅限本次创建的 temp；拒绝只读目标。混合换行在行数不变时逐行保留，增删行时拒绝并提示另存副本，不无声规范化源文件。UTF-8/BOM/UTF-16/GBK 复用原严格编码实现。基线保留的是原磁盘事实，不是 Rust 会话权威。

前端同 canonical 路径保存串行，单路径最多 8、全局最多 32 在途/排队写，估算文本上限 64 MiB；队列启动时取最新已确认 token，捕获文本 snapshot 不被后续编辑改变。不可重用 sessionId 加 loadVersion 拒绝淘汰重开后的旧 ACK；字段/text 回调捕获渲染版本，不再取最新 revision 为旧全文背书。新文件错误文案补齐现有五语言，不改变语言列表。

安全边界：提交前 token 检查和替换不是对不合作外部进程的 OS compare-and-swap，仍有外部竞态；原子替换不等于断电持久保证。未引入全盘 watcher、未改变多实例或发行机制；SaveAs 当前仍沿用旧接口，不能将本切片称为所有写入口均原子保存。内存 parse/patch、未提交 IME/关闭/更新屏障、全局草稿字节预算、路径别名合并仍明确待做。

本地 Node 22 类型/版本与 322/322 测试通过；Rust 新增的 TEMP 原字节冲突、混合换行、失败 commit 清理重试、BOM/UTF-16 和 GBK 不能编码测试仅提交 CI，未本地编译/执行。修改 Rust 文件 rustfmt 检查通过；lib.rs 整体已有基线格式差异，不为格式化扩散修改。真实 ReplaceFileW/ACL/磁盘满/原生交互尚未验收。

## 当前 A2 后续：独立 lease 与安全 SaveAs 副本

每次 open 分配独立原磁盘 token，不再按路径覆盖别的 reader 基线。取消、输家、容量拒绝的返回在 finally 释放各自未采用 token；重新载入/淘汰仅释放不再被前端采用的 token；原文件保存成功原子退休旧 token，旧 release 不伤新基线。不可达的IPC响应仍可能留下服务端基线，受32项/64MiB限制；不声称进程断线下的无限重试或崩溃恢复已完成。

原有“另存为新参数文件”实际入口现走 prepare_document_copy/save_document_copy，不再直接 write_text_file。合同是**保存副本，不重命名当前文档**：原路径、sessionId、undo/redo及dirty保持原样。已有目标捕获原字节/编码后复核，继承原目标编码；新目标默认UTF-8、同目录hard-link no-clobber发布，目标已出现则拒绝，不支持hard-link的文件系统failclosed、不降级覆盖。目标token在成功/失败/队列拒绝后释放；同源目标拒绝并提示使用保存。混合换行副本在行数相同时保逐行结束符，增删行时副本使用源首种换行，原文件始终不动。

原文件及已有SaveAs目标复用F4恢复协议：native前独立sync旧备份，失败保留可定位旧/新副本、nativeCode与恢复路径，禁止同token盲重试；目标缺失仍按token绑定的已知canonical身份提供恢复信息，不同路径/unknown token不泄露其他资料。文件lease释放不会删除磁盘恢复副本。

F5在写任何替换/恢复字节前，通过源安全描述符+protected DACL原子创建；EFS属性拒绝。SaveAs新文件沿用源访问描述符；已有目标的owner/group/DACL若与源不同，保守拒绝而不扩权，用户需选择新文件名。非owner/NULL空DACL/真实EFS和复杂企业权限仍待验，不能为兼容性提权或改真实系统ACL。

恢复文件使用`.luxe-recovery-*.bak`及`.luxe-*.tmp`可定位；不自动LRU清理唯一副本。写前预检本次新temp+旧backup所需空间，同目录相关文件合计最多16项/64MiB，提交前再检；同进程服务串行保证该预留，跨进程目录竞争仍非原子全局quota。用户须核对新/旧内容并显式手动清理已解决副本；尚无自动恢复/清理UI或持久化恢复索引，不宣称这些已交付。

已核实Draft PR [#1](https://github.com/diamond-cz/luxe-tauri/pull/1)不ready。`fba4f91`的[Windows CI](https://github.com/diamond-cz/luxe-tauri/actions/runs/51033414854)通过F4模拟后置条件；`430889a`的[Windows CI](https://github.com/diamond-cz/luxe-tauri/actions/runs/51037215097)通过DACL/保护位、真实普通重复CREATE_NEW错误码、EFS属性策略及F6目标缺失测试。1176/1177为实际删除/改名TEMP目标后返回指定码，不是原生危险错误诱发；不等同客户桌面或全权限验收。

## A1 内存解析与事务patch首切片

脏源码的实际 `useSourceDraft` 解析链路不再调用 `writeTempTextFile`。现使用 `parse_source_snapshot(documentId, sessionId, revision, contents)`，Rust复用既有 `parser::parse_source`，返回携原身份/版本的不可变handle；现有字段/路径/卡片定位API可查询该handle，卡片定位改读cache提供的内存source，不访问草稿磁盘文件。旧兼容write_temp_text_file命令仍保留给历史接口/编码测试，但src中已无其生产调用方；不清理用户历史目录或宣称历史临时文件已自动擦除。

解析在前端120ms合并，owner最多一个active+一个最新pending，过期pending立即释放文本引用；在途invoke不能撤销，迟到结果必须release handle。Rust单解析任务Semaphore限流，snapshot至多32项/估算32MiB（正文+序列化parse结果保守估算），单正文16MiB；不逐键IPC、不让缓存trim撤销仍被view持有的snapshot；卸载/换版/取消/失败回收明确。响应永久丢失仍受容量上限，非耐久后台文档权威。

`sourcePatches.ts`事务带sessionId/revision及解码UTF-8起止范围、expectedText、replacement，全部验证边界/范围/不重叠/token后才倒序应用并形成一个undo事务。常规源输入与既有ChartMap/ToneChart字段回调先通过“渲染snapshot→精确变更区间”兼容adapter进入同一事务，不使用最新store revision给旧全文背书。`ParaCheckMode`已进一步显式携其parse投影session/revision与token UTF-8范围，旧投影提交拒绝而非按新全文重定位。

实际入口审计：ImagePane给ChartMapMode/ToneChartMapMode的onSourceDraftTextChange、ParamMapMode的onDraftTextChange均接新hook；bcompare/Tone.cpp的SourceEditorBinding带onPatch供ParaCheckMode使用。其他卡内部仍有字段映射/临时预览耦合是架构事实，但监督已核准本期A3只需一张NS/HS卡，不再把逐卡全迁列作本期欠账；公共adapter也不代表未测卡片的所有字段语义已独立验收。自由文本暂不引入rope/增量引擎，也不将完整session迁Rust。

本地显式Node22类型/版本检查及336/336通过；真实hook模拟覆盖合并、旧解析release、传输失败后新版本恢复、真实字段事务/旧投影拒绝，纯模块覆盖批量全成全拒/中文emoji字节边界。新增Rust snapshot不依赖磁盘/精确release/预算测试等待本提交Windows CI；非实际React StrictMode、IME、桌面截图或完整大文档内存基准。

## 当前输入生命周期切片（实现不等于已独立验收）

基础98479d2不是完整屏障；2e37160首次控件接线原360通过，但独立审查另发现R1右键来源旁路与R2返回后capture微任务窗口，不能用原绿测试掩盖。R1固定`ba20edcfb6923bc9a744ecfbd7b30b23d29115ed`、R2固定`400adb1e11c7bdb3c94cf79da10464b83e2df7b4`分别修复，独审状态由审查者确认；本页不自批关闭。

- Mtwv、通用数值、ParaCheck、Tone独立数值格和自由源码输入均登记瞬态buffer，不新建DocumentSession权威。首个未接受编辑固定其来源callback，Enter/blur/右键/保存共享严格boolean ACK；stale/非法/void拒绝保留input，Escape显式取消。Mtwv previous-value guard修正；Source compositionEnd只在真接受后清本地文本。
- Save/SaveAs先全局IME预检再顺序flush，await返回后的真正snapshot/服务启动前同步核epoch+settled。新注册/新IME即使恢复settled也拒绝旧凭据。**多控件flush不是全批原子事务**：前一个接受、后一个非法会留下前一个accepted dirty/history，但不会写磁盘；没有全体数值预验证/回滚承诺。
- undo/redo/restore只操作已接受事务；未提交/IME先拒绝并提示Enter/Escape。restore成功提示依赖实际boolean。Para Save不再先走pendingCommitRef直接commit，避免跳过hook错误本地化。
- 实际MemoryRouter入口（Shell/Home/TitleBar/SideNav）及MTK ISP/tab/file、源mode/source jump、AE/Tone card tab走guard；不换router、不套useBlocker。未接受输入若不能安全flush则不导航。全局click capture防非法输入被卡片折叠卸载；标识的Save按钮仍交hook处理，不以capture挡掉真实flush。
- external sync同步ACK先核输入settled，拒绝时在任何路由/selection变更前返回既有`local-selection`负ACK，不回声、不假报accepted。
- close/shortcut/tray quit/restart与updater install均经受控前端入口。Rust tray只restore主窗口并emit请求，不再直接exit/restart；若前端不在线则failclosed。更新可先下载，但install前再次核文档屏障，不更换签名/代理或更新机制。
- 退出drain所有观察到的文档写，失败也等待其他队列settle并保原恢复诊断；之后检查pending/input epoch、draft身份/revision、write epoch，再在异步放弃dirty确认和settings flush之后重复核验。任何期间新输入、新save或新draft都拒绝；SaveAs副本不清原dirty。确认是显式放弃退出，不是自动保存所有文档。
- 最终host动作开始后main root临时inert防原生销毁间隙继续输入；IPC失败恢复交互，成功保持到退出。仅在正常主WebView中执行，不改变多实例、草稿权威或系统策略；强杀/断电仍非可阻止或持久恢复证明。

本切片新增实际控件与入口事件/状态机测试，以及真实hook/store/patch/save链、微任务/写等待/确认/更新矩阵。测试mock仅原生IPC/对话框、React调度和展示，不复制接受状态机。固定候选SHA及准确CI见阶段报告，**原生React StrictMode、真实IME/焦点、tray/close/更新安装均未验收**；客户参数、合并/发布仍禁止，PR维持Draft。

后续仍包含完整A预算/canonical、A3单卡、A4公式/排序、A5现crate内部host隔离、copy服务自身partial故障与A6完整冻结，不因本切片暗减。

## 当前总逻辑文本预算（实现待固定独审）

生产仍只有一个主WebView `useDocumentStore`；同模块factory仅隔离测试限额/状态，UI不创建第二草稿权威。接纳前核全store **64MiB内容去重的逻辑UTF16载荷**，每个已接受文本至多32MiB UTF16，已有每向history100步/8MiB及16会话上限继续保留。current、saved、initial、past、future中的相等primitive字符串值计一次，加载ticket引用旧session、解析timer/进行中/最新pending以及save/SaveAs在途snapshot也以有界reservation计入；最多64个reservation，不建立未界定的正文等待队列。

新会话/扩展超额时只尝试淘汰clean、无reader、无在途lease的其他会话；找不到则原子拒绝发布，既有dirty、mounted、history及baseline对象不变，尝试过的候选淘汰不触发资源释放。baseline回收订阅只在实际state publication后释放不再采用的token；加载输家/容量拒绝仍由各自finally释放自己未采用lease。解析/读调用取消或卸载不提前清除仍被invoke持有的文本reservation，真正settle后才释放；保存snapshot预留保证R ACK推进savedText无需另找预算，R+1仍按原合同dirty。

过大全文在差分adapter前拒绝；字段patch在join结果前按验证的span长度拒绝。容量错误回实际accept=false与既有本地化capacity提示，不把拒绝伪报ACK，也不自动截短/清除用户输入；控件本地未接受文本仍保留，用户可取消或自行保留恢复。普通多控件flush仍顺序接受而非跨控件原子回滚。

**不宣称硬heap上限**：primitive相等无法证明底层物理共享，JS rope/substring、React旧render闭包、编码IPC副本、尚未接受的DOM/控件大输入不由该数字硬限；Rust原磁盘baseline、内存parse cache仍使用各自原预算。本切片未测实际MB下降或原生renderer内存，也未把“逻辑去重”当实际分配去重。

按D老板批准的三里程碑，本批只闭当前R3/预算与编辑-解析-保存-退出，形成M1候选交独审；**canonical session alias未开始，raw路径/大小写/链接/file-ID边界未改善**，不能用本批budget宣称同文件多路径已统一。M2保留canonical、A3–A5及copy故障等原A全部剩余范围，M3集中完整候选原生与遗留决策；当前仍Draft，不称完整A验收。

## A3 NS Probability 首个有限候选（2026-12-24）

精确 base 为 `eab52895ff91bac863208669ed530621c13f9dac`，Orca 新隔离分支 `diamond-cz/m2-a3-ns-probability`；M1 出包/原生不再串行阻塞本业务切片。仅接 `nsProb` 真实入口，View/controller/source patch/纯 projection 与剩余耦合见 [架构说明](ARCHITECTURE.md#a3-首个有限纵切ns-probability)。不修改 Rust、YAML、manifest/lock、其他 NS/HS 的业务控制器或 canonical/A4/A5。

- 相关既有测试先记录为 Node 22 `150/150`；收敛定向（加新 golden/完整模块事件链/架构约束）`164/164`。
- 同一次最终自动发现的完整 Node 回归 `419/419`，以 `--test-concurrency=1` 串行低并发执行；`tsc --noEmit`、`sync-version.mjs --check`、`git diff --check` 通过。固定提交完整 SHA、实际命令和冻结 clean 状态由 UTF-8 交接报告另记，不在提交中伪造自身 SHA。
- `gh auth status` 首次请求因 `lookup api.github.com: no such host` 失败；同时显示 token invalid，但该 DNS 失败下 token 真伪未定。按协调者指令不重复 auth/push/dispatch、不迁 token/改网络/登录/YAML，由其既有授权服务核精确 SHA 安排 CI；**本候选 Windows CI 尚未执行，无对应运行链接**。
- 实际 React DOM/StrictMode/WebView2 IME、视觉、窗口/退出/安装原生全部未执行；无客户参数、系统改动、merge/release 或 ready 承诺。单卡仍待固定 SHA 独审，不能视为 M2 或完整 A 关闭。

## A4 首子切片：自定义列 storage / 纯表达式边界（2026-12-24）

精确 base `0947f22d586b7715dbea1a2fcda55cdb6fc819f2`，Orca 新隔离分支 `diamond-cz/m2-a4-column-expressions`。仅把实际 TablePane / 独立列配置窗口接到 `features/mtk/isp6s/imageTable/` 的表达式、纯设置与 legacy storage adapter；旧页面模块保留薄 facade，`stateIo.saveImageTableMode` 仍是原保存串行队列与 host 迁移入口，没有第二存储权威或 legacy key 写回/删除。

原公式预算为 trim 后去掉 `=` 的正文 256 UTF-16 code units / 64 tokens，递归随消耗 token 自然有界；本次没有新增长度/深度拒绝。原 raw key 与 AEGain 特判不受公式 tokenizer 预算限制，不趁拆分收紧。四则、函数大小写/arity/precedence、join/list 嵌套与中英文引号、六位舍入及负零、缺失/NaN/Infinity 显示、依赖首次顺序去重均保持；旧 recognition 与渲染对 abs/log2 多参数的差异、无效算术公式的词法依赖键继续兼容。AST 先编译后求值，因此语法非法的公式不再为了最终显示 `-` 而调用部分 lookup；生产 lookup 仍是原只读字段/alias 查询，合法公式的重复 lookup、顺序及缺失短路也有 golden 对照。

改动前相关真实模块/配置/排序/架构基线 `40/40`。golden 由 base 完整原模块实际加载捕获，不以复制公式当 oracle；新增覆盖纯 compile/evaluate/keys、旧数据合法/损坏/无存储/getter 与 getItem 抛错、失败恢复、长度/token/嵌套边界、真实列配置窗口编辑→recognition→原 stateIo 保存/flush 的完整模块链与现 TablePane renderer/alias。另对 base 完整模块做固定 seed 的 12,000 输入差分（recognition/keys/text），不是代用实现。收敛定向 `49/49`；同一次最终自动发现完整 Node `428/428`（41 个文件，`--test-concurrency=1`），`tsc --noEmit` / 版本检查 / diff-check 通过。AST 自审确认两个页面 95 个非 import 顶层声明及 20 个移出的 storage/settings 声明均未改变；准确冻结 SHA 与远端结果在交接报告记录。

**未交付**：排序比较规则与调度仍留原 `imageTableSort.ts` / TablePane，未改 missing-last、平手原序、1024 分块/单 active+latest pending、图片限流/缓存；canonical、A5、其他卡片与输入/DocumentSession/保存退出合同未动。真实 React DOM/StrictMode/WebView2、桌面视觉/安装/退出均未验，不能称 A4 全部、M2 或完整 A 通过；本地无 Cargo/frontend/Tauri build、新依赖或客户文件。

## A4 后继有限片：排序规则 / loader 边界（2026-12-24）

Orca 新后继隔离区/分支 `m2-a4-sort-boundary` / `diamond-cz/m2-a4-sort-boundary`，显式 base `42d6a6983f3acbd1ed421258f433f2c3ae4ec06b`（parent `8efefaec42ef80921036989c85770fa841b34fae`）；原 PR3 分支冻结未切换/重写。前片 8ef 业务独审与 42d6 fixture/准确 CI 接受由协调者通知，本 worker 不复查旧 run，也不拿旧绿验证本新候选。

仅把完整原模块的 `parseImageSortNumber` / `sortImageRows` 与 `createImageTableSortLoader` 分别原样迁到 feature `sortRules.ts` / `sortLoader.ts`，TablePane 实际直接消费、旧模块为 facade。原 `i` / entries 引用 + metadata revision / source key 三层身份、展示 gate、missing-last/平手原 i、1024 分块、单 active + latest、单列 8N/方向复用不重读、取消不能 abort 已开始 invoke 均不改；未新建缓存/全局任务/权威或重写公式/UI。

改前原相关基线 `49/49`。先完整原模块实际生成 59 个 parser case、64 组筛选/乱序 source-index dataset 与非有限/负零/极值 scalar golden，再新增完整 loader 的可控 Promise 与真实 TablePane initializer/effect依赖/gate、pick/current/heatmap滚动身份 scoped 适配测试。收敛定向 `64/64`，同一次最终自动发现完整 Node `443/443`（44 文件、`--test-concurrency=1`）、`tsc --noEmit` / 版本 / staged diff-check 通过；自审确认原三函数 AST、TablePane 83 个非import顶层声明与原四测试本体不变。固定 SHA 与远端结果见交棒报告；测试不等同完整 React DOM/StrictMode/WebView2 或实际大目录性能/内存测量。

本片不修改 Rust/fixture、manifest/lock/YAML、旧 A3/M1/tool/main 或 PR3，未运行本地 Cargo/frontend/Tauri build。排序规则/调度的有限职责边界已形成候选，但其新 SHA 独审/CI/原生未满足前不称通过，不能以这两个有限 A4 切片宣称整个 TablePane、M2 或完整 A 完成；canonical、A5必要边界、保存副本故障等原余项保留；其他卡耦合按监督核准不列本期必拆。

## C1 首有限候选：resolve → 有限共享 load → canonical session（2026-12-24）

Orca后继区 `m2-c1-canonical-session`、分支 `diamond-cz/m2-c1-canonical-session`，显式base `762a25039dfb9b018137a45b476845c782f612b0`；原排序PR4冻结。新增现crate/typed IPC窄 `resolve_document_file`，只解析现存regular文件、不读正文或分配baseline。hook按OS确实相同的canonical结果加入原store的同generation/previous-session在途load，同一活跃接纳只一次正文read；alias仅每reader本地轻量路由，不另建草稿store或完成缓存。

实际open返回绑定不符则拒adopt并释放自己的lease；取消/最后reader退出/新generation、peer更新、旧read/parse/ACK继续受原票据与版本保护。原64MiB总逻辑文本/32MiB单文本、16会话、历史与64在途reservation不提高，resolve也接原有限接纳；dirty/reader保护与无投机淘汰不变。ImagePane展示alias和disk/parse身份分开，保存只用原baseline canonical/token；SaveAs仍副本、既有target/source保护不改。

改前相关真实模块基线110/110；新增完整hook/store/typed文件服务gates与实际ImagePane binding、Rust TEMP路径/保护fixtures。原reader测试从“两个消费者必有两次磁盘read”的旧假设改为同一load，并保留其存活reader、最后退出、不同previous session、失败恢复、lease与旧finally门禁；新增resolve异步阶段用确定性microtask推进，不靠sleep/skip。收敛定向124/124；同一次最终自动发现全Node457/457（45文件、concurrency=1），tsc/version、适用Rust文件rustfmt与staged diff-check通过。准确候选SHA见交棒报告，本地没有Cargo/原生测试；lib.rs仅增加命令注册，不扩散其历史整文件格式。

**不是全canonical完成**：只合并OS可证相同canonical路径，Windows不全量lowercase；实际case-sensitive目录、symlink/junction可用性按CI/原生证据逐项记。hardlink/file-ID等价与atomic replace拆链接语义未实现，不能猜相同内容即同文件，也不承诺所有hardlink保存；不可证明时不合并，已知分裂dirty拒冲突保两份历史。不存在源保原session/诊断、两进程仍独立、磁盘TOCTOU非CAS等边界保留。完整case/hardlink-canonical、A5必要host边界、copy自身故障与M3原生/集成仍在原A范围；其余卡片耦合不再列本期必须重拆。

## A5 首有限候选：HiViewer source / sequence admission（2026-12-24）

Orca后继区/分支 `m2-a5-sync-admission` / `diamond-cz/m2-a5-sync-admission`，显式base `9d8fc5075f9954f1c49a6851246e27ab888b95be`（parent392574...）；原PR5冻结。仅把原 `image_sync/mod.rs` 中source容量/stale-sequence决定原样提到同目录 `admission.rs`，纯层只读借用原connection Map，无Tauri/State/Channel/Tokio。Map与sequence推进、hub pending、emit/timeout/writer全留原owner；sequence仍先推进后reserve/emit，不改变busy/失败重试、accepted ACK或32源合同。protocol已有校验与command薄层不重拆。

提取前相关Node基线37/37（前端/入口/架构），完整原host/协议与原hub fixture已保存用于静态对照；Rust原行为golden本地不能执行，未伪报Rust基线。新Node只做3项源边界核对，不是Rust解释器；Rust新增7项纯规则/协议golden和真实hub/oneshot生命周期回归，保原2项hub断言。收敛Node40/40；同一次最终自动发现完整Node464/464（46文件，concurrency=1）、tsc/version、适用rustfmt与staged diff-check通过；固定SHA及准确新CI另见交棒报告，无本地Cargo/前端Tauri构建或原生应用。

A5本刀不扩展wire/IPC/权限/TOML/缓存/限流/取消，也不代表error/paths/metadata全部完成；完整canonical case/hardlink/file-ID/atomic replacement保存语义、copy自身partial及M3原范围保持。旧C1/P2独审和准确CI接受由协调者通知，本worker未查询旧run，不拿旧绿背书本新Rust候选。

## A5 后继有限候选：StateStore host bootstrap（2026-12-24）

Orca后继区/分支 `m2-a5-state-bootstrap` / `diamond-cz/m2-a5-state-bootstrap`，显式base `ea9ef72378eeab48ef4813e268bdd420afcff0c0`；旧PR6/5冻结。只三生产文件：state_file移除AppHandle bootstrap，state.rs既有AppState host wrapper承接路径装配及私有具体参数入口，lib实际调用新入口且snapshot shortcuts→new/manage顺序不变。原load_development/load_paths/migration与200ms runtime、writer/flush原文不改；不造全局AppPaths/权限/错误框架。

提取前相关Node31/31；原完整state_file/state/lib静态snapshot用于后续原文比较，无本地Rust基线冒认。新Node4项只验证完整服务不变、debug/release参数分派同原、真实lib启动/原构造及保留runtime边界，Rust新增6项TEMP host参数/实际StateStore回归待精确CI；现workspace_persistence（含并发flush、blocked-parent fallback、legacy及坏TOML）与state_file原两测试保留，opt-in本地配置迁移ignore不擅启用。收敛35/35、同一次最终自动发现完整Node468/468（47文件、concurrency=1）、tsc/version、state.rs rustfmt及staged diff-check通过；原state_file/lib整文件format基线差异保留，固定SHA/远端另记。

本片只移bootstrap，不迁runtime/error/metadata，不扩fullcase/hardlink/file-ID/copy，未本地Cargo/frontend/Tauri build或操作app/真实用户配置。state_file/lib历史整文件rustfmt差异开工已存在，不为格式扩散；state.rs新增/修改代码格式静态通过与原文检查分开记录。无完整A5/M2/A通过声明。

## A5 后继有限候选：metadata_source leaf error（2026-12-24）

Orca后继区/分支 `m2-a5-metadata-error` / `diamond-cz/m2-a5-metadata-error`，显式base `45b9f21b1935e5e5249d32b62dfbb5554d225908`；原PR7冻结，19aa编译失败历史不抹除，45b9接受由协调者通知，本worker不复查旧run。

仅metadata_source.rs/error.rs/image_scan/mod.rs三生产文件：leaf只所需Io/Invalid/NotFound/Other＋From<io>，host显式From映回原AppError变体，mod仅crate可见重导出。不全局替AppError/改DocumentResponse或Serialize，原prepared/compat路径/16MiB/UTF8/cache/progress/native decode原样。原read_jpeg为io::Result、decoder为Result<_,String>，mod/exif全部直接caller以原问号/leaf内部链可合法适配，无需扩大调用者或新抽象；新SHA仍须Rust CI确认类型/行为。

原相关Node57/57；完整父Git对象静态snapshot及固定错误golden先锁定，再新增原文/依赖方向/caller适配4项静态，收敛61/61；同一次最终自动发现完整Node473/473（48文件、concurrency=1），tsc/version、leaf/error文件rustfmt与staged diff-check通过。真实Rust TEMP/host mapping共10项新测试待精确CI，本地禁Cargo、不冒认Rust基线；image_scan/mod仅一行重导出，不扩散原整file格式。准确固定SHA与远端见交棒报告。原batch错误项warn/空map不整批失败、缓存代次及Channel/限流/执行器各owner未动。

本片仅leaf error出向依赖，不称所有metadata/leaf独立crate纯化、runtime已解或A5/M2/A完成。fullcase/hardlink/file-ID/atomic replacement保存语义、copy自身partial和M3等原清单保留；无新权限/crate/依赖/YAML、真实app/系统客户或本地build操作。

## A5 后继有限候选：StateStore runtime host owner（2026-12-24）

Orca后继区/branch `m2-a5-state-runtime` / `diamond-cz/m2-a5-state-runtime`，显式base `26f51a4356fa141beb1d529366355e678d52635a`；原PR8冻结。先核所有实际schedule/flush caller，确认六生产文件闭环并已回协调者：state_file同步mutation/write、state.rs唯一StateRuntime/cancel槽与原store Arc、三command只写/flush路由、lib退出flush；不全面迁移command或新建executor/trait。

原锁下abort旧→200ms排程→存handle、flush同槽锁abort再write、service writer互斥及mutation成功才schedule不变；所有读者仍同state_store，路径/TOML/错误/退出授权顺序不动。原workspace与state两并发测试只换实际host异步API，所有原业务断言保留，bootstrap6原文不变；新增6Rust真实runtime/任务/锁/TEMP测试待准确CI，禁止本地Cargo。

改前相关Node36/36；新4项原完整父源码/实际caller/原测试断言静态比较，不解释Rust为JS，收敛40/40。一次最终自动发现完整Node477/477（49文件、concurrency=1）、tsc/version、新state.rs rustfmt与staged diff-check通过；新6项Rust真实运行待精确CI，准确固定SHA/远端见交棒报告。原文件历史整file格式不扩散；无新依赖/权限/YAML/UI/schema/metadata缓存队列、fullcase/hardlink/copy等混改，不称A5/M2/A全完。A3明确授权为一张NS或HS卡，NS Probability已交；其他卡仍留大视图是事实，监督已按原授权核准不属本期必拆，不再等待或自行扩为全卡重写。

## Copy服务自身partial候选（2026-12-24）

Orca后继区/branch `m2-copy-partial` / `diamond-cz/m2-copy-partial`，显式base `2d7d6adc941a4ad39e3dbed1c327c938c0c63ea8`；旧PR9冻结。DocumentFiles copy原流程增加局部具体operation seam，复用原safe_replace::commit真实backup/replace闭包，生产默认仍原write+sync、no-clobber hard_link、cleanup，非全局fault/trait或第二copy实现。新Rust13项完整服务TEMP覆盖新/已有目标的post-write、备份完成/commit前、删除/改名的partial后置条件、实际replace后返回错误、成功commit但cleanup失败、no-clobber/外改、预算/lease释放与fresh prepare；本地禁Cargo，执行需准确新CI。

必要最小修复：copy在commit前失败且删除自有temp也失败时，原let_=忽略清理会隐去仍存artifact；现仅该分支用既有recovery_required与真实仍存的自有temp路径返回并pin同target lease，primary native_code始终原operation（没有仍None），cleanup原生码仅明确标辅助message，不混字段。正常cleanup语义、成功commit cleanup-warning仍成功均不变，不假报target已坏/已提交。

Pin严格同token，前端finally释放后旧token失效，磁盘材料不删；再次prepare是新快照授权，重新冲突/no-clobber/预算，不是持久跨按钮禁用。partial若目标消失，新prepare按new-target，**不自动恢复旧target**；旧target备份/新replacement和source原文件各明确保留供检查。现UI恢复文案保主码+路径/勿自动重试说明，span仅以title合并两个已有非空诊断全文，保原可视优先级/布局/翻译；真实lookup拒绝后SaveAs恢复错误也不再遮掉hover中的路径；辅助detail在response/Error.detail，现模板不展示，不冒称用户可复制/键盘或原生hover已验。

原Node基线40/40；新增真实hook/operation+typed错误→原template→SaveAs catch→实际span/title与静态原文检查，中间7bd174候选收敛48/48、一次完整自动发现Node485/485（50文件、concurrency=1），tsc/version、受影响Rust rustfmt及staged diff-check通过；集中自审另补prior lookup error遮蔽hover的真实组件红绿，以同PR普通追加只修title组合，最终再相关48/48及tsc/version/diff，不重复无关全集；新13项Rust本地未编译运行，单一SHA/准确CI见报告。无新持久恢复索引/权限/依赖，copy编码/BOM/混合换行/安全提交原策略与原tests保留，fullcase/hardlink/atomic replace、单一集成/主app制品notice/M3欠账不减。

## 唯一隔离集成候选（2026-12-24，非合入main）

仅在 `diamond-cz/plan-a-integration` 将累计S=`10e91391a23e1e757f690748170ace6d088780e5` 与本次协调者实时refs API固定M=`b9341091a023ed663c1df1bd29417be25f20085f` 一次合成。共同祖先 `00d3627fdd643d8803414dd332e8cb63c6e89ad0`；M独有25a803/a91c583/b934三提交实际为v0.2.20版本/说明、发布校验证据与清理工具文档，没有新增业务源码或布局差异。保main五份版本/锁与changelog/README/clean工具，保S全部应用合同；唯一实际冲突是IMPLEMENTATION_LESSONS并行新增，双方完整保留。

本次不增加业务拆分、不逐PR重复merge、不改main/旧PR/树，产品代码TS/TSX与Rust服务均以S为准且精确原文核对，main独有文件精确M核对。一次完整Node499/499（51文件、concurrency=1）及tsc/version/diff通过；源保真核237份TS/TSX/Rust与原50份Node测试等S，main九文件等M，依赖条目不变。冻结提交完整SHA、父链、新准确CI与独审状态由报告记录；旧分片绿不能代I，禁止本地Cargo/frontend/Tauri build/运行真实app。

本期A3单卡已按监督原授权核准，其他卡残余不作必拆；完整case/hardlink与atomic replace成功事实仍UNVERIFIED、不可用错误PInvoke结果改产品。单一I还需准确WindowsCI/独审、准确主app产物与notice/已知工具失败收口及M3有限原生，不能称完整A/M2验收或ready。owner后置许可旧树清理只在本I接受后，逐树核无active/未决/用户dirty独有内容、引用可恢复，再用Orca安全删除；main/integration保留，M1工具独有未集成提交/脏材料先保留列原因，当前不删任何树。

## 下一切片顺序

1. 完成当前lease/SaveAs固定SHA的Windows CI，补齐安全支持范围与拒绝策略；扩大故障矩阵时只用TEMP，不借绿CI解除客户数据禁用。
2. 核已交NS卡及共享输入/事务入口的最终证据，关闭copy自身partial-failure确定性服务链/lease恢复测试；不因其他卡仍耦合新增本期全卡重写，也不把公共helper通过当完整链路通过。
3. 控件IME/数值暂态的保存前、离页、关闭和更新屏障；完整session身份/总草稿字节预算/canonical alias合同，保现文档唯一权威。
4. 关闭已交NS单卡、A4公式/排序、必要A5边界的固定证据与真实遗留缺陷，形成单一完整A6候选并独立/原生验收；不为架构审美滚动增加全仓纯化。

每个切片独立审查和提交；以上清单不得因为首切片完成而标记完整 A 已完成。
