# Gold Experience 8.1 · Windows 研发接续

**2026-12-17 决定把后续开发移到 Windows。请从 M0 开始。** 本次只更新交接记录。下面的 M0–M6 是新一轮工作顺序，均待实施或复核。基线仍有造景、回场、冒烟命令，看到它们属于预期。旧版 M7–M11 的编号只用于追溯原实验。

- 继续使用 [experiment/gold-experience-8.1](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/experiment/gold-experience-8.1)。[裁剪前对照](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/dff863b3acd23420f6b3488b45e3347669cccf46)为 `dff863b3acd23420f6b3488b45e3347669cccf46`。后续文档提交可以在它之后。
- 旧 `experiment/star-platinum-8` 停在正式 8.0.0 的 `a016978f39a47d7c6bc11f6f70ab537c8cad9022`，核对时落后 20 个提交。不要从旧分支重做已经完成的工作。
- 8.1 暂不定代号。保留现有 12 组 CLI、Node 26、CDP、GER、Evidence 与项目回执。六项能力沿用现有命令族。本文中的 Live Dev Loop、blame 是研发目标，不能当作已有命令调用。
- 本轮取消多版本 × 多 Mod 的 Compat Matrix，冻结 Upstream Diff Radar。源码调查按需用 `source` 和 `git diff`。保留现有 Android Journey 的 `play matrix`。之前包含三个方向的下一版草案以本页的取舍为准。

## 第一件事

在独立工作目录核对分支、工作树、基线继承关系和实际帮助。若已有本地修改或分叉，先确认归属，保留原工作树。以下 PowerShell 片段适用于已取得本分支的源码目录。

```powershell
$ErrorActionPreference = 'Stop'
git status --short --branch
if ($LASTEXITCODE -ne 0) { throw '工作树状态' }
$branch = git branch --show-current
if ($LASTEXITCODE -ne 0 -or $branch -ne 'experiment/gold-experience-8.1') { throw '核对研发分支' }
git rev-parse HEAD
if ($LASTEXITCODE -ne 0) { throw '当前提交' }
git merge-base --is-ancestor dff863b3acd23420f6b3488b45e3347669cccf46 HEAD
if ($LASTEXITCODE -ne 0) { throw '核对历史或浅克隆范围，不要重置' }
node --version
if ($LASTEXITCODE -ne 0) { throw '需要 Node 26 或更高版本' }
.\DoL-Dev.cmd --help all
if ($LASTEXITCODE -ne 0) { throw '核对 Windows 启动器和命令范围' }
```

初次开发先按文末的源码说明准备锁定依赖。用临时 SQLite 和中性 HTML 固定旧行为。首个用例从 [Chrome Gameplay 测试](../tests/chrome-gameplay.test.cjs) 的双连接、可控时钟和未决回场入手。保留旧版本写入的最小合成状态，让裁剪后的程序也能验证接管，不依赖被删除的入口。严禁把正式 Store、玩家存档或日常浏览器数据当夹具。

## M0 · 先拆依赖，再删入口

1. **保护旧 Session。** [Runtime](../scripts/lib/game-runtime.cts) 的 `starAttempt` 与 `star-jump-unknown-inspect` 表示回场结果未确认。核对 [Goal](../scripts/lib/game-goal.cts) 与 [CLI](../scripts/dol-dev.cts) 的读取和提示。原租约内拒绝接管，过期后仍须检查原现场并显式恢复、重新观察。验证旧决策失效、已用预算不退还、未决业务回执不丢失、不擅自重放或结算。保留普通 GER 检查点。
2. **让监看独立取证。** [watch 的旧采集顺序](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/dff863b3acd23420f6b3488b45e3347669cccf46/scripts/lib/watch.cts#L81-L96)先冻结再截图，缺胶囊就判不完整。改为独立保存事故与截图。无引擎也能完整记录网页异常，截图失败保留部分证据。原有目标校验继续生效。
3. **从产品移除** `star stage`、`star freeze`、`star jump`、`play smoke` 和 `play start/request/resume` 上的 `--freeze`。逐一核对附属选项、错误码、生成物、专用样例、测试、帮助、双语 README、Skill 及文档链接。保留有独立价值的反例和旧证据。旧操作应在连接或写入前被拒绝，勿留兼容空壳。
4. **复核保留路线。** 普通 Debug 无需创建 Goal。用实际 CLI 复测 `star watch`、Action、Journey、GER 恢复和原 Android 矩阵计划，检查源码与解压包均无失效入口。

## M1–M5 · PC 六件套

| 阶段 | 基线可复用部分 | Windows 开发与可观察的验收结果 |
|---|---|---|
| M1 · Contact Sheet 优先 | [九宫格](VIEWPORT.md)已有手机竖屏、平板横屏、桌面宽屏 × 100%、120%、150% 根字号 | 强化单图标注与裁切、遮挡、溢出线索。放入已知布局缺陷和正常可滚动页面逐格核对。横向溢出为零仍可能有按钮落在首屏外。检查九张原图、总图、采样尺寸和指标恢复，采集不全保留缺口。 |
| M1 · 注入与热预览 | [inject](PREVIEW.md)已能预览 CSS、PNG/WebP Token、双图拉帘和撤销 | 显式启动开发会话，连续保存样式或动态 WebP 后就地预览。核对生效、替换、退出清理和他人改动保护。静态样例可比较图像摘要，动画另验资源、播放与撤销后的原样式。 |
| M2 · State Diff | [深层比较](STATE_DIFF.md)已有循环保护、别名处理、路径选择及可选 `--ignore` | 复测嵌套增删改、数组、共享引用、循环、访问器、超限、计时噪音与异步结算。对照纯 UI 操作和已知业务变化。默认不隐藏变化，只报告同一文档和选定范围内两个时点的净差异，保留覆盖缺口。 |
| M2 · Star Watch | [监看](../scripts/lib/watch.cts)、[页面探针](../probes/typescript/watch.cts)与 [Timeline](INSPECTORS.md) 已有首错、白屏、溢出与最近操作 | 正常期有界内存、事故目录零写入，不录私人输入。补 Passage、焦点、点击遮挡、文档代次、重载和 DOM/样式突增线索。Node 侧独立监测响应。分别复现正常动画、互刷、主线程阻塞和文档切换。只导出实际取得的事前轨迹、触发及事后观测，截图缺失写明原因，禁止借其他页面补拍。 |
| M3 · Blame | [补丁与样式调查](MOD_AUDIT.md)、[启动采集边界](knowledge/patch-capture-boundary.md) | 与 Watch 共用有界事件记录。用两个中性组件构造有次数上限的 A→B→A 互刷，关闭一侧做对照。分列执行、命中、内容变化、后续覆盖和最终可见结果，覆盖 TweeReplacer、Widget 与 CSS。能定位触发来源时附依据，仅有顺序、频率、静态命中或超时则保留未知。 |
| M4 · 完整 Live Dev Loop | [PC 宿主](PC_RUNTIME.md)启动时读取资源快照，[开发回执](DEV_RECEIPT.md)区分构建、加载与行为 | JS/Twee 沿用项目正常构建，整套资源快照换代，核对新文档、实载摘要与真实行为。只监听声明的输入，排除输出和证据。区分工具主动刷新与页面自激刷新。构建失败停止下游，旧包不能算新改动通过。断连先查现场，禁止盲目重装。开发态可保留现场，正式验收另用干净环境。 |
| M5 · Canvas | [信标样例](../examples/workshop/layers.html)及 [Canvas 探针](../probes/typescript/canvas-audit.cts) 已有中性图层与缺图追踪 | 在家用隔离副本核对实际 Renderer、CanvasModel 与目标画布的对应关系。对照正常、缺图、解码失败、染色、遮挡、重绘及恢复。分开记录模型声明、资源状态、实际绘制与可见结果。无法确定 Mod 来源时标未知，检查临时追踪已撤销。 |

之所以把热开发拆成 M1、M4，是为了先拿到样式反馈，再让监看能区分开发工具重载与页面反复互刷。不要为了测试卡死而制造无上限的死循环。中性验证先看工具能否诊断，再用授权现场验证判断是否成立。

## M6 · 联合验收与交付

- **源码。** 使用 [TypeScript 构建说明](../tools/typescript/README.md) 中的权威 `.cts` 输入，按需运行 `node tools/typescript/build.cjs --write-production` 并核对生成差异。新工作目录按根目录及 `tools/typescript` 各自锁文件安装依赖。下列命令用于复核，先设置当前进程的 `GE_TEST_CHROME` 和 `DOL_PYTHON`，分别指向 Chrome 与带 Pillow 的 Python 3。测试使用独立 Profile。可选的 `GE_TEST_STORY_FORMAT` 指向经核对的 SugarCube 2.37.3 本地 `format.js`，供[中性故事](../tests/neutral-story.cjs)使用。未提供时记清跳过项，不用游戏文件替代。
- **连续开发。** 在同一中性项目上跑两轮保存、预览、构建、换代、行为核对。加入错误构建、旧文档、互刷与实际缺图，检查工具能否停止、定位、保留现场。再从干净环境独立核实启动与业务结果。无需恢复已裁剪的冒烟编排。
- **解压包。** 按[验货说明](RELEASE_PACKAGE.md)核对候选源码、文件清单、摘要、启动器、帮助、文档链接、[Skill 安装与宿主发现](SKILL_INSTALL.md)。在无源码树依赖的新目录复跑保留的入口。Windows 文件占用和共享锁必须实际检查，记录失败与跳过原因。
- **实机边界。** Windows 先测自有 Chrome，再用授权、隔离、可丢弃的真实游戏副本。Android 仅对受影响的共享路径做定向回归，复核测试包、用户、PID、Socket、页面和重建后旧绑定拒绝。桌面视口模拟不能替代真实触控或设备性能。
- **记录。** 分开列出已实现、已验证、未验证和限制。只同步脱敏结论与必要合成样例，原始截图、日志、制品、存档及 Store 留本机。此次交接不涉及合并主线、打标签或发布。

```powershell
if (-not $env:GE_TEST_CHROME -or -not $env:DOL_PYTHON) { throw '先选择 Chrome 和 Python' }
if ($env:GE_ARCHIVE_CLI) { throw '源码回归请使用未设置解压包入口的新终端' }
& $env:DOL_PYTHON -c 'from PIL import Image, ImageDraw, ImageFont'
if ($LASTEXITCODE -ne 0) { throw 'Pillow' }
node tools/typescript/build.cjs --check
if ($LASTEXITCODE -ne 0) { throw '生成文件' }
node tools/typescript/check-types.cjs
if ($LASTEXITCODE -ne 0) { throw '类型边界' }
node --test 'tools/typescript/test/*.test.cjs'
if ($LASTEXITCODE -ne 0) { throw '构建与文件占用' }
node --experimental-sqlite --test --test-concurrency=2 'tests/*.test.cjs' 'experiments/gold-runtime/test/*.test.cjs'
if ($LASTEXITCODE -ne 0) { throw '运行回归' }
```

## 可复用的历史证据

[裁剪前的完整交接记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/dff863b3acd23420f6b3488b45e3347669cccf46/docs/HANDOFF_8_1_WINDOWS.md)保留旧包、样例、测试命令及失败记录。原文中造景、回场、冒烟的复跑清单已退出本轮验收。

- 原记录在 `757c9d6` 上使用 macOS ARM64、Node 26.13.0、独立 Chrome 158、临时 SQLite 与中性故事。Node 733 通过、0 失败、1 项 Windows 独占文件测试跳过。Python 10 通过。构建测试 5 通过、1 项 Windows 共享锁跳过。该数字不代表新范围通过。
- 旧验证曾在并发 3 时遇到 Chrome 未按时就绪，原因未确认。遇到同类问题保留对应实例的启动阶段证据，不切换到日常 Profile。后续并发 2 通过只能说明该次结果。
- 本次 Mac 只核对分支、源码和交接内容。未重新运行产品测试，未开展本轮 Windows、真实游戏或设备验收。
