# Gold Experience 9.0 开发状态

本分支以 [8.5.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/ce22083fa382947ffc675b858ea46affeb77f255) 为对照。`9.0.0-dev.0` 是研发标识。当前入口以 `node scripts/dol-dev.cjs --help json` 和对应命令的 `--help` 为准。

## 安装和升级

1. 使用独立工具目录和 Node 26 以上环境。[更新 Skill](SKILL_INSTALL.md)，确认解析到本次工具目录。CLI 不需要运行时 npm 包。
2. 旧版的长程业务协调、专用规则和命令已退出。原执行库和不确定记录保留给原工具。日常探索用[普通操作](GAMEPLAY.md)，复验用[同起点试玩](REPLAY.md)。
3. 从 [host start](PC_RUNTIME.md) 创建新 Profile。避免拿旧记录或日常浏览器当测试环境。Android 写入要有[专用测试 APK](GAMEPLAY.md)本地声明，Web 输入还要精确页面 ID。
4. [交付源码与安装包](DEV_RECEIPT.md)，在干净副本核对加载，再从正常入口验证玩法。工具归档不含游戏资源。

<a id="from-811"></a>

## 从 8.1.1 升级

`web-click` 检查实际命中并发送鼠标输入。`web-activate` 可穿过遮挡，仅用于直接验证 DOM 逻辑。不要自动切换。查询输出、旧版迁移和平台记录见 [8.5 固定版](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/ce22083fa382947ffc675b858ea46affeb77f255/docs/CURRENT_STATUS.md)。

## 验证范围

Mac 验证使用中性内容。旧 Android 和 Windows 记录仅属原版本。本轮还需真实游戏装载、真机和 Windows 验证。候选固定后再由作者给出陌生创意，创作和接管分别验收。未发布。
