# 应用字体设置

通用设置中的“字体设置”提供界面字体和等宽字体。列表来源于 Windows 已安装字体；选择列表项只更新右侧预览，点击“应用”后保存并立即生效，取消/关闭不写入。两项可分别恢复默认。弹窗颜色、选中态和按钮使用 Fluent 语义令牌，沿用深色/浅色主题。

## 状态与入口

| 入口 | 职责 |
| --- | --- |
| `src/views/settings/FontSettings.tsx` | 两个设置行、字体搜索、选择、预览、应用、取消、失败反馈 |
| `src/theme/fonts.ts` | 字体家族字符串转义、回退栈、固定字宽过滤与搜索 |
| `src/theme/fluent-tokens.ts`、`src/App.tsx` | Fluent 字体令牌和全局 CSS 变量 |
| `src/ipc/shell.ts` → `list_system_fonts` | 获取 `{ family: string, fixed_width: boolean }[]` |
| `src-tauri/src/commands/font_cmds.rs` | 在 blocking 线程枚举 GDI 系统字体，剔除竖排 `@` 家族、去重，最多 4096 个家族 |

`settings.font_family` 与 `settings.monospace_font_family` 写入现有 `state.toml`。空字符串表示默认；旧配置缺少字段时 Rust `serde(default)`、前端默认配置都会补空字符串。写入经过 `saveSettings` → `saveStateSection` 的串行队列，成功后才更新字体。配置写入错误显示在弹窗中并保留所选字体。

GDI `TMPF_FIXED_PITCH` 的定义是反向的：该位未置位才代表固定字宽。等宽列表依据这一系统属性过滤，保持中日韩字体原名，不下载或读取字体文件内容。每次打开按需请求，关闭释放列表引用并隔离迟到结果；不新增完成结果缓存。

## 字体映射

| 使用场景 | 令牌 | 默认回退 |
| --- | --- | --- |
| 界面、按钮、设置、普通详情表 | `--luxe-font-interface` / Fluent `fontFamilyBase` | Segoe UI Variable Text → Segoe UI Variable → Segoe UI → system-ui |
| 源码、技术路径、公式、数值网格、等宽提示 | `--luxe-font-monospace` / Fluent `fontFamilyMonospace` | Cascadia Mono → Consolas → Sarasa Mono SC → Noto Sans Mono CJK SC → monospace |
| 公式 | `--font-family-formula`、`--font-family-formula-expression` | 指向等宽字体变量 |
| Tailwind | `font-sans`、`font-mono` | 分别指向上述两类变量 |

字体家族有缺失字符时继续沿回退栈查找，最终由系统回退。字体预览使用选择中的字体；设置行和弹窗操作使用已应用的界面字体。图片列宽测量缓存按字体变更失效。独立列设置窗口打开后读取相同配置并应用字体。

## 验证

- `npm run typecheck`；`npm run sync:test` 中包含 `scripts/font-settings.test.mjs`。
- Node 覆盖：等宽过滤/搜索/去重、CJK 家族、字体转义/回退、预览与取消不保存、应用/独立恢复默认、保存失败反馈、五语言资源。
- Rust CI 覆盖：旧 TOML 默认字体、两个字体字段分别往返/重置、Windows 实际字体枚举的非空/唯一/固定字宽候选。
- 不在本地编译 Rust/Tauri。新命令需要使用包含该命令的 CI 产物；旧桌面二进制不具备系统字体枚举接口，弹窗会显示读取失败反馈。
- 深浅主题、键盘焦点、系统字体实际渲染与重启持久化需使用 CI 产物进行桌面验收，不能用 Node 组件测试代替。

本轮已用 Edge 无头浏览器挂载实际 FontSettings/Fluent 主题/CSS、模拟字体枚举和保存 IPC，检查深浅主题两个弹窗、应用后设置变化、等宽列表筛选和 560×620 小窗口底部按钮可达。以下截图仅作为前端样式证据，不代表 Windows 原生接口已经验收：

- [深色界面字体弹窗](../engineering/evidence/FONT_SETTINGS_DARK.png)
- [浅色等宽字体弹窗](../engineering/evidence/FONT_SETTINGS_LIGHT.png)

本轮已用 Edge 无头浏览器挂载实际 FontSettings/Fluent 主题/CSS、模拟字体枚举和保存 IPC，检查深浅主题两个弹窗、应用后设置变化、等宽列表筛选和 560×620 小窗口底部按钮可达。以下截图仅作为前端样式证据，不代表 Windows 原生接口已经验收：

- [深色界面字体弹窗](../engineering/evidence/FONT_SETTINGS_DARK.png)
- [浅色等宽字体弹窗](../engineering/evidence/FONT_SETTINGS_LIGHT.png)
