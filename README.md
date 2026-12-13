# DoL Dev Tools — Gold Experience

创造能力，赋予行动。

Gold Experience 是面向 DoL Mod 作者和 Agent 的本地开发工具。你可以查看真实 Android / WebView 现场，也可以在独立 Chrome 中调查获准的本地页面，再接到源码、构建和复验。它可以独立使用，也可以由宿主 Agent 调用。

**版本：7.2.0** · [当前状态](docs/CURRENT_STATUS.md) · [安装与升级](docs/SKILL_INSTALL.md) · [工具链指南](docs/TOOLCHAIN.md)

**想做 Mod，还不会写代码？** 先说一个你希望玩家记住的瞬间。也可以下载本研究分支的[雨夜咖啡店](examples/creator/cafe.html)，用浏览器打开，试试打烊前的两种选择。把你想保留和想改的地方告诉 Agent。[从一个想法开始](docs/CREATOR.md)

**接手已有工程？** 在原回执目录运行 `dev-receipt resume --receipt . --format text`，核对源码、制品、实际加载的脚本和下一步。见[研发回执指南](docs/DEV_RECEIPT.md)。创作示例和研发回执均属于 Wonder of U 研究分支，下面的 7.2.0 正式包不含这两个入口。

从 [7.2.0 Release](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.2.0) 下载工具 ZIP；校验文件和来源清单在同一页面。原 [7.0.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.0.0) 保留。

这是此前的 Paisley Park。旧 Skill 标识、启动命令和数据路径继续兼容，不需要改名或迁移已有账本。它不承诺自动修复所有 Mod、全平台兼容或完整自主游戏 Agent。

7.2 整理了 Android 工具选路、安装识别和开发接续：按问题选择官方 CLI、ADB 或 CDP；复用仍有效的测试授权；只重验变化的边界。普通启动和只读诊断按实际风险判断，完整备份不是一概前提。清数据、重建或写存档仍需对应授权和恢复条件。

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

下载 `DoL-Dev-Tools-7.2.0.zip`，用 `SHA256SUMS.txt` 核对 SHA-256 后解压到新的长期保留目录。`artifact-manifest.json` 记录源码提交和包内文件，供需要追溯时查阅。保留现用 Tools、Skill 和执行记录，确认新包可用后再切换。

7.2 要求 **Node.js 26.0.0+**。在实际 Tools 根目录运行：

```powershell
.\DoL-Dev.cmd --version
.\DoL-Dev.cmd --help
```

版本输出应为 `7.2.0`，help 首行以 `DoL Dev Tools — Gold Experience 7.2.0` 开头。`Paisley-Park.cmd` 仍可使用；其它平台使用 `node scripts/dol-dev.cjs`。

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

需要Agent工作流时，在Tools根目录安装Skill；普通诊断、源码调查、Skill安装和resolver无需先装npm依赖：

```powershell
.\DoL-Dev.cmd install-skill --out "$env:USERPROFILE/.codex/skills/dol-dev-tools-paisley-park"
node "$env:USERPROFILE/.codex/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs"
```

仅当任务使用Gameplay时，再在实际Tools根目录安装锁定依赖：

```powershell
npm ci --ignore-scripts --no-audit --no-fund
```

安装器拒绝覆盖已有 Skill。从旧版升级时，保留旧 Tools，将旧 Skill 备份到宿主扫描范围外，再用新包向空的原目标安装；不要只改旧版的位置记录。Tools 必须留在稳定位置。7.x 使用 Node26 内置 SQLite，Gameplay 示例及 Windows launcher 保留显式 `--experimental-sqlite` 参数。详细步骤见 [安装指南](docs/SKILL_INSTALL.md)。

安装后按宿主支持的方法刷新或开启新会话，确认 Skill 确实被发现；文件安装和 resolver 成功不保证下一回合自动可用。发现后显式使用 `$dol-dev-tools-paisley-park`，告诉 Agent 工作区、设备、App、问题或目标，以及获准操作的数据范围。例如：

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

## 7.2 更新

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

7.2 的范围与证据来源见[当前状态](docs/CURRENT_STATUS.md)。本轮在 Windows 核对工具链、独立解压包安装及文件副本重建/清理；真实平板完成 Doctor 和现有 App 的生产 WebView 只读绑定、DOM/环境观察。App 由用户打开，本轮未派发启动命令，也未执行重载、App 重建或存档/Mod 写入。7.0 的 Chrome、游戏业务及独立 Android 副本结果保留在[原验证基线](docs/CLOSEOUT_7_0.md)，不改称 7.2 新实测。

Windows 使用 Node 26.13.0，未在 Windows 重跑最低 26.0.0；Mac/Linux 本轮没有新增本机验证。Android CLI 输入、截图、性能采集不因帮助可用而视为本轮已通过。没有穷举全部游戏、存档、Mod、WebView 或设备，也未完成无人接管的完整 Android Mod 修复闭环。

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
