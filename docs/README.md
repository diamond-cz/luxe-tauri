# 开发维护文档

专题文档按领域维护，项目介绍见[项目 README](../README.md)，所有开发者共享的开发与验证约定见[参与开发](../CONTRIBUTING.md)。

| 领域 | 文档 | 内容 |
| --- | --- | --- |
| 功能 | [ISP7S 独立工作区](features/ISP7S_WORKSPACE.md) | ISP7S AE/Tone 共用图片详情、LTM/TNC 参数匹配、状态/样式/schema 隔离及文件安全与验证限制 |
| 功能 | [Face 表格与热力图](features/FACE_TABLE_HEATMAP.md) | 表格编辑、热力图、Normal Target 的 HS 插值/EXIF来源与图片列表联动约定 |
| 功能 | [ToneMap LCE Target](features/TONE_LCE_TARGET.md) | 顶部双图横向适配、TOML分割比例、公式栏与Target/LVTarget/Prob层级、计算链与验证 |
| 工程 | [ToneTool LCE 曲线分析](engineering/TONE_TOOL_CURVE_ANALYSIS.md) | REA 归档证据、Python 3.5 静态字节码、P/O/Gain、对数上下界和项目实现边界 |
| 功能 | [参数源码编码兼容](features/SOURCE_ENCODING.md) | AE/Tone/CA-LTM 的 GBK/Unicode 加载、统一坐标、保留编码保存及回归验证 |
| 功能 | [应用字体设置](features/FONT_SETTINGS.md) | 界面/等宽字体选择、系统枚举、预览与应用、回退和 TOML 持久化 |
| 功能 | [遥测与 Aptabase MCP](features/TELEMETRY.md) | 零部署启动统计、本机机器码、Debug 验收与 MCP 授权 |
| 功能 | [MTK JPEG 私有 EXIF](features/MTK_NATIVE_EXIF.md) | TOML优先复用、JPEG补缺合并/DP权威覆盖、单一来源、SIMD/有界并发与验证 |
| 性能 | [CPU 与内存维护](performance/MEMORY_RECOVERY.md) | 缓存预算、异步请求隔离、清理入口及验证方法 |
| 性能 | [进程、内存与线程检查](performance/PROCESS_MEMORY_THREAD_AUDIT.md) | 进程归属、1378个历史Crashpad清理、分阶段退出/重启、插件按需建窗与CI循环验收 |
| 性能 | [图片列表排序检查](performance/IMAGE_TABLE_SORT_AUDIT.md) | 排序泄漏边界、1万行组件压力测试、10万行算法基准、分块取消与首排取舍 |
| 配置 | [本地工作状态](config/LOCAL_STATE.md) | 状态文件位置、迁移和开发验证 |
| 工程 | [方案 A 实施与验收](engineering/PLAN_A_PROGRESS.md) | 完整 A0–A6 清单、DocumentSession 首切片、验证与未完成边界 |
| 工程 | [架构与渐进重构](engineering/ARCHITECTURE.md) | 业务模块边界、统一测试发现、已完成迁移与后续拆分范围 |
| 工程 | [工具链与包管理器](engineering/TOOLCHAIN.md) | Node 24.15.0/npm 11.12.1 基线、Windows 启动器排查、npm/pnpm/Yarn 取舍 |
| 工程 | [测试与仓库维护](engineering/MAINTENANCE.md) | 测试 owner/快速子集、历史迁移、生成 schema 例外和长文档维护 |
| 接入 | [HiViewer 接入与参考](integrations/hiviewer/README.md) | LUXE 插件与外部宿主的归属、历史参考来源及版本限制 |
| 工程 | [实现亮点与痛点账本](engineering/IMPLEMENTATION_LESSONS.md) | 可复用方案、实际根因、闭坑条件和验证记录 |
| 工程 | [实现经验导航](engineering/LESSONS_INDEX.md) | 自动生成的按月标题索引，保留原记录和验收边界 |
| 工程 | [证据目录用途与清理](engineering/EVIDENCE_MAINTENANCE.md) | 截图/分析脚本的作用、清理范围、运行影响与历史材料恢复边界 |
| 插件 | [LUXE 图片联动插件安装与验收](../plugins/luxe-image-sync/README.md) | 0.1.9后台桥接与按需窗口、有序退出、卡片更新进度、安装交接与CI发布 |
| 插件 | [HiViewer 插件接口接入与历史改造指南](engineering/HIVIEWER_PLUGIN_INTEGRATION_GUIDE.md) | 2026-11-18新版prepare/commit/complete接线及验收；保留旧宿主生命周期分析，本轮不修改宿主 |

新增专题文档放入对应领域目录，并更新本索引。文档中的 `src/`、`src-tauri/` 等代码路径均相对于项目根目录；Markdown 链接相对于当前文档。根目录保留项目入口、工具约定和构建工具要求的配置文件。
