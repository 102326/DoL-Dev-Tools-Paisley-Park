# Gold Experience 8.1.0 开发版 · Windows 与设备接续

正式 8.0.0 参照提交为 `a016978f39a47d7c6bc11f6f70ab537c8cad9022`。本轮开发分支为 `experiment/gold-experience-8.1`，前一批工具包基线为 `2e203ba958a55b0cb4b33ba0e8cd103285d5ca50`。M7 至 M11 的随包样例与配套测试在 `c981c9ecd0c9851b5c871861446f7036bcea6030` 齐备。`757c9d6d38815197e88e089845254899cc7cd9a0` 修正正则扫描预算，`316335ac1615ee1916c3ea2f8196f283b2f020a2` 将离线预检与写入场景的帮助分开。接手时以本次交付的 `artifact-manifest.json` 中的完整 `sourceCommit` 为准。后续若更换了源码或包，先确认差异，再决定复用哪些证据。此页随 Git 源码保留。

## Mac 已验证

### 首批 8.1 验证记录

以下为 `ebb54444a8587668446f69922539cfcff322c882` 的原始范围。

- Node 26.13.0、独立 Google Chrome 158.0.8127.108、临时 SQLite 和中性页面。开启 `GE_TEST_CHROME` 和 `GE_TEST_STORY_FORMAT` 后，用 `node --test --test-concurrency=4 tests/*.test.cjs experiments/gold-runtime/test/*.test.cjs` 跑过 691 项，690 项通过，0 失败。跳过了 Windows 独占文件句柄测试。构建工具单独测试的 Windows 共享锁也需要补验。
- [命令迁移](CURRENT_STATUS.md)覆盖 12 组入口。测试已检查 Chrome 首次绑定、同一标签页变更后拒绝旧操作、显式重绑、真实点击、读回 DOM 与状态，以及竞争输出路径不被覆盖。
- [热预览](PREVIEW.md)实测按钮 20 → 48 → 20 CSS 像素，离线拉帘可操作。被替换或经 CSSOM 篡改的样式拒绝撤销。[九宫格](VIEWPORT.md#一张图检查九种布局)逐格验证三档宽高、三档根字号及清理。页面锁死字号时保留部分记录。
- [隔离回场](STAR.md)验证首发事件、短暂空白、主文档过滤、无事不生成事故目录、15 步轨迹和隐私过滤。额外用 SugarCube 2.37.3 原版引擎加载自制中性故事，核对回合起点、实时变量和重绘文字。未运行 DoL。
- GER 使用独立临时 Store。已区分预留预算后的未派发、回场已核对、派发后结果未知。旧决策作废，其他 Session 的未决副作用仍阻止回场。回场不结算业务结果。

### 新增的五项检查

在 macOS 27.2.1 ARM64 上使用 Node 26.13.0、独立 Chrome 158、临时 SQLite 和中性 SugarCube 2.37.3。在 `757c9d6` 上启用 `GE_TEST_CHROME`、`GE_TEST_STORY_FORMAT` 和 `DOL_PYTHON` 后执行 `node --test --test-concurrency=2 tests/*.test.cjs experiments/gold-runtime/test/*.test.cjs`，734 项中 733 通过、0 失败、1 项 Windows 文件独占跳过。另有 Python 10 项通过。TypeScript 生成物和类型边界核对通过，构建用例 5 项通过、1 项 Windows 共享锁跳过。没有使用真实游戏或设备。

复跑时遇到过以下问题，Windows 若遇到同类现象可按阶段排查。

- 默认并发下，模拟宿主尚未打开就耗尽 10 ms 测试预算，普通正则计数也曾先耗尽 35 ms。现在测试使用可控时钟，明确核实打开一次、派发零次和关闭连接。正则每条最多 200 ms，整批 1 秒，超限或未执行都不算零次。修正后 `npm test` 通过 680 项，53 项浏览器用例和 1 项 Windows 文件独占跳过。
- 并发 3 时有一次自有 Chrome 在 15 秒内未就绪，现场没有调试端口记录，测试服务器收到 0 个请求。预览的四项用例单独复跑通过，随后并发 2 整套通过。启动原因未确认，未延长启动超时。若复现，请保留本次实例的 `startup-failure.json` 与本地浏览器日志，不要换用日常 Profile。

- [M7 变量](STATE_DIFF.md)在 3,001 个叶值中定位嵌套改写、新增、删除和指定计时噪音。循环引用、访问器和超限分支报告缺口。`$clock` 与 `$clockwise` 分开处理。同一对象出现在两处时保留两条路径。
- [M8 场景](STAR.md#用-json-造景)在自制 SugarCube 2.37.3 故事中预置 99，进入 Passage 后为 100，回场复读仍为 100。不存在的目标、部分无效赋值、断言不符、保存开启和派发后异常各有反例。
- [M9 冲突](MOD_AUDIT.md)在中性内容上验证了现有方法观察器、独立 Widget 表、匹配次数与执行次数的区别、文档代次和较早的 `!important` 声明。没有据此判定真实 Mod 责任。
- [M10 画布](MOD_AUDIT.md#画布与图层)用自建图层模型和真实浏览器 2D 接口验证了同图不同绘制次数、资源 404、并发、替换和清理。实际游戏的 Renderer 可能不公开这些字段。
- [M11 冒烟](SMOKE.md)先监看再进入或回场。已复现状态核对通过但渲染报错、额外变量延迟变化、业务信号迟到或消失、输入受保护、派发后断连等情况。第一处异常阻止后续用例。测试只用中性数据。

## Windows 先用中性样例

1. 核对 `git rev-parse HEAD`、`git status --short --branch` 和包摘要。按[验货说明](RELEASE_PACKAGE.md)在没有祖先依赖的新目录解压。确认版本、唯一启动器、12 组帮助和普通诊断不要求安装 XState。单独验证 [Skill 安装与发现](SKILL_INSTALL.md)，勿覆盖日常安装。
2. 在独立源码目录使用 Node 26+ 和锁文件。当前进程的 `GE_TEST_CHROME` 指向本机 Chrome 程序，`DOL_PYTHON` 指向含 Pillow 的 Python 3。路径可含空格及中文。使用以下 PowerShell 片段，各原生命令均在失败时停下。
3. `GE_TEST_STORY_FORMAT` 可指向经核对的 SugarCube 2.37.3 Twine 2 本地版 `format.js`。测试在读取时核对摘要，见 [neutral-story.cjs](../tests/neutral-story.cjs)。不提供该文件时此项跳过。不要用真实游戏文件替代。

```powershell
$ErrorActionPreference = 'Stop'
if (-not $env:GE_TEST_CHROME -or -not $env:DOL_PYTHON) { throw '请选择独立测试的 Chrome 和 Python' }
if ($env:GE_ARCHIVE_CLI) { throw '请先在没有解压包覆盖参数的新终端测试源码' }
& $env:DOL_PYTHON -c 'from PIL import Image, ImageDraw, ImageFont'
if ($LASTEXITCODE -ne 0) { throw 'Pillow' }
.\DoL-Dev.cmd --version
if ($LASTEXITCODE -ne 0) { throw '版本入口' }
.\DoL-Dev.cmd --help all
if ($LASTEXITCODE -ne 0) { throw '帮助入口' }
npm ci --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw '锁定依赖' }
# 已启用独立 Chrome，限制同时启动的测试文件数。两项通配符与 npm test 一致。
node --experimental-sqlite --test --test-concurrency=2 'tests/*.test.cjs' 'experiments/gold-runtime/test/*.test.cjs'
if ($LASTEXITCODE -ne 0) { throw '运行回归' }
npm ci --prefix tools/typescript --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw '构建工具依赖' }
node tools/typescript/build.cjs --check
if ($LASTEXITCODE -ne 0) { throw '生成文件' }
node tools/typescript/check-types.cjs
if ($LASTEXITCODE -ne 0) { throw '类型边界' }
node --test 'tools/typescript/test/*.test.cjs'
if ($LASTEXITCODE -ne 0) { throw '构建与文件占用' }
```

独立包需要先在包内验证缺 XState 时持久任务的可操作拒绝，再按锁文件安装并核对解析位置。在源码目录中运行下一组测试时，将 `GE_ARCHIVE_CLI` 设为解压目录内 `scripts/dol-dev.cjs` 的绝对路径。CLI 和随包样例来自解压包，测试驱动和独立检查器来自源码。保留实际通过、失败、跳过原因。

```powershell
if (-not $env:GE_ARCHIVE_CLI -or -not (Test-Path -LiteralPath $env:GE_ARCHIVE_CLI -PathType Leaf)) { throw '未指定解压包入口' }
if (-not $env:GE_TEST_CHROME) { throw '未指定独立 Chrome' }
node --test --test-concurrency=2 tests/cli-chrome.test.cjs tests/inject-chrome.test.cjs tests/contact-sheet.test.cjs tests/watch-chrome.test.cjs tests/star-chrome.test.cjs tests/state-chrome.test.cjs tests/stage-chrome.test.cjs tests/patch-audit-chrome.test.cjs tests/canvas-audit-chrome.test.cjs tests/smoke-chrome.test.cjs
if ($LASTEXITCODE -ne 0) { throw '解压包回归' }
```

## Windows 手工复跑

先在独立工具目录中建立新的 `artifacts` 文件夹。无需启动浏览器即可检查场景配方。

```powershell
.\DoL-Dev.cmd star stage --plan --file examples/workshop/station.json --out artifacts/stage-plan
if ($LASTEXITCODE -ne 0) { throw '场景配方不合法' }
```

用 `host start` 打开随包 `examples/workshop/panel.html`，在另一个 PowerShell 终端把 `GE_HOST_JSON` 设为刚刚输出的绑定文件。运行下列命令，验明正确性后再进入真实设备阶段。

```powershell
if (-not $env:GE_HOST_JSON -or -not (Test-Path -LiteralPath $env:GE_HOST_JSON -PathType Leaf)) { throw '缺少页面绑定' }
$ownedTarget = "chrome:$env:GE_HOST_JSON"
.\DoL-Dev.cmd play smoke --plan --file examples/workshop/smoke.json --out artifacts/smoke-plan
if ($LASTEXITCODE -ne 0) { throw '计划无效' }
.\DoL-Dev.cmd play smoke --file examples/workshop/smoke.json --target $ownedTarget --test-environment yes --exclusive-metrics yes --out artifacts/smoke-live
if ($LASTEXITCODE -ne 0) { throw '检查首个未通过项，不要重放' }
$result = Get-Content -LiteralPath artifacts/smoke-live/manifest.json -Raw | ConvertFrom-Json
if ($result.status -ne 'passed' -or $result.completed -ne 2) { throw '用例未全通过' }
$change = Get-Content -LiteralPath artifacts/smoke-live/case-2/state-diff.json -Raw | ConvertFrom-Json
if (-not $change.complete -or $change.changed -ne 1 -or $change.changes[0].path -ne '$readings' -or $change.changes[0].before -ne 41 -or $change.changes[0].after -ne 42) { throw '读数不符' }
```

检查 `case-1/state-diff.json` 中的读数未变，并核对第一项的 `manifest.json` 记录 `wait=satisfied`。打开 `case-2/sheet/contact-sheet.png`，对照 `sheet/manifest.json` 的九格样本和指标恢复。CLI 成功不能代替检查文件。发生目标变化时保留原目录，用 `host pages` 手动核对下一目标。

再用新的独立 Chrome 实例打开[信标图层](../examples/workshop/layers.html)，按[中性复跑步骤](MOD_AUDIT.md#先在本地试一遍)验证两层绘制、上层缺图、恢复和样式优先级。确认跟踪退出后原方法已恢复。

## 真实目标待验

- **Windows Chrome**　按 [PC 运行时](PC_RUNTIME.md)核对进程、独立 Profile、目标 ID 与 URL。再用 `DoL-Dev.cmd` 复跑中性样例的预览、撤销、监看、回场和布局检查。核对进程退出与临时样式清理。未捕获事故退出 0，抓到事故退出 2，失败或不完整退出 1。对照 `manifest.json` 和 `capsule.status`，不能只看退出码。
- **Android 测试 WebView**　先核对自有测试包、用户、PID、调试 Socket、页面和数据隔离。用明确 `--target android:SERIAL/PACKAGE --target-id ID --webview-socket SOCKET` 验证快照、原生与网页证据各自归属、真实输入、样式清理及可用的视口覆盖。切到后台、重建 WebView 或断连后，旧绑定须拒绝，不补拍为同一现场。无法核对清理时停止复用该测试现场。
- **真实游戏兼容性**　仅限家用已授权的可丢弃副本。先核对实际引擎、Mod、存储、同步及回场会执行的脚本。若存档通道开启、存储不明或状态不可无损表达，`diagnostic` 是保护结果，不能宣称回场通过。不得为通过测试清库或改玩家保护设置。可安全回场时独立核对 Passage、变量、可见状态和业务后果。保留商店、穿戴与保存见证的正负例，普通导航不得代行已移除的活动。
- **变量与造景**　先只读核对真实变量形状、循环、访问器和计时路径。用一个已知只改变 UI 的操作及一个有确定数值后果的操作对照。按真实结算信号取样。若游戏无法满足隔离、引擎和无损状态合同，记录具体拒绝条件，不做跳转或赋值。
- **补丁与样式**　用已审的本地替换规则对照命中、零命中、命中但字节不变、后续覆盖四种情况。仅在有明确授权且已经部署探针时采集同文档启动记录。比较 `patch.json` 与执行方实际记录，再将 `cascade.json` 和浏览器样式面板的命中及来源逐项对上。
- **画布与冒烟**　确认真实模型与选中画布的对象关系后，测试已有层、缺图、染色、被遮挡和重绘。未绑定时不能推定渲染器字段。先根据实际版本准备侧栏、搜索详情、穿戴预览、回合、设置等可安全复跑的场景，只对已审的隔离条件执行。用一个已知故障确认首错停止，检查页面、动作、变量、事故和布局各自的记录。不得操作真实存档。
- **交付判断**　保留原始证据在本机，只传脱敏结论。不要搬运个人浏览器、游戏、存档、Store 或未决动作。Mac 证据不能替代以上实测。本任务不授权发布、移动标签或合并主线。
