# LUXE 插件

本目录保存 **LUXE 为外部宿主提供的插件实现**，不是 HiViewer 插件宿主、SDK 或示例库。

| 路径 | 用途 |
| --- | --- |
| [luxe-image-sync/](luxe-image-sync/README.md) | Windows x64 图片联动插件：HiViewer 快照接入、LUXE Named Pipe 桥接、状态窗口和插件更新 |
| `tools/image-sync-client.mjs` | 联动协议诊断客户端 |

## 开发与验证

在 **LUXE 仓库根目录**执行：

```powershell
npm ci
npm test
npm run plugin:test
```

`npm test` 运行统一的 Node 测试；`plugin:test` 保留为插件相关的快速子集。原生插件编译、生命周期测试和 `.hvp` 打包由 `.github/workflows/plugin.yml` 执行。没有 CI 生成的原生二进制时，不运行依赖该二进制的打包/桌面验收命令。

安装、版本与更新边界以[实际插件说明](luxe-image-sync/README.md)为准；构建成功不代表安装和双向联动已验收。

## 宿主接口参考

原先混放在这里的 HiViewer 通用文档已迁至 [HiViewer 接入与参考](../docs/integrations/hiviewer/README.md)。其中的 `plugins/sdk/`、`plugins/examples/`、`src/hiviewer/plugins/` 等路径属于外部宿主，不是 LUXE 缺失的目录；宿主工具链也不能替代 LUXE 的工具链。

插件的 `native/gen/schemas/` 四份历史快照继续跟踪，仅作兼容/编辑器参考；其他 gen 输出由明确的忽略规则排除。权限维护入口仍为 `native/capabilities/`、配置和锁文件，不手改生成快照扩权。本轮不删除快照或改打包输入；来源、后续移除门槛和测试入口见 [测试与仓库维护](../docs/engineering/MAINTENANCE.md#生成文件跟踪策略)。
