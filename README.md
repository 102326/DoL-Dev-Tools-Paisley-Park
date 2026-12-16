# DoL Dev Tools — Gold Experience

**8.0.0 · Wonder of U**　[English](README.en.md) · [下载工具包](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) · [安装与升级](docs/SKILL_INSTALL.md) · [反馈](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience 是一套在本机开发和试玩《Degrees of Lewdity》Mod 的工具。你可以自己用命令行，也可以把工程交给 Agent 协作。下载 `DoL-Dev-Tools-8.0.0.zip` 后在电脑上解压，游戏的 ModLoader 只导入另行制作的 Mod。

想做一个 DoL Mod，可以从一个选择开始。比如，打烊前最后十分钟，你会接下外带单，还是坐下来听一位熟客讲故事？

**想做自己的 Mod？** 把想法直接告诉开发者或 Agent。先请对方做出这一晚，第二天回到店里，看看昨天的选择留下了什么。拿到作品后，保留安装包和可编辑工程，下一版就能从你想改的那一处继续。[第一次做 Mod](docs/CREATOR.md)

**接手已有工程。** Gold Experience 可以对照 Android 和 WebView 现场、独立 Chrome、源码和构建结果。已有研发回执时，在回执目录运行 `node "$CLI" dev-receipt resume --receipt . --format text`，其中 `$CLI` 指向本版解压目录的 `scripts/dol-dev.cjs`。[接手方法](docs/DEV_RECEIPT.md)

**试玩时卡住了？** 例如，衣柜分类还在，按键却没有反应。`game-observe --gameplay yes` 可以看选项在哪、中心被谁挡住。PC 上的 `pc-action` 还会把动作前后的场景、焦点、报错和变量变化写入 [diff.json](docs/PC_RUNTIME.md#动作与结果)，方便确认界面重绘后焦点去了哪里。

## 它能帮你做什么

问题出在设备上时，源码和构建日志往往只说明了一部分。你还需要知道当前加载了哪个包、控件为什么这样显示，以及修改后是否真的生效。

- 查看画面、DOM、样式、Console 和系统日志，调查界面与运行问题。
- 在自有 Chrome 测试 Profile 中复现获准页面，准确选择目标与文档，保留操作前后证据。
- 按版本查找游戏源码中的 Passage、宏、符号和调用线索，再核对现场实际采用的实现。
- 调用目标项目自己的构建与部署流程，比较修改前后，区分“构建成功”“包已加载”和“业务结果正确”。
- 接续有版本条件的 Mod 研究经验；在已授权范围内完成受支持的游戏目标，并保留未知结果和原回执。

已有标准能力足够时优先使用；需要更灵活的调查时，可以直接使用 CDP、ADB 或项目测试。不要求每个问题都走完整管线。

## 快速开始

下面是独立命令行的使用方法。运行按钮示例需要 Node.js 和 Edge。已经有自己的 HTML 或 Android 测试 App，也可以直接选对应入口。

### 1. 解压并确认版本

在 [8.0 下载页](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) 选择 `DoL-Dev-Tools-8.0.0.zip`。日常使用只下载这个文件即可。另附的 `SHA256SUMS.txt` 用于校验下载，`artifact-manifest.json` 列出源码提交和包内文件。解压到新目录，保留现用工具、Skill 和执行记录。

命令行要求 **Node.js 26.0.0+**。在实际 Tools 根目录运行：

```powershell
.\DoL-Dev.cmd --version
.\DoL-Dev.cmd --help
```

版本输出应为 `8.0.0`，帮助首行应包含 `Wonder of U`。`Paisley-Park.cmd` 仍可使用。其他平台用 `node scripts/dol-dev.cjs`。查看全部命令用 `--help all`，查看单个命令用 `命令名 --help`。

### 2. 选一个起点

**先试一次修复。** 在解压目录运行下面两行。示例使用已有的 Edge 和独立浏览器目录，在本地网页里把一个小按钮放大。它只改示例的副本，无需手机、游戏或额外的 npm 依赖。

```powershell
New-Item -ItemType Directory -Path artifacts -Force
node examples/workshop/verify.cjs artifacts/workshop-001
```

打开输出目录的 `workshop.json`，看 `before` 和 `after` 中实测的按钮尺寸是否从 20×20 变成 48×48。再看 `comparison/compare.json` 里的 `css-contract`，找出变化的属性。这个例子验证了尺寸，实际游戏里能否点击还要另测。再次运行请换新目录。指定其他 Chromium 浏览器见 [Workshop](docs/WORKSHOP.md)。

**检查自己的 HTML。** 按 [PC 本地测试](docs/PC_RUNTIME.md) 指定已安装的 Google Chrome、页面和所需资源。先绑定目标页面，再看控件和样式。

**连接已授权的 Android App。**

需要已有 ADB、USB 调试授权、明确的设备 serial 和 App package。先打开目标 App；读取 WebView 内部还需要 App 开启调试支持。ADB 不在 PATH 时，在当前进程将 `DOL_ADB` 设为已有 `adb.exe` 的绝对路径，见 [连接说明](docs/DIAGNOSTICS.md#快速入口)。

替换下面的设备与包名占位符，然后运行：

```powershell
New-Item -ItemType Directory -Path artifacts -Force
.\DoL-Dev.cmd doctor --serial DEVICE_SERIAL --package YOUR.APP.PACKAGE --out artifacts/doctor.json
.\DoL-Dev.cmd capture --serial DEVICE_SERIAL --package YOUR.APP.PACKAGE --out artifacts/screen-001
# 需要 WebView 结构、Console、网络等证据时：
.\DoL-Dev.cmd evidence --serial DEVICE_SERIAL --package YOUR.APP.PACKAGE --out artifacts/evidence-001 --scope '#passages'
```

先读 Doctor 的具体结果。它不会修复环境或启动游戏，`complete` 也不单独证明目标 WebView 可用。输出文件或目录必须尚不存在，重复采集换新名称。通用诊断无需 npm 依赖；工具包不捆绑游戏、APK、ADB 或 Android CLI。

### 3. 让 Agent 使用 Skill

需要 Agent 工作流时，在工具根目录安装 Skill。目标目录必须尚不存在。已经装过的用户先看[升级步骤](docs/SKILL_INSTALL.md#从旧版升级)。普通诊断、源码调查和 Skill 安装无需先装 npm 依赖。

```powershell
.\DoL-Dev.cmd install-skill --out "$env:USERPROFILE/.codex/skills/dol-dev-tools-paisley-park"
if ($LASTEXITCODE) { throw '安装没有完成，请检查已有 Skill' }
node "$env:USERPROFILE/.codex/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs"
```

在独立 Chrome 里用 `game-observe --gameplay yes` 和 `pc-action` 试玩无需安装 XState。运行持久游戏任务（GER）时，在工具根目录安装锁定依赖。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
```

安装器拒绝覆盖已有 Skill。从旧版升级时，保留旧 Tools，将旧 Skill 备份到宿主扫描范围外，再用新包向空的原目标安装；不要只改旧版的位置记录。Tools 必须留在稳定位置。本版使用 Node 26 内置 SQLite，Gameplay 示例及 Windows launcher 保留显式 `--experimental-sqlite` 参数。详细步骤见 [安装指南](docs/SKILL_INSTALL.md)。

安装后按宿主支持的方法刷新或开启新会话，确认 Skill 确实被发现；文件安装和 resolver 成功不保证下一回合自动可用。发现后显式使用 `$dol-dev-tools-paisley-park`，告诉 Agent 工作区、设备、App、问题或目标，以及获准操作的数据范围。可以直接这样说。

> 我写了一份试玩感受。先告诉我你理解的玩法，哪些内容我想保留，下一版最小可以改哪里，以及我该怎样再试一次。

> 检查已授权测试 App 中这个界面的布局问题，先确认实际加载的 Mod，再找到相关源码。只修改有证据指向的部分，使用项目已有方式构建和复验。

宿主 Agent 负责理解现场与决策，Tools 负责执行、记录与结果核验。持续游戏目标使用共享 Gameplay Runtime（GER）；普通只读调查或点击无需新建 Goal。支持的目标、预算和恢复步骤见 [Gameplay 指南](docs/GAMEPLAY.md)。

## 核心能力

| 入口 | 用途与边界 |
| --- | --- |
| Android CLI | 真机画面、标注截图与原生布局；按需使用已安装的官方工具 |
| Chrome Inspect / CDP | 进入 WebView 内部读取 DOM、Computed Style、Console、异常、Network、Storage 摘要和 Performance |
| ADB | Android / App 的日志、进程、内存、帧统计和生命周期 |
| PC Chrome | 显式选择已安装 Chrome，以独立 Profile 和资源白名单运行获准 HTML，复用 Action/Journey、GER 与 Evidence |
| 源码查询 | 在指定工作树或固定 Git revision 中组合线索，输出有界候选、摘要与未覆盖原因；不自动下载缺失源码 |
| Source Link / Component Lab | 为已接入 UI 工程关联组件源码和本地预览；首轮 Source Link 只覆盖选定商店 Toolbar |
| Skill / Recipe | 按问题选择工具、研究 Mod 机制，并接续现场、源码与制品的调查依据 |

Chrome Inspect/CDP 是 Agent 进入真实 WebView 的桥梁。通用诊断不要求 Soft & Wet 或其它特定 Mod；项目 Integration 只是可选增强，失败时单独记录，保留已成功的通用采集。

Component Lab 由目标 UI 工程维护，不在 Tools ZIP 中。它用于组件开发与预览，不代表游戏内热替换、自动部署或业务验证。

## 从 7.2 迁移

旧 Skill 标识、Windows 启动器和数据路径继续可用。用 `game-session --goal GOAL_DIR --operation status` 替换 `game-goal-status`。专用衣柜命令 `game-open-wardrobe` 已移除，先观察当前页面的入口再导航。依赖旧命令的脚本可先留在 [7.2](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.2.0)。[查看迁移说明](docs/GAMEPLAY.md#从旧入口迁移)

Android 采样遇到非标准标题时，先核对 App 进程和 WebView，再用 `--target-id` 指定页面。PC 和 Android 的性能参数不同，见[性能采样](docs/PERFORMANCE.md)。Android 工具和可选实验组件不会随包自动安装。

## 当前验证范围

[当前状态](docs/CURRENT_STATUS.md)列出了游戏内作品、设备和安装的验证边界。[咖啡店创作包](docs/CREATOR.md#cafe-kit)另含可改工程。游戏只导入其中的 `.mod.zip`。尚未验证从零开始的作者独立走完创作、安装、改版和评价的全过程。

## 已知限制

Integration 是经审查的本地代码，Worker 用于故障隔离，不是权限沙箱。Evaluator 可以执行传入的 JavaScript，“只读”是 Probe 和工作流约束。

存档、覆盖、删除和数据重建必须属于用户实际授权。结果未知的动作保留原记录，不盲重放，不通过换 Store、Profile 或游戏实例隐藏。旧 Session 的 Store 缺失时停止，避免创建空库冒充恢复；新库不能还原遗失历史。升级后的 Store 不允许3.0.3继续写入，见[数据兼容提醒](docs/RESOURCE_GENERATIONS.md#数据重建与旧记录)。

部分历史原目标的账本恢复仍受缺失数据与身份差异阻挡。这是该目标的恢复限制，不表示独立测试副本已经替它结清未决。详细边界见[覆盖账本](docs/CLOSEOUT_7_0.md#coverage-ledger)。

后台页面截图可能超时。不要把采集失败当成操作未发生而重复点击。Evidence 的 complete / partial / failed 描述一次采集；截图差异不能单独证明兼容失败，内存增长不能单独证明泄漏。Lab 回调、构建成功、包已加载与游戏业务通过是不同证据。

截图、日志、存档和私人原始证据不自动上传；工具包不分发游戏、APK、第三方 Mod 或私人数据。

## 文档入口

| 你要做什么 | 入口 |
| --- | --- |
| 配置连接、读取运行现场 | [诊断工作流](docs/DIAGNOSTICS.md) · [Inspector](docs/INSPECTORS.md) |
| 在独立 Chrome 测试获准页面 | [PC Runtime](docs/PC_RUNTIME.md) |
| 复现步骤、比较前后结果 | [Action/Journey](docs/ACTIONS.md) · [Evidence](docs/EVIDENCE_TOOLS.md) |
| 运行或恢复游戏目标 | [Gameplay](docs/GAMEPLAY.md) |
| 修改、构建、部署 | [Workshop](docs/WORKSHOP.md) · [开发流程](docs/DEVELOPMENT_FLOW.md) |
| 按版本查原游戏源码 | [游戏源码与source-find](docs/GAME_SOURCE.md) |
| 关联组件源码与预览 | [Source Link / Lab](docs/PAISLEY_PARK_5_0.md) |
| 调查框架与相似历史问题 | [Mod知识](docs/MOD_KNOWLEDGE.md) · [框架注册与缓存](docs/MAPLEBIRCH.md) · [依赖与补丁](docs/MODHUB.md) |
| 接入项目诊断或公共格式 | [Integration](docs/INTEGRATIONS.md) · [格式](docs/FORMATS.md) |
| 查询验证与限制 | [当前状态](docs/CURRENT_STATUS.md) · [7.0验证基线](docs/CLOSEOUT_7_0.md) · [历史索引](docs/HISTORY.md) |
| 贡献与打包 | [项目规则](AGENTS.md) · [架构](docs/ARCHITECTURE.md) · [包清单](docs/RELEASE_PACKAGE.md) |

## 遇到问题或有改进建议

欢迎用中文或英文[说说你卡在哪一步](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)。写下你想做什么、实际发生了什么，以及工具和游戏平台版本。找不到入口也值得反馈。请先删去本机路径、设备编号和账号信息，别上传存档、游戏资源或原始日志。

## 贡献与开发

解压包可用 `npm run check` 确认版本和 Skill 的位置。完整回归请在 Git 工作区运行 `npm test` 和 `python -m unittest discover -s tests -p "test_*.py"`；修改权威 TypeScript 后按[维护说明](docs/SKILL_INSTALL.md#resolver-maintenance)生成并核对 CommonJS。离线通过不能代替真机或业务证明。

源码使用 [MIT](LICENSE)，许可不涵盖游戏、加载器和其它 Mod。不要提交真实存档、日志、截图、凭据、第三方资源或 APK。
