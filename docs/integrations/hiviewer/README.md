# HiViewer 接入与参考

LUXE 是独立的 Tauri 应用；HiViewer 是外部插件宿主。本仓库只实现图片联动插件，不包含宿主 SDK、插件中心或通用示例项目。

## 当前维护入口

- [LUXE 插件目录](../../../plugins/README.md)
- [图片联动插件：安装、版本与验收](../../../plugins/luxe-image-sync/README.md)
- [接入与历史改造指南](../../engineering/HIVIEWER_PLUGIN_INTEGRATION_GUIDE.md)

实际协议以 `src/types/imageSync.ts`、`src-tauri/src/image_sync/`、`plugins/luxe-image-sync/` 和相应测试为准。插件版本独立于应用版本；宿主声明的能力不等于已在目标安装包中验证。

## 外部历史参考

以下文档从本仓库原 `plugins/` 目录迁入。**原始上游仓库 URL、提交号与采集日期未记录，不能作为当前宿主实现或兼容版本的证明**。文内若声明 API/工具链版本，仅代表该快照；后续更新应补记真实来源与对应提交。

| 快照 | 适用边界 |
| --- | --- |
| [宿主开发入口](reference/README.md) | 快照自述 Host API 1.0.0、manifestVersion/apiVersion 1；非 LUXE 开发规范 |
| [Host API v1](reference/api-v1.md) | 宿主 Worker/View API 参考 |
| [Manifest](reference/manifest.md) | 宿主包结构与权限参考 |
| [快速入门](reference/quick-start.md) | 在 HiViewer 源码仓库执行，不在 LUXE 执行 |
| [视图与媒体](reference/views.md) | 宿主媒体接口参考 |
| [在线目录](reference/online-catalog.md) | 宿主插件目录格式参考 |
| [历史综合开发手册](reference/plugin-development-guide.md) | native-view/ViewerSnapshot 等历史契约，需与实际宿主版本核对 |

未随附的宿主文件引用改为非链接说明，避免误导读者在 LUXE 内寻找或创建这些文件。迁移未改变插件代码、权限、更新地址或安装流程。
