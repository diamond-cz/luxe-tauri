# 方案 A：实施与验收清单

## 范围与基线

只实施 React + Tauri 的渐进优化，不新增共享 crate，不迁移 UI 宿主，不整体迁移 TS 算法或会话权威到 Rust。

- 基线：`00d3627fdd643d8803414dd332e8cb63c6e89ad0`，既有第一批 AE 计算/测试/文档重构已提交。
- 隔离分支：`feat/plan-a-document-session`；不在 main 开发，不合并或发版。
- 本地 Rust 仅静态检查，编译/行为测试由 CI 验证；桌面验收另行记录。

## 完整阶段清单

| 阶段 | 范围 | 当前状态 |
| --- | --- | --- |
| A0 | 最新基线、规则、统一测试发现、既有重构确认 | 已核对；Node 22 基线 297/297，类型/版本检查通过 |
| A1 | 主 WebView 唯一 DocumentSession、跨页草稿、revision、dirty、事务 undo/redo、内存解析和版本化 patch | **部分实现**：真实源码及字段编辑入口接入单一前端会话；内存解析和完整 stale patch 合同待做 |
| A2 | 磁盘 token、编码/BOM/换行、安全原子保存、外部冲突和保存期间编辑 | **首切片已实现，CI/原生未验**：open/save DTO、精确字节基线、严格预编码、同目录 temp 与 Windows ReplaceFileW、保存队列/session incarnation；SaveAs、输入屏障及完整故障矩阵待做 |
| A3 | 一个 NS/HS 卡片拆 View/controller/patch/chart projection | 待做，不改变数值结果和布局 |
| A4 | 自定义列存储 adapter、受限 AST/求值，排序规则与调度分离 | 待做，保原排序/限流合同 |
| A5 | 现 Rust crate 内部隔离 domain error/paths/services 与 Tauri 适配 | 待做，保缓存/取消/去重和 HiViewer 安全 ACK |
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
| 外部冲突、安全原子替换、UTF-8/BOM/UTF-16/GBK 实际写入故障 | 待 A2 和 Windows CI，未实现/未执行新增验证 |
| 版本化内存 parse/patch、临时解析文件移除 | 待 A1 后续，本切片仍沿用既有临时解析路径 |
| 全入口审计、IME 未提交状态关闭/切页屏障、退出保存确认 | 待做，不能以接入 hook 等同完整完成 |
| 图片取消/缓存预算、HiViewer ACK | 本切片不改实现；既有 Node 回归覆盖部分合同，原生行为未验收 |
| Tauri 窗口截图、实际路由/跨屏/中文输入与安装包交互 | 未执行，等待 CI 产物或授权现成运行版本 |

## A2 首切片（非完整 A2 验收）

`document_files.rs` 仅保留磁盘原字节和编码基线，不保留可编辑草稿或撤销历史。open 返回 canonical_path、text、disk_token、encoding、newline；save 返回新 token，错误是结构化 status/code/message。token 为进程内唯一序号，并通过保留的原字节做精确比较，不新增摘要/密码算法依赖。基线最多 32 项、总原字节 64 MiB，单源码 16 MiB；旧 clean 会话淘汰后释放对应 token，极端取消/失败读取残留仍受此容量限制，完整 lease/refcount 后续治理。

实际源码保存入口改走有 token 的服务：严格编码完成后同目录 create_new 临时写、sync_all、提交前再次比较原字节，Windows 使用既有 windows 依赖的 ReplaceFileW，不先删除原文件。失败清理仅限本次创建的 temp；拒绝只读目标。混合换行在行数不变时逐行保留，增删行时拒绝并提示另存副本，不无声规范化源文件。UTF-8/BOM/UTF-16/GBK 复用原严格编码实现。基线保留的是原磁盘事实，不是 Rust 会话权威。

前端同 canonical 路径保存串行，单路径最多 8、全局最多 32 在途/排队写，估算文本上限 64 MiB；队列启动时取最新已确认 token，捕获文本 snapshot 不被后续编辑改变。不可重用 sessionId 加 loadVersion 拒绝淘汰重开后的旧 ACK；字段/text 回调捕获渲染版本，不再取最新 revision 为旧全文背书。新文件错误文案补齐现有五语言，不改变语言列表。

安全边界：提交前 token 检查和替换不是对不合作外部进程的 OS compare-and-swap，仍有外部竞态；原子替换不等于断电持久保证。未引入全盘 watcher、未改变多实例或发行机制；SaveAs 当前仍沿用旧接口，不能将本切片称为所有写入口均原子保存。内存 parse/patch、未提交 IME/关闭/更新屏障、全局草稿字节预算、路径别名合并仍明确待做。

本地 Node 22 类型/版本与 322/322 测试通过；Rust 新增的 TEMP 原字节冲突、混合换行、失败 commit 清理重试、BOM/UTF-16 和 GBK 不能编码测试仅提交 CI，未本地编译/执行。修改 Rust 文件 rustfmt 检查通过；lib.rs 整体已有基线格式差异，不为格式化扩散修改。真实 ReplaceFileW/ACL/磁盘满/原生交互尚未验收。

## 下一切片顺序

1. 明确 open/save DTO：磁盘基线 token、编码/BOM/换行、保存 snapshot 和错误合同；保持 TS 会话唯一权威。
2. Rust 同目录临时写、严格预编码、提交前冲突复核和 Windows 替换，TEMP/fixtures 故障测试；说明不合作写者的剩余竞态，不能承诺 OS 级 CAS。
3. 前端同文件保存串行化、stale ACK/加载身份保护、保存前待提交输入屏障。
4. 用既有 `parser::parse_source` 代替临时文件草稿解析，字段地址携带 parse revision、expected token 和 UTF-8 范围；再继续 A3–A5。

每个切片独立审查和提交；以上清单不得因为首切片完成而标记完整 A 已完成。
