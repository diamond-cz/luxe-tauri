# 架构与渐进重构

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

## 依赖规则

- 页面可以组合 feature、service、store 和 IPC，但基础设施与业务模型不能反向导入 `views/`（包括类型导入）。
- `ae/model.ts` 仅依赖源码字段的共享类型；`targetCalculations.ts` 仅允许类型导入，不加载 React、Zustand、Tauri、缓存或后台任务。
- MainT/HS/NS/Face/Touch 原有数值精度、无效输入的 `NaN`、零权重、上下界、缺失角点策略和参数/EXIF 区分保持原样。不要在移动代码时顺手“统一”不同公式的边界策略。
- 参数加载和源码编辑仍由既有页面与 IPC 管理；没有新增并行 repository、store 或缓存。共享常量只有一个定义，页面与计算模块共同消费。
- 按需创建目录，不为简单组件生成全套空分层；暂不搬动未建立边界的图片工作区服务。

以上依赖由 `tests/integration/architecture.test.mjs` 检查。其检查范围是导入边界与文档目标存在性，不等于完整循环依赖分析或桌面行为验收。

## 测试入口

`npm test` 和主 CI 均调用 `scripts/run-tests.mjs`。它从 `scripts/`、`src/`、`tests/` 递归收集 `.test.mjs`，跳过符号链接、隐藏目录和依赖/产物目录，排序后以当前 Node 进程版本启动 `node --test`；无测试、发现目录错误、启动失败或测试失败均不得返回成功。`npm run test:list` 可核对清单。

- 纯计算通过 `tests/helpers/load-pure-ts.mjs` 使用锁定 TypeScript 转译并导入完整模块，不提取函数片段，也不挂载 UI。
- 现有 `scripts/face-link-target.test.mjs` 继续覆盖 UI、加载与编辑链；其历史 AST 选择器在需要公式时使用真实业务模块的导出。仍存在 UI 内部声明提取，不能视为全部测试边界已治理。
- `release:test`、`sync:test`、`plugin:test` 仅是兼容旧命令的子集。
- `.test.ps1` 不由 Node 发现器直接执行；已有 Node 包装测试和插件 CI 继续管理它们的平台及原生产物条件。Rust 测试仍由主 CI 执行。

## 已完成与后续边界

本轮完成第一批可独立验收的基础重构：

1. `plugins/` 恢复为实际实现目录，7 份宿主通用文档迁至 `docs/integrations/hiviewer/reference/`，明确未知上游版本和未随附文件。
2. 统一 Node 测试发现和主 CI，纳入原遗漏的同目录测试，增加执行器的失败传播测试。
3. 从页面目录迁出 ISP 类型及配置，服务和 store 不再依赖视图目录。
4. 从 `ChartMapMode.tsx` 原样提取 91 个声明（23 个类型、68 个函数/常量），形成可直接导入测试的 AE 计算边界。没有改变公式、IPC、TOML 或 UI 布局。
5. [公共开发规范](../../CONTRIBUTING.md) 独立于被忽略的本地智能体规则，维护入口进入 [文档索引](../README.md)。

尚未完成，不能计为本轮已交付：

- `ChartMapMode.tsx` 仍很大。下一批先按 NS 或 HS 单卡片的 props/回调边界拆 UI，再提取加载/源码映射和控制 Hook；不同时改变数值算法及生命周期。
- `TablePane.tsx` 的渲染、选择、排序和元数据协调需分别建立边界；图片工作区与图片同步的内聚应继续复用原 store、共享任务与缓存清理。
- Rust `image_scan/mod.rs` 后续再按扫描、预览/缩略图、准备后读取、缓存拆分；公共重导出和清理代次保持稳定，编译/行为测试由 CI 验证。本轮未改 Rust。
- `native/gen/schemas/` 跟踪策略尚未改变；应用/插件安装与桌面交互需要 CI 产物实测。

不要为了表面目录整齐一次性完成剩余迁移。每一批都以类型检查、完整 Node 回归、适用的 CI/桌面验证和真实经验账本为交付边界。
