# DoL Dev Tools — Gold Experience

[**下载 8.1.1 ZIP**](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/download/v8.1.1/DoL-Dev-Tools-8.1.1.zip) · [English](README.en.md) · [更新说明](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.1.1) · [从旧版升级](#从旧版升级) · [反馈](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience 是给 DoL Mod 作者用的本地开发工具。假如玩家说「字号调大后，按钮看得见却点不到」，你可以查它被什么挡住，留在当前页面调样式，再核对点击后游戏里的数值变了没有。

你可以自己用命令行，也可以让 [Agent 协助开发](#让-agent-使用)。还没写过代码？[创作指南](docs/CREATOR.md)用一家雨夜咖啡店举例，带你把一个想法变成玩家能试玩的一段剧情。

## 快速开始

安装 **Node.js 26 或更高版本**，把 `DoL-Dev-Tools-8.1.1.zip` 解压到电脑上的新目录。工具包不用导入游戏的 ModLoader。在新目录里运行下面两条命令，第一条应显示 `8.1.1`。

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
```

Windows 也可以用 `.\DoL-Dev.cmd` 代替 `node scripts/dol-dev.cjs`。

| 手边有什么 | 从哪里开始 |
| --- | --- |
| 只有工具包 | [试跑按钮示例](#先试着把按钮放大)，不需要游戏、手机或 Agent。 |
| 自己的游戏 HTML | 用 [Chrome 打开独立测试窗口](docs/PC_RUNTIME.md)，选中要查的页面。 |
| 安卓测试 App | [用 `doctor` 检查设备和应用](docs/DIAGNOSTICS.md#快速入口)。先授权 ADB 连接，查看页面内部还需要可调试的 WebView。 |

只在电脑上开发时可以跳过 `doctor`。缺少 ADB 或设备时出现的 `partial` 不影响桌面示例。

### 先试着把按钮放大

在 Windows PowerShell 里运行下面两行。示例会在后台启动独立的 Edge，只修改示例的副本。

```powershell
New-Item -ItemType Directory -Path artifacts -Force
node examples/workshop/verify.cjs artifacts/workshop-001
```

打开 `artifacts/workshop-001/`，对照 `before/screenshot.png` 和 `after/screenshot.png`。第二张图左上角的蓝色加号按钮应该更大。`workshop.json` 里记录了尺寸从 **20×20 变成 48×48** 的过程。想知道改了哪些样式，查看 `comparison/compare.json` 里的 `css-contract`。

再次运行请换个目录名，如 `workshop-002`。[使用其他浏览器](docs/WORKSHOP.md#可运行的独立夹具)时，将 `DOL_WORKSHOP_BROWSER` 设为本机 Chromium 浏览器可执行文件的绝对路径，建好 `artifacts` 目录后运行第二行。

## 按任务选入口

在命令后加 `--help` 查看参数，例如 `node scripts/dol-dev.cjs host start --help`。用 `--help all` 查看完整清单。

### 调界面

| 遇到的问题 | 可以怎么查 |
| --- | --- |
| 按钮点不到 | 用 [`audit --mode hitboxes`](docs/INSPECTORS.md) 查按钮中心命中了哪个元素，用 `snapshot --only dom,css` 查看节点和样式。 |
| 小屏或大字号下排版错乱 | [九宫格](docs/VIEWPORT.md#一张图检查九种布局)用 `audit --mode contact-sheet` 对照三种窗口尺寸和三档字号。需要 Python 3 和 Pillow，触摸效果还要在手机上试。 |
| 每改一次样式都要重走剧情 | 用 [`inject`](docs/PREVIEW.md) 生成对比页，拖动分隔线对照前后截图。在独立 Chrome 里加 [`--watch 300`](docs/PREVIEW.md#边改边看)，五分钟内保存指定的 CSS、PNG 或 WebP 文件就能在原页预览。 |

### 试玩和查错

| 想知道什么 | 可以怎么查 |
| --- | --- |
| 选完以后，数值对吗？ | [`play action --state-diff yes`](docs/STATE_DIFF.md) 对比对象字段和数组项。中途改过又恢复的值不会显示。 |
| 偶尔报错，之前做了什么？ | 试玩前启动 [`star watch`](docs/STAR.md)。第一次捕获异常时会记录最近的操作并尝试截图。 |
| 为什么两个 Mod 一起用才出问题？ | [检查补丁、样式和画布图层](docs/MOD_AUDIT.md)，用 [`source`](docs/GAME_SOURCE.md) 查本地源码，再分别启用两个 Mod 做对照。 |
| 能再走一遍同一条路线吗？ | 用 `play observe` 看当前状态，需要读取选项时再加 `--gameplay yes`。用 [`play journey`](docs/ACTIONS.md) 复现一组操作，再回到游戏核对结果。 |

### 验证修改和接手项目

- [比较两次采集](docs/EVIDENCE_TOOLS.md)。用 `evidence` 记录改动前后，再用 `diff` 比较。分享前检查截图、日志和页面内容。
- [保存后自动重建](docs/DEV_RECEIPT.md#保存后自动重建)。项目配好构建脚本、资源清单和验证条件后，`project live` 会在独立 Chrome 中检查新脚本是否加载、操作结果是否符合预期。
- [接手上次的工作](docs/DEV_RECEIPT.md)。在原回执目录用 `project resume --receipt . --format text` 核对源码、构建包和实际加载的内容。如果源码变了，就要重新验证新包。

## 从旧版升级

保留原工具、Skill 和任务记录。**从 8.1.0 升级**可以沿用原命令。用 `host start` 启动的独立 Chrome 现在能[少写几个参数](docs/CURRENT_STATUS.md#从-810-升级)。使用全局 Skill 时，解压后还需[更新 Skill](docs/SKILL_INSTALL.md#从旧版升级)。

**从 [8.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) 升级**请按[命令对照表](docs/CURRENT_STATUS.md#从-80-迁移)更新脚本。Windows 启动脚本改为 `DoL-Dev.cmd`，`pc-start` 改为 `host start`，`animation-frames` 和 `network-scenario` 已移除。

## 让 Agent 使用

让 Agent 读取[随包提供的 Skill](.agents/skills/dol-dev-tools-paisley-park/SKILL.md)，或按[安装指南](docs/SKILL_INSTALL.md)安装到新目录。核对工具路径、版本和 Agent 实际使用的 Skill。普通诊断、查源码和安装 Skill 都不需要先运行 `npm ci`。

需要跨会话接续试玩目标时，在工具根目录运行 `npm ci --ignore-scripts --no-audit --no-fund`，用 [`play status --goal DIR --format text`](docs/GAMEPLAY.md) 查看进度。保留原数据库和任务记录，结果不明的操作不要重复执行。

[开发流程](docs/DEVELOPMENT_FLOW.md) · [工具链](docs/TOOLCHAIN.md) · [集成](docs/INTEGRATIONS.md) · [发布包核验](docs/RELEASE_PACKAGE.md) · [版本与验证范围](docs/CURRENT_STATUS.md) · [历史记录](docs/HISTORY.md)
