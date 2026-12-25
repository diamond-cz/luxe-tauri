# 已取消出包事项的工具源码存档

本目录保存历史W与中断W2的工具源码，不恢复出包事项11，也不提供构建、
许可调查、分发排除证明或运行主应用的授权。应用修复已通过PR11合入main；
本次只是整理剩余本地工具代码，原应用`src/`、版本、依赖/锁、配置和工作流
均不因这次整理而更改。

## 明确不执行

`tool-policy.mjs`将状态固定为`cancelled-source-archive`。以下所有运行入口
首先抛出`ERR_LUXE_AUDIT_CANCELLED`，早于目标Vite加载或源码/输出访问：

- source-guard直接CLI入口（历史manual workflow的第一个工具步骤）；
- 已激活的Node preload（在调用程序执行前拒绝）；
- Vite config wrapper工厂；
- observer工厂。

没有新增开关或环境变量可以解除此门禁，也不修改Actions权限、可见性、
YAML触发规则或发布策略。原manual-only资格workflow保留为历史定义，
不是可恢复的包入口；即使有人误触，工具预检先失败，不继续npm安装/构建。
本次不会dispatch、运行Vite/Rollup、Cargo任一命令、生成ZIP或运行exe。

## 保存的代码及证据层级

- `frontend-audit.mjs`是纯schema2三态判定器：target generation明确false、
  scope/来源/派生闭包/插件契约及输出清单等必要证据不齐就indeterminate；
  目标直接复制/map为included，二者都不可放行。
- 正常生成HTML/已验证helper不会仅因不是单文件字节副本就必unknown；
  这修正旧schema1过严oracle，但**不意味着真实bundle已被验证排除**。
- 合成测试中的`contractVerified`等true仅为明确fixture前提，不是实际配置、
  插件来源或分发物已经审核。纯判定器返回excluded也不能绕过上述运行禁用。
- `locked-contract.{json,mjs}`、observer及wrapper保留了中断草稿的有限API
  契约/source hashes与采集思路；**没有宣称它们已通过真实bundler资格验证**。
  未解析query/派生模块、namespace/synthetic/动态入口、非零贡献、未知输出
  通道、map/public文件、缺图/缺chunk或前后hash变更仍必须拒绝。
- `html-package-identity.json`保存精确3.0.1归档成员/SRI/hash数据；
  `finite-notice-associations.json`复用旧6Cargo/4npm来源映射和5份原文hash。
  这些是已核来源数据，不是许可义务全齐的证书，不重启html许可研究。

原4份W2未提交草稿的原始字节和SHA256已经保存在系统TEMP：
`luxe-W2-paused-task_fbd4551fc55f/`及`luxe-W2-paused-proof.json`；
本次保存保留其代码内容并只补取消门禁、schema/测试/说明的有限自洽，
不是丢弃草稿、暗自恢复已取消的完整包流水线或重写历史。

## 允许的本地检查

使用现有Node，只运行自己的纯判定、合成metadata/临时FS以及静态源码测试：

```text
node --test --test-concurrency=1 scripts/native-test/frontend-audit.test.mjs
node --check <本目录每个mjs文件，逐个执行>
```

测试检查schema2正负路径、包身份/归档数据只读hash、取消入口提前拒绝、
caller程序不执行、历史workflow仍manual-only且无发布能力。不会import执行
Vite/Rollup/React插件，不安装校验器，也不重新运行无关业务全集。

本次后续PR仅提交这里的历史工具整理；是否合main由固定SHA的工具限域审查
及准确新CI决定，不能将“原PR11已合”当作新工具提交已经合入。
插件0.1.9保留、不发新版的当前要求继续有效；本次不能借上次main合入的
“单次允许自动发布”外推权限，须按实际新增路径核触发过滤。
主应用测试包已取消，M3/物理alias/hardlink和原生验收边界也不因此改变。
