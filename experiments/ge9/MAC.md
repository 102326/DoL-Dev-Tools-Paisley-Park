# Gold Experience 9.0 · Mac 首轮交付记录

2026-12-29 · [工具包固定源码](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/6997acc3c2b10020d5f16f04ed717bf2f4584ee4) · [Windows 接续](WINDOWS.md)

**结论**　可以交给 Windows 做真实创作与设备验证。Mac 已从空目录创作中性作品、交给另一会话修改、独立重建实载，还让新会话接手了中断的长任务。没有用这些结果给真实游戏、APK、Windows 或作者盲测打勾。未发布。

## 交给 Agent 的入口

| 当下工作 | 入口与证据 |
| --- | --- |
| 从一个创意交付可玩的作品 | [创作指南](../../docs/CREATOR.md)和[工程交付](../../docs/DEV_RECEIPT.md)。`project pack` 留下可编辑源码、说明、安装包和清单。可以直接打包已准备的文件或复用现有单包构建回执。`project verify` 独立检查交付物，使用 `--host` 时另核对当前 Chrome 文档的代表脚本。行为单独实测 |
| 先看看再操作 | [play session](../../docs/ACTIONS.md#连续探索) 前台复用连接。限定范围查控件，按需看单个无障碍节点。引用指向当时的活节点。坐标操作区分遮挡、悬停、按下、释放和页面收到的点击。接收迟到异常，有溢出或断连要保留缺口 |
| 知道要做什么，或让下一会话继续 | 已知路线用 Action / Journey。可选 `--task` 自动分段，`play history` 离线看已证实的步骤和缺口。需要核对现场才用 `--current yes`。[同起点复验](../../docs/REPLAY.md)继续用 Fixture 和 Compare。没有额外计划执行器 |
| 把实验限制在合适的地方 | 新建自有 Chrome Profile。Android 写入需要专用测试 APK 本地声明，重新核对用户、包、构建与进程，Web 输入还要核对页面和文档。允许在该副本直接测试故障、连点和测试存档变化。旧 GER 的独立命令、状态机、审批与消费账本退出新路径。旧数据库和证据保留在原版本。根包无 npm 运行依赖 |

## 实测改变了哪些判断

- **创作与续改**。[三组独立对照](COMPARISON.md)中，无 GE、8.5、9.0 各完成首作和换人修改。没有测出 9.0 完整任务更快，九个会话的真实 Token 都不可得。普通工具可以继续使用。9.0 组的照相馆首版在连续接单时，另一方三晚都讲同一句。接手后改为按夜晚轮换，三个开场各不相同，计数仍按实际选择。该轮解决了屏外控件、独立页面摘要和跨命令文档标识不一致等实际问题。
- **实际输入**。[会话试验](OBSERVATION.md)比较 8.5、官方 Chrome DevTools CLI 和 9.0。位置一样、同名或同一选择器都可能指向替身。换乘站故障中，页面收到可信点击且抽屉关闭，原定外部按钮却未收到点击。新检查直接核对接收节点。
- **中断恢复**。[两次独立接手](HANDOFF.md)保留了首次交接缺口。工具调整后，新会话只拿任务目录、Skill 和工具位置，核对前 200 步，记录第 202 步，没给第 201 步补写结果。第 201 步有释放回执，页面接收与业务结果未知。实验支持保留内置 SQLite 做可选历史和并发互斥。
- **假通过**。[故障对照](REPRO.md)中，同一函数被触达、旧版本来就通过和修复确实改变了行为有三种不同含义。十次明确点击、一次点击结算两次、一次点击余额不足同样要分开。Android 还发现测试构建或用户变化会让旧记录误认当前页面，以及重启后沿用旧文档的问题。已用合成 ADB 和桌面 Chrome 做负对照，仍须实机复核。
- **技术取舍**。[研究与原型](RESEARCH.md)包括官方工具、近期论文、Node 原生 TypeScript 和 Codex 宿主枚举。没有增加守护进程、MCP、独立评审模型、矩阵语言或 SDK。现有工具不够用时，先保留可复现的失败再决定下一步。

## 固定源码与测试

基线 `ce22083fa382947ffc675b858ea46affeb77f255`。以下工程检查针对 `6997acc3c2b10020d5f16f04ed717bf2f4584ee4` 的开发包。较早的独立会话与工具对照保留原提交和原始结果，不倒算为最终包的首轮成绩。

macOS 27.2.1 ARM64，Node 26.13.0，Python 3.9.6，Git 2.54.0，Chrome 159.0.8154.113 无头。Python 测试用独立环境。浏览器测试使用新建 Profile、本地回环服务与中性内容。可选引擎为 [SugarCube 2.37.3](../../tests/neutral-story.cjs) 加自制短故事。另一些实验只用存档接口替身。无 DoL 数据。

| 实际检查 | 结果 |
| --- | --- |
| `node tools/typescript/build.cjs --check` | 78 个 Node 模块、20 个 DOM 模块、119 个生成物匹配 |
| `node tools/typescript/check-types.cjs` | 通过，含 68 个负对照 |
| `node --test tools/typescript/test/*.test.cjs` | 5 通过，0 失败，1 跳过，待 Windows 独占句柄 |
| `npm test` | 386 通过，0 失败，77 跳过 |
| 设置 `GE_TEST_CHROME`、`GE_TEST_STORY_FORMAT`、`DOL_PYTHON` 后 `node --test --test-concurrency=1 tests/*.test.cjs` | 同一套 463 项，462 通过，0 失败，1 跳过。仅 Windows 安装文件占用未运行 |
| `python -B -m unittest discover -s tests -p 'test_*.py'` | 10 通过，0 失败，0 跳过 |
| [GitHub Actions](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/actions/runs/52458474042) | 固定源码的 Ubuntu 检查通过。CI 未跑 Windows、真机或这套本地 Chrome 验收 |

## 独立 ZIP 与安装

从 Git 工作区执行，第二个命令单独复核。输出目录第一次必须不存在。

```sh
source_sha=6997acc3c2b10020d5f16f04ed717bf2f4584ee4
python3 -B experiments/ge9/archive.py "$source_sha" NEW_ARCHIVE_DIR
python3 -B experiments/ge9/archive.py "$source_sha" NEW_ARCHIVE_DIR --verify
```

- `DoL-Dev-Tools-9.0.0-dev.0.zip`，629901 字节，SHA-256 `c4a4d741fa74b2ba7b1c44946e5ab30a9421fda6db17ec292a54ecf71be18b64`。本机保留 ZIP、`artifact-manifest.json` 和 `SHA256SUMS.txt`。未提交二进制或私人材料。
- 201 个文件，逐个检查导出属性、白名单、CRC、Git blob 和 SHA-256，305 条本地 Markdown 行内链接及锚点通过。只有一个项目 Skill。首次试打包发现被排除的文档仍有入口，修正后重新固定提交。没有声称检查所有外部网站。
- 复制后分别换错来源提交、改清单、改校验文件、修改 ZIP 内 README 并重新生成合法 CRC。四个反例全部被拒。原包再次通过。
- 解压到源码之外带中文和空格的路径，不安装 npm 依赖。`npm run check`、CLI 版本、`--help json`、内置解析通过。另在两个全新主目录执行 [discovery.cjs](discovery.cjs)。宿主从未发现变为唯一启用，链接指向解压包。重复安装拒绝，保留已有文件及本地配置。没有修改用户的日常安装。
- 从 Git 目录运行测试驱动，将 `GE_ARCHIVE_CLI` 指向解压包的 `scripts/dol-dev.cjs`。`node --test --test-concurrency=1` 选择 `tests/` 下的 `cli-chrome`、`delivery`、`play-session`、`pointer-chrome`、`task-chrome`、`android-session`、`fixture-chrome` 七个 `.test.cjs` 文件及 `experiments/ge9/kill-window.test.cjs`，**31/31 通过**。这是复验，不能与 463 项相加。测试驱动和独立观察者仍在 Git 目录，用户 CLI 从独立包执行。

## 使用解压包重跑已知任务

所有原始浏览器数据、安装副本、记录和截图均留在本机。脚本入口见各篇的复跑小节。

| 入口 | 结果 |
| --- | --- |
| `project verify` 与 `project pack` | 两份照相馆源码换目录重建后 ZIP 与交付清单均逐字节一致。两版两种视口，4 份独立文档共 72 次点击，次日提示、实载脚本和公共文档摘要一致。修订版另用断网本地单页交替玩六晚，18 次目标点击，无外部请求 |
| `controls.cjs session` | 同名按钮、开放 Shadow DOM 能命中。遮挡、观察后替换、悬停替换被拒。未点到另一页。收到报错和原生弹窗提示，断连后拒绝继续 |
| `handoff.cjs` | 不带 `--hold`，复跑至第 201 步中断。保留 200 个确认和第 201 步缺口。独立接手的两次记录属于前述原试验 |
| `transfer.cjs` | 9 个计划项中 4 通过、2 个预设行为失败、1 次错装、1 次超时、1 项软键盘未测。最后一项独立条件仍能正常运行。两种视口另复查修复工程的实际输入，14 次均命中目标 |
| `tickets.cjs` | 12 轮保持区分度。重复结算保留故障的三步为 `try → offer → pay`。单删任一步不能重现。未证明这是所有路线的最短解 |

### 截图影响输入间隔

`overhead.cjs` 对相同起点轮换三种采集方式，每种各 3 轮。首次出现离群值，完整再跑一组，以下保留两批的全部 18 轮。每轮页面实际收到 10 次确认、结算 10 次。表中间隔按页面事件时间计算，每轮取 9 个间隔的中位数。

| 方式 | 6 个轮内中位数，毫秒 | 本轮目录观测最高字节 | 结束保留字节 |
| --- | --- | ---: | ---: |
| 前台会话 | 66.5、65.8、68.3、66.6、66.0、66.6 | 2759 | 2759 |
| Journey 加选定状态差分 | 67.1、67.4、67.0、66.5、66.4、66.7 | 100551–111994 | 100551–100565 |
| 再逐步加 PNG、DOM、CSS | 116.6、116.0、421.1、116.8、116.9、116.6 | 600382–616078 | 600382–600397 |

离群轮的最长单间隔为 1313.2 毫秒，点击步骤和采集步骤都变慢。复测没有重现，不能把单次离群归因给截图、应用或系统。其它五轮也显示重采集会改变此次试验的输入节奏。测时序时先正常输入，取证另跑。每轮起始 1514 字节，每 20 毫秒计文件长度，加上终点值。三组分别有 0、1、8 次目录采样未读全。未计 Profile、共用制品、进程内存和外层报告，不能当作空间上界、帧率或触摸到上屏指标。

## 离线声明的边界

用解压包的 `host test-app` 对一小段中性标记字节计算声明，独立计算的 SHA-256 与声明一致。输出 `declared` 和 `installed=not-checked`。这说明声明只固定参考文件及操作者声明的用途。它无法检验该文件是否真是 APK、是否隔离或是否已经安装。Windows 必须选择来源明确的专用单 APK，再在输入时核验设备上的实际构建。不能把离线声明单独当作环境验收。

## 验收界限

真实 Mod、ModLoader、真实游戏版本、存档兼容、Windows 和专用 Android 设备均未验证。桌面窄屏不代表系统键盘和手指。只证明了可比较的代表脚本，无法推出任意多包的全部代码已生效。旧记录未迁移。作者未出陌生题，待固定候选后按[接续任务书](WINDOWS.md)独立验收。
