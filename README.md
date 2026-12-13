# DoL Dev Tools — Gold Experience

**8.0.0-alpha.3 · Wonder of U 创作预览版**　[当前范围](docs/CURRENT_STATUS.md) · [安装与升级](docs/SKILL_INSTALL.md) · [稳定版 7.2.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.2.0)

想做一个 DoL Mod，可以从一个选择开始。比如，打烊前最后十分钟，你会接下外带单，还是坐下来听一位熟客讲故事？

**先玩一分钟。** 解压后双击 [examples/creator/cafe.html](examples/creator/cafe.html)，试试两个选择，看看第二天有什么不同。只用浏览器就够了。已有点子可以直接选「我有自己的想法」。已经在游戏里试过某个 Mod，可以选「反馈游戏里的 Mod」，写下遇到的情况和希望保留的部分。

**把想法交给开发者或 Agent。** 点「带到下一轮」可以接着写。也可以保存为文本，或直接告诉对方最想改哪一处。拿到修改版再选「接着上次改」，打开旧文本，写下这次的取舍。网页不会发送内容，也不会自行生成安装包。可以请对方先做一小段能玩的内容，试过再决定下一步。[第一次做 Mod](docs/CREATOR.md)

**比较长期玩法。** 咖啡店里每晚多赚 £6，连开七晚就会少听多少新故事？展开手记中的「连续开七晚」，看看游戏里的实际结果，再决定先改收益还是剧情。

**接手已有工程。** Gold Experience 可以对照 Android 和 WebView 现场、独立 Chrome、源码和构建结果。已有研发回执时，在回执目录运行 `node "$CLI" dev-receipt resume --receipt . --format text`，其中 `$CLI` 指向本版解压目录的 `scripts/dol-dev.cjs`。[接手方法](docs/DEV_RECEIPT.md)

7.2.0 正式版不含上述创作页和研发回执。旧 Skill 标识、启动命令和数据路径继续兼容。工具可以独立使用，也可交给 Agent 调用。实际玩法和兼容性要在目标游戏中核对。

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

拿到 `DoL-Dev-Tools-8.0.0-alpha.3.zip` 后，用随包的 `SHA256SUMS.txt` 核对 SHA-256，解压到新目录。`artifact-manifest.json` 记录源码提交和包内文件，供需要追溯时查阅。保留现用 Tools、Skill 和执行记录，确认新包可用后再切换。

命令行要求 **Node.js 26.0.0+**。在实际 Tools 根目录运行：

```powershell
.\DoL-Dev.cmd --version
.\DoL-Dev.cmd --help
```

版本输出应为 `8.0.0-alpha.3`，帮助首行应包含 `Wonder of U`。`Paisley-Park.cmd` 仍可使用；其它平台使用 `node scripts/dol-dev.cjs`。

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

仅当任务使用Gameplay时，再在实际Tools根目录安装锁定依赖：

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

## 从 7.2 沿用的能力

- Android 工具指南补齐 input、profiler 与 device hub 的选择；原生控件用原生能力，WebView 内部继续用 CDP。工具不会在普通采集中自动升级。
- 安装解析器识别新的英文显示名，同时保留旧名称；发布包只有一份项目 Skill，历史公告和多余收口流水留在源码历史。
- 开发 Recipe 说明如何接续有效授权、处理变化的目标，以及按准确范围清理可重建的自有产物。
- 在 Windows 与现有 Android 测试 App 中核对实际工具入口和只读文档绑定，保留每项证据自己的适用范围。

## 继承的 7.0 能力

7.0 将独立 PC Chrome 接入已有开发流程：准确选择页面，拒绝重载后的旧文档绑定，用同一套工具做诊断、复现、受支持业务操作和证据保存。持久业务仍使用 GER，不把普通点击补记成已结算动作。参见 [PC 使用说明](docs/PC_RUNTIME.md)。

需要调查原游戏实现时，可以用 `source-find` 查指定版本，组合 Passage、文字、路径或符号线索。达到预算或缺少 Git 对象会如实返回部分结果，不隐式联网补全。候选源码与设备实际采用的代码仍要分别核对。参见 [源码查询](docs/GAME_SOURCE.md)。

内部代码改为 TypeScript 维护，运行包继续提供预生成 CommonJS。使用者不需要安装 TypeScript 或额外 loader。部分页面函数保持原文，以兼容已有执行摘要；这不代表所有页面代码都有静态类型保证。

Android 继续使用 Android CLI、ADB 和 CDP。Kotlin 设备探针只保留为实验，没有接入生产，也不要求安装 helper。此前 White Snake 的 Mod 知识、按需 Patch 观测、行为保持配方，以及 Debug、Gameplay 和恢复能力继续保留，见[历史说明](docs/HISTORY.md)。

## 当前验证范围

[当前状态](docs/CURRENT_STATUS.md)列出了网页版、游戏内作品、设备和安装的验证边界。[咖啡店创作包](docs/CREATOR.md#cafe-kit)另含可改工程。游戏只导入其中的 `.mod.zip`。尚未验证从零开始的作者独立走完创作、安装、改版和评价的全过程。

## 已知限制

Integration 是经审查的本地代码，Worker 用于故障隔离，不是权限沙箱。Evaluator 可以执行传入的 JavaScript，“只读”是 Probe 和工作流约束。

存档、覆盖、删除和数据重建必须属于用户实际授权。结果未知的动作保留原记录，不盲重放，不通过换 Store、Profile 或游戏实例隐藏。旧 Session 的 Store 缺失时停止，避免创建空库冒充恢复；新库不能还原遗失历史。升级后的 Store 不允许3.0.3继续写入，见[数据兼容提醒](docs/CLOSEOUT_4_0.md#数据重建与旧记录)。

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

## 贡献与开发

按改动风险选择最小充分检查。离线入口是 `npm test` 和 `python -m unittest discover -s tests -p "test_*.py"`；修改权威 TypeScript 后按[维护说明](docs/SKILL_INSTALL.md#resolver-maintenance)生成并核对 CommonJS。离线通过不能代替真机或业务证明。

源码使用 [MIT](LICENSE)，许可不涵盖游戏、加载器和其它 Mod。不要提交真实存档、日志、截图、凭据、第三方资源或 APK。
