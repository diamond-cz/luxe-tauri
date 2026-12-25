# 工具链与包管理器

## 当前决策

保留 **npm 11.12.1**，将开发与 CI Node 基线统一为 **24.15.0**。本次不迁移 pnpm/Yarn、不更换运行时依赖、不改变应用版本或 Rust 工具链。

| 项目 | 权威入口 | 约束 |
| --- | --- | --- |
| Node | 根目录 `.node-version` | 24.15.0；四条工作流读取该文件，固定历史源审计从 `workflow-tool/.node-version` 读取工具侧文件 |
| npm | `package.json#packageManager` | npm@11.12.1；CI 显式安装该版本，不能假设 Node 随附 npm 正好一致 |
| engines | `package.json#engines` / lock 根条目 | 与上述固定版本一致；npm 默认只警告，不等于已强制通过 |
| Node 类型 | `@types/node` 与 package-lock | 24.x；类型包不是运行时安装程序，也不能替代运行验证 |
| 检查 | `npm run toolchain:check` | 同时检查脚本 Node、启动 npm 的 Node、npm user-agent 与清单一致性；错误返回非零 |
| 安装 | `npm ci` | 使用既有 package-lock.json，不混用其他管理器锁文件 |

常规本地流程：

```powershell
node --version
npm --version
npm run toolchain:check
npm ci
npm run typecheck
npm test
npm run version:check
git diff --check
```

不要仅因升级 Node 就把 `tsconfig.json` 的浏览器 target/lib 升为 Node 目标；前端仍运行于 WebView2，Vite target 和 Tauri 权限边界不变。现有 TypeScript 转译测试适配保持，不在本轮改为依赖 Node 新增的 TypeScript 加载语义。

CI 依次读取 Node 版本文件、安装固定 npm、检查工具链、执行锁定安装与原有测试/构建。`l-frontend-audit.yml` 有双源码检出：只从工具目录读取新基线；固定历史应用 L 的源、锁文件及审计身份合同不改。升级运行环境后仍须重新取得该审计结果，旧结果不能当作新 Node 已验。

## Windows 多 Node 启动器问题

本轮发现终端 `node` 为 24.15.0，而 PATH 中 npm 启动器绑定另一安装目录的 24.14.1；此外该目录自带 npm CLI 为 11.11.0，全局 prefix 内 npm 为 11.12.1。因此 `node --version`、`npm --version` 都看似符合，也不代表 npm 本身运行在正确 Node 上。

只检查必要路径，不输出整份环境（可能含凭据）：

```powershell
Get-Command node,npm -All
node -p "process.execPath"
npm run env --silent | Select-String '^npm_(execpath|node_execpath)='
```

优先用现有版本管理器/PATH 管理统一安装；本项目不会自动改写全局 Node、用户 PATH 或其他项目环境。临时验证可让正确的 Node 显式执行已安装的固定 npm CLI：

```powershell
$npmCli = (npm run env --silent | Select-String '^npm_execpath=').Line -replace '^npm_execpath=', ''
node $npmCli run toolchain:check
node $npmCli ci
node $npmCli test
```

这些命令的前提是 `node` 确为 24.15.0、所选 npm CLI 为 11.12.1；检查脚本会拒绝不匹配。该临时入口不等于已修正系统启动器。

若 Windows `npm ci` 因正在使用的 esbuild/native 模块返回 EPERM，不要为安装依赖终止用户进程或提权删除；待用户关闭相应任务后重试，或在独立临时目录验证锁定安装。使用 `npm install --ignore-scripts` 恢复依赖不等于 `npm ci`/安装脚本已经通过，须单独记录，并检查锁文件未发生非预期升级。本轮不在本地运行前端打包或 Rust/Tauri 编译。

## npm / pnpm / Yarn 对比

| 维度 | npm | pnpm | Yarn（现代版本） |
| --- | --- | --- | --- |
| 当前接入成本 | 已有 lock、npm scripts、Tauri beforeBuildCommand、CI npm cache；成本最低 | 需迁移 lock、CI/cache/命令、核对依赖解析和安装脚本策略 | 需选定 PnP 或 node-modules linker，再迁移 lock/CI/命令 |
| 依赖布局 | 常规 node_modules，兼容当前固定物理路径工具 | 内容寻址存储 + 链接，通常能减少多项目重复占用；更严格的布局可能暴露隐式依赖 | PnP 不提供普通 node_modules；node-modules 模式可降低兼容风险，但不消除迁移工作 |
| 隐式依赖约束 | hoist 后可能偶然访问未声明包，靠声明审查/测试约束 | 默认隔离更严格，有利于发现幽灵依赖 | PnP 约束强；node-modules 模式取决于布局设置 |
| 可复现安装 | npm ci + 单一锁文件 + 固定 Node/npm | pnpm install --frozen-lockfile + 固定版本 | yarn install --immutable + 固定版本/配置 |
| 多包 workspace | 支持；当前没有需要治理的 JS 多包 workspace | 大规模 JS workspace/多仓共用存储时很有吸引力 | 支持 workspace；需要团队接受相应工具约定 |
| 本项目特殊风险 | 存量测试和脚本已经适配 | 需验证 node_modules 物理路径、Tauri CLI、Windows 链接、审计工具的包来源身份 | PnP 对直接访问 node_modules 的源码审计/CLI 工具改造更大；可选 node-modules 模式 |
| 性能结论 | 本轮未测安装基准 | 不承诺具体提速/节省百分比 | 不承诺具体提速/节省百分比 |

**结论：当前用 npm 更合适。** 当前主要维护成本来自业务大组件和跨层编排，没有安装速度或 JS 多包依赖治理的测量证据支持此时迁移。插件含 Rust 原生工程，不因此自动成为 npm workspace。

当出现多个独立 JS 包、多仓重复依赖占用明显、或确有安装耗时瓶颈时，可另立 pnpm 迁移任务：先在独立分支用同机冷/热安装、磁盘占用、完整测试、固定源审计和 CI 安装包作对比，再决定。不要同时维护 package-lock.json 与 pnpm-lock.yaml/yarn.lock，不把包管理器迁移混入业务 P1 重构。
