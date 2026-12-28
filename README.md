# DoL Dev Tools — Gold Experience

> **让模型自由选择解决问题的方法，让开发包负责提供可以被验证的事实。**

[**下载 8.5.0 ZIP**](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/download/v8.5.0/DoL-Dev-Tools-8.5.0.zip) · [English](README.en.md) · [更新说明](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.5.0) · [从旧版升级](#从旧版升级) · [反馈](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience 是给 DoL Mod 作者用的本地工具箱。查一条 CSS、截张图、搜一段源码，直接用浏览器或编辑器就好。遇到下面三类问题，再打开开发包。

| 你想确认什么 | 从这里开始 |
| --- | --- |
| 连的是哪一页？结束后怎么清理？ | [独立 Chrome](docs/PC_RUNTIME.md) 或 [Android WebView](docs/DIAGNOSTICS.md#快速入口) |
| 改过的代码打进包、加载到页面了吗？ | [核对源码、构建包和页面里的脚本](docs/DEV_RECEIPT.md)，再验证实际行为 |
| 按钮为什么点不到？哪个 Mod 改了画面或数值？ | [查遮挡](docs/INSPECTORS.md)、[查样式和图层](docs/MOD_AUDIT.md)、[对照游戏变量](docs/STATE_DIFF.md) |

可以自己用命令行，也可以[交给 Agent](#让-agent-使用)。跨会话试玩、需要避免重复操作时，再启用[持久任务（GER）](docs/GAMEPLAY.md)。从故事创意开始可看[创作指南](docs/CREATOR.md)。

**从 8.1.1 升级？** 以前，按钮被弹窗挡住也可能通过点击测试。现在 `web-click` 会检查鼠标实际点到哪里。运行旧脚本前，先看[点击和查询的变化](docs/CURRENT_STATUS.md#from-811)。

## 快速开始

**8.5 新增了[同起点试玩](#从这里再玩一次)**。从同一份进度试两种选择，查清哪一步换了控件、丢了焦点或改变了游戏状态。

安装 **Node.js 26 或更高版本**，把 `DoL-Dev-Tools-8.5.0.zip` 解压到电脑上的新目录。工具包不用导入游戏的 ModLoader。在新目录里运行下面两条命令，第一条应显示 `8.5.0`。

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

例如，在独立 Chrome 中查按钮的实际宽度和中心命中情况。把 `HOST_JSON` 换成启动时给出的文件路径，选择器换成你的按钮。

```sh
node scripts/dol-dev.cjs audit --mode cascade --target chrome:HOST_JSON --scope "#confirm" --property width
node scripts/dol-dev.cjs audit --mode hitboxes --target chrome:HOST_JSON --scope "#confirm"
```

终端会显示计算值和 `centerHit`。`false` 代表中心点没命中，`null` 代表无法判断。要保留明细，给第一条加 `--out style-check`，第二条加 `--out hits.json`。

### 调界面

| 遇到的问题 | 可以怎么查 |
| --- | --- |
| 按钮点不到 | 用 [`audit --mode hitboxes`](docs/INSPECTORS.md) 看中心点是否命中按钮，再用 [`web-click`](docs/ACTIONS.md#固定动作) 验证鼠标点击。`web-activate` 会直接触发逻辑，不能用来证明玩家点得到。 |
| 小屏或大字号下排版错乱 | [九宫格](docs/VIEWPORT.md#一张图检查九种布局)用 `audit --mode contact-sheet` 对照三种窗口尺寸和三档字号。Chrome 直接拼图，触摸效果还要在手机上试。 |
| 每改一次样式都要重走剧情 | 用 [`inject`](docs/PREVIEW.md) 生成对比页，拖动分隔线对照前后截图。在独立 Chrome 里加 [`--watch 300`](docs/PREVIEW.md#边改边看)，五分钟内保存指定的 CSS、PNG 或 WebP 文件就能在原页预览。 |

### 试玩和查错

| 想知道什么 | 可以怎么查 |
| --- | --- |
| 选完以后，数值对吗？ | [`play action --state-diff yes`](docs/STATE_DIFF.md) 对比对象字段和数组项。中途改过又恢复的值不会显示。 |
| 偶尔报错，之前做了什么？ | 试玩前启动 [`star watch`](docs/STAR.md)。第一次捕获异常时会记录最近的操作并尝试截图。 |
| 为什么两个 Mod 一起用才出问题？ | [检查补丁、样式和画布图层](docs/MOD_AUDIT.md)，用 [`source`](docs/GAME_SOURCE.md) 查本地源码，再分别启用两个 Mod 做对照。 |
| 能再走一遍同一条路线吗？ | 用 `play observe` 看当前状态，需要读取选项时再加 `--gameplay yes --out NEW_DIR`。用 [`play journey`](docs/ACTIONS.md) 复现一组操作，再回到游戏核对结果。 |

### 从这里再玩一次

在[独立 Chrome 测试窗口](docs/PC_RUNTIME.md)里走到能保存的场景。用 PowerShell 把 `$hostFile` 设为这次启动生成的 `host.json` 绝对路径。起点名和输出目录都用新的。任一步失败就停下检查。

```powershell
node scripts/dol-dev.cjs --help json
node scripts/dol-dev.cjs play fixture save --name morning --target "chrome:$hostFile"
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$hostFile" --test-environment yes --out A
# 在游戏里试第一种走法。
node scripts/dol-dev.cjs play observe --target "chrome:$hostFile" --run A
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$hostFile" --test-environment yes --out B
# 回到同一起点后试第二种走法。
node scripts/dol-dev.cjs play observe --target "chrome:$hostFile" --run B
node scripts/dol-dev.cjs play compare --before A --after B --out comparison
```

打开 `comparison/comparison.json` 查看所选字段的变化。两次记录终点时都加上 `--screenshot yes`，同尺寸截图可在本地拖动对照。要查中途哪一步出错，把每步[操作](docs/ACTIONS.md)的输出放到 `A/step-01`、`B/step-01` 等目录。没有采集的时段会标为未知。

[起点](docs/REPLAY.md)含完整原生存档，请和截图一起留在本机。恢复会替换当前进度，无法撤销浏览器存储、文件或网络操作。超时后先看原页面和记录，避免重复点击。

### 验证修改和接手项目

- [比较两次采集](docs/EVIDENCE_TOOLS.md)。用 `evidence` 记录改动前后，再用 `diff` 比较。分享前检查截图、日志和页面内容。
- [保存后自动重建](docs/DEV_RECEIPT.md#保存后自动重建)。项目配好构建脚本、资源清单和验证条件后，`project live` 会在独立 Chrome 中检查新脚本是否加载、操作结果是否符合预期。
- [接手上次的工作](docs/DEV_RECEIPT.md)。在原回执目录用 `project resume --receipt . --format text` 核对源码、构建包和实际加载的内容。如果源码变了，就要重新验证新包。

## 从旧版升级

保留原工具、Skill 和任务记录。按[版本差异与命令对照](docs/CURRENT_STATUS.md)核对旧脚本。如果安装过全局 Skill，解压后还需[更新 Skill](docs/SKILL_INSTALL.md#从旧版升级)。

## 让 Agent 使用

让 Agent 读取[随包提供的 Skill](.agents/skills/dol-dev-tools-paisley-park/SKILL.md)，或按[安装指南](docs/SKILL_INSTALL.md)安装到新目录。核对工具路径、版本和 Agent 实际使用的 Skill。普通诊断、查源码和安装 Skill 都不需要先运行 `npm ci`。

需要跨会话接续试玩目标时，在工具根目录运行 `npm ci --ignore-scripts --no-audit --no-fund`，用 [`play status --goal DIR --format text`](docs/GAMEPLAY.md) 查看进度。保留原数据库和任务记录，结果不明的操作不要重复执行。

[开发流程](docs/DEVELOPMENT_FLOW.md) · [工具链](docs/TOOLCHAIN.md) · [集成](docs/INTEGRATIONS.md) · [发布包核验](docs/RELEASE_PACKAGE.md) · [版本与验证范围](docs/CURRENT_STATUS.md) · [历史记录](docs/HISTORY.md)
