# Gold Experience 8.5.0 版本说明

[中文入口](../README.md) · [English](../README.en.md) · [安装与升级](SKILL_INSTALL.md) · [8.0 当时的验证记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/a016978f39a47d7c6bc11f6f70ab537c8cad9022/docs/CURRENT_STATUS.md)

## 更新

8.5 可以[从同一个起点再玩一次](REPLAY.md)。例如第一次在衣柜只查看上装，第二次穿上衬衫。保存一次起点后，每轮先恢复，再用 `play observe --run` 记下终点，最后用 `play compare` 离线比较。两张同尺寸的终点截图还能拖动对照。

- 终点相同时，可以继续查[中途的动作](ACTIONS.md#使用)。`diff.focus` 记录焦点去了哪里，`diff.control` 记录原来的控件有没有被替换。报告会标出动作之间没有观测的时间。
- 快速观察、单次操作和 Journey 可加 `--format text`。独立 Chrome 的单次操作可在第一次执行时加 [`--observe-ms 650`](PC_RUNTIME.md#动作与结果) 复查延迟变化。
- [`star watch`](STAR.md) 遇到绑定主页面的脚本弹窗会保存能取得的线索，保留原弹窗供检查。遇到出错后才出现的弹窗，先查最早的事件。

## 安装和升级

把 `DoL-Dev-Tools-8.5.0.zip` 解压到新目录。使用 Node.js 26 或更高版本，先运行 `npm run check`，核对 CLI 和 Skill 都指向新目录、版本为 `8.5.0`。再用 `node scripts/dol-dev.cjs --help json` 离线查看命令支持。保留旧包和原任务记录。全局 Skill 需要[单独升级](SKILL_INSTALL.md#从旧版升级)。

## 必要注意事项

只在已授权、可恢复的测试副本上读档。起点包含完整存档。需要撤回浏览器存储、文件或网络影响时，须另行处理。发生超时或 [GER 任务结果未知](GAMEPLAY.md#接手时先看什么) 时，请检查原页面和原记录，勿重复派发。

[8.5.0 实测范围](REPLAY.md#适用范围)包括 Windows 的独立 Chrome 和 Android 平板独立 QA 包。两端均使用 0.5.13.8，未覆盖 0.5.14 和本轮手指触控。旧 UI 的窄屏侧栏仍有弹窗记录。

<a id="from-811"></a>

## 从 8.1.1 升级

先检查旧脚本里的点击和查询。想知道按钮被挡住时玩家还能不能点到，继续用 `web-click`。如果它报告 `covered`，先检查遮挡，不要自动改用 `web-activate` 重试。

| 功能 | 8.1.1 | 8.1.2 |
| --- | --- | --- |
| [点击](ACTIONS.md#固定动作) | `web-click` 直接触发控件逻辑 | 检查中心位置和悬停后的控件，再发送鼠标输入。只测处理逻辑时用 `web-activate` |
| [九宫格](VIEWPORT.md#一张图检查九种布局) | 拼图需要 Python 和 Pillow | 由独立 Chrome 拼图，结束时检查窗口滚动位置。采集 Android 页面时，另用 `--renderer chrome:HOST_JSON` 指定电脑上的拼图浏览器 |
| 查询 | 需要预先选好输出位置 | [只读检查](INSPECTORS.md)与 [`source`](GAME_SOURCE.md) 在终端显示 JSON 摘要。要保存明细再加 `--out`。读取旧终端文本的脚本需要调整 |

装过全局 Skill 的用户请[更新安装](SKILL_INSTALL.md#从旧版升级)。已有任务仍使用原来的数据库和记录。操作结果未确认时，先查原记录，避免重复执行。

## 从 8.1.0 升级

升级前也请查看上面的点击与查询变化。以下是从 8.1.0 升级时能用到的其他改进。

- [预览 CSS](PREVIEW.md) 时可以使用转义选择器、`content: "\2022"`、`url(#mask)` 和内联 SVG 图片。外部或相对地址、`@import` 和 `image-set()` 等仍不支持。
- 用 `host start` 启动独立 Chrome 后，指向已绑定页面的 `inject`、[`star watch`](STAR.md) 和 [`audit --mode contact-sheet`](VIEWPORT.md#一张图检查九种布局) 可以省去 `--test-environment yes`。九宫格也可省去 `--exclusive-metrics yes`，仍须独占页面、关闭其他视口模拟。Android 和借用任务的 `star watch --goal` 仍需原有参数。
- Skill 建议先看简要状态，需要读取选项或正文时再加 `--gameplay yes`。接手已有任务时先查原记录。监看和预览结束后，分别核对异常记录和样式撤销结果。

## 从 8.0 迁移

将工具包解压到新目录，先核对 `--version` 显示 `8.5.0`。下表只列变化的部分，脚本中的输入、输出和测试参数请按对应命令的 `--help` 核对。

| 8.0 用法 | 8.1 用法 |
| --- | --- |
| `Paisley-Park.cmd` | `DoL-Dev.cmd` |
| `pc-start`、`pc-pages`、`pc-bind` | `host start`、`host pages`、`host bind` |
| `pc-observe --host-file FILE` | `snapshot --only page --target chrome:FILE` |
| `pc-action --host-file FILE` | `play action --target chrome:FILE` |
| `game-observe --serial SERIAL --package PACKAGE` | `play observe --target android:SERIAL/PACKAGE` |
| `source-find` | `source` |
| `dev-receipt resume` | `project resume` |
| `animation-frames`、`network-scenario` | 已移除。仍需使用的脚本保留在 8.0 |

## 从 8.1 测试版升级

沿用测试版脚本前，请核对上面的点击与查询变化。将脚本和 Skill 指向新解压的工具，按[安装说明](SKILL_INSTALL.md)核对路径。正式版补充了三条提示。

- 只用 PC Chrome 时可直接用 `host start`。没有 ADB 或可用设备会让 `doctor` 返回 `partial`，不妨碍桌面使用。
- `project live` 找不到构建后的首页或映射文件时，会指出 `index.html` 或资源清单里的具体条目。
- `inject --watch` 在第一次应用前停止时，会告诉你尚未注入样式。

## 按任务查命令

先保留原包、原回执和 Store。8.1 已移除旧命令分发。Windows 使用 `DoL-Dev.cmd`，跨平台入口为 `node scripts/dol-dev.cjs`。查看每组的 `--help`。有变化的是命令行和部分输出形状，旧记录中的操作名、诊断阶段、采集项和 Schema 标识保留原义。

| 原任务 | 新用法 |
| --- | --- |
| 启动、选页、绑定 | `host start`、`host pages`、`host bind`。原来的 host 文件现在传 `--target chrome:HOST_JSON`。Android 改用 `--target android:SERIAL/PACKAGE`，可附已核对的 `--target-id` 和 `--webview-socket` |
| 检查独立 CDP | `host inspect --endpoint LOCAL_CDP --out NEW_JSON`。单独读取指定页面时还要明确页面 ID。独立端口没有 App 归属证明 |
| 一种或多种快照 | `snapshot --only dom,css,storage,env`，Android 另支持 `lifecycle`。`--out` 是新目录。Chrome 带探针或用于研发回执的单页采集用 `snapshot --only page` |
| 对比 | `diff BEFORE AFTER --out DIR`。同类快照文件输出 `diff.json`，标准 Evidence 或 Journey 目录输出 `compare.json`，同尺寸 PNG 使用可选 Pillow |
| 截图、性能、系统取证 | 选择 `evidence --profile capture`、`performance`、`series`、`memory`、`layout`、`logcat`、`record` 或 `bugreport`。敏感和会安装 helper 的步骤仍需明确授权 |
| 本地投影与复查 | `evidence share`、`report`、`reference`、`timeline`。`audit --mode timeline` 采现场事件，`evidence timeline` 整理已有记录 |
| 控件与布局 | `audit --mode` 后选择检查器、`overlay`、`viewport` 或 `leak`。视口实验需要绑定的测试页面和独占的中性指标设置 |
| 查源码、安装、研发接手 | `source`、`install`、`project resume --receipt .`。旧回执的原始命令仅供追溯 |
| 隔离样式实验 | [`inject`](PREVIEW.md) 和 [`audit --mode contact-sheet`](VIEWPORT.md) 分别检查热预览和布局 |
| 捕捉偶发异常 | [`star watch`](STAR.md) 记录首个异常、最近操作和截图。已绑定的空闲任务可用 `--goal` |
| 自由试玩与 GER | `play observe / action / journey / record / matrix`。持久目标使用 `play start` 和 `play status / resume / request / propose / dispatch / reconcile / checkpoint / cancel`，旧的单步执行用 `play step` |

移除了固定房间路线、日程和活动脚本，普通导航不能把活动 payload 当成空链接。商店、穿戴、保存等已有专用见证只在原合同可核对时生效。历史研究保存在 Git 历史中。

## 新增的隔离测试和调查入口

- [连续预览](PREVIEW.md#边改边看)让独立 Chrome 在保存后就地换入 CSS 或图片，退出时尝试撤下本次样式。查看 `manifest.json` 的 `cleanup` 确认结果。
- [`project live`](DEV_RECEIPT.md#保存后自动重建)监听项目声明的构建输入。每轮在同一测试配置下重新启动独立 Chrome，分别核对 ZIP、文档、实载脚本和行为。
- [视口九宫格](VIEWPORT.md)标出需要复核的控件裁切和中心遮挡。视口外及滚动区内的控件单列。原图保持不变。
- [变量净变化](STATE_DIFF.md)可作为独立快照对比，也可以跟随 `play action` 或 `play journey`。原 Chrome 顶层差分保留。摘要列出增删改、非有限数、undefined 和覆盖缺口。离线 `diff` 默认隐藏路径，确认键名可公开后可用 `--sample-paths yes` 查看最多三条。
- [异常监看](STAR.md#看触发前后的线索)会提示焦点和正文变化、点击中心、持续密集修改和响应延迟。换页时只保留原文档实际取得的记录。
- 8.1 研发期间试过的场景复写和整组冒烟命令未随正式版提供。旧任务如有回场未确认，按[原任务接续](GAMEPLAY.md#接手时先看什么)核对。普通 GER 检查点保留。
- [Mod 调查](MOD_AUDIT.md)包含 `audit --mode patch`、`cascade`、`canvas`。只读检查按可见证据给出候选和缺口。大模型可[分段查看图层](MOD_AUDIT.md#模型超过-128-层怎么办)。已在测试包起始页找到模型对应的隐藏画布，实际绘制和最终可见结果仍需另验。

## 8.1.2 验证范围

[8.1.2 发布前的 Windows 记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/d79e922402a6de38ffa2a3f716c9a4cbc3abd58b/docs/HANDOFF_8_1_WINDOWS.md)对应当时的运行代码。

- Windows 独立 Chrome 验证了九宫格和滚动位置恢复。在 0.5.12.13 游戏副本中，侧栏按钮被遮挡或在悬停时换成新节点，操作会停止。刷新后需要重新绑定。
- Android 17 测试平板上，鼠标和手指都能打开界面设置。手机尺寸下 150% 字号截图超时，未生成完整九宫格。视口、字号和窗口偏移已恢复。电脑上的拼图不能验证触屏操作。

### 此前的验证

以下包括 [8.1 开发阶段的实测](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/d914159b6488a413fb9619966c7bc45c7edd713c/docs/HANDOFF_8_1_WINDOWS.md)。这些记录对应当时的构建。大型 Mod 的真实编译与实载流程、具体 Mod 之间的冲突归因仍需结合项目核对。

- Windows 独立 Chrome 在中性工程中验证了单步操作、Journey、旧记录接续、连续预览与构建、故障监看和从新配置复验。构建失败时，上一轮通过的结论不会套到新源码上。
- Windows 的 0.5.12.13 起始页验证了 CSS 连续修改与撤销。未注入样式的对照也收到了相同的首条控制台错误，原因未定。
- Android 17、WebView 158 的授权测试包核对了短时监看、起始页重载后拒绝旧文档、新绑定和隐藏画布模型的分段读取。文档就绪时游戏可能仍在加载。
- 上述检查未验证真实存档写入、游戏业务或其他 Mod 组合。Mac 仅有早期中性样例记录。安装和解析成功不能证明 Agent 宿主已经加载 Skill。
