# Gold Experience 8.1 · Windows 接续与实机验收

<a id="toolbox-windows"></a>
## 本轮任务 · 验证 8.1.1 之后的工具箱修复

请先用 **Windows 独立 Chrome** 验证点击、九宫格和终端摘要，再用可恢复的真实游戏副本和 **Android 可调试 WebView** 核对实际行为。原来的 Windows M6 记录只供追溯。这轮不用做六任务 A/B，不改正式分支，不发版。

- 测试分支 [test/8.1.1-toolbox](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/test/8.1.1-toolbox)。交接时分支比代码提交多一次任务书更新，以下命令会核对差异。
- [固定代码 7ba5ecc](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/7ba5eccab9e7f8c0376b08a83760fa8802f10bf6) · [与正式版 v8.1.1 比较](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/compare/d939c261eb027f5be1101f0eea26274718dbb4eb...7ba5eccab9e7f8c0376b08a83760fa8802f10bf6)。两者均显示 `8.1.1`。旧版下载包没有本轮修复，不能只看版本号。
- Mac ARM64、Node 26.13.0、Chrome 158 用中性样例完成了以下检查。Node 750 通过、1 项 Windows 跳过，TypeScript 5 通过、1 项 Windows 跳过，Python 9 通过、1 项可选 Pillow 像素比较跳过，均无失败。独立 ZIP 的 256 个文件与 Git 一致，24 项 Chrome 检查全部通过。已验证安装和路径解析，未验证 Windows 上新会话能发现 Skill。没有运行真实游戏或连接设备。

### Windows 回传 · 2026-12-19

起点 `dd9f732e249f9eeb734f038d7a8c4b0f46d4eb4b`（代码 `7ba5ecc`）。Windows 11 build 26340、Node 26.13.0、Chrome 159.0.8154.59。仍显示 8.1.1。下面是测试分支结果，尚未发布。

- **修复**。独立面板完成九宫格后窗口滚动从 161 回到 0，回归用例复现 200 → 150。现在清除模拟尺寸后，在原绑定文档恢复并核对窗口偏移。未确认恢复时不出总图。修后实测 161 → 161。另修正 Doctor 测试替身仅识别短命令的问题，初跑 748 通过、1 失败、2 跳过，保留自定义 ADB 和 Python 路径复验。
- **回归**。最终 Node 749 通过，跳过 macOS 权限和非普通文件输入两项。Python 10 通过。TypeScript 105 + 24 个模块、154 项生成物一致。安装、构建与源码查询专项 30 通过、2 跳过，含两项 Windows 文件占用。独立修复包 SHA-256 `5dcf14881929069fbf3afabc960bba5991ec258967826d61faa27f1c76f12ef6`，临时树 `f5dd6cd5c644cc387aa55bd6c697149618ff2ac4`，256 文件逐项核对。无 Python 的 Chrome 组 24 通过。独立安装和解析均指向解压包，未验证新 Codex 会话自动发现。
- **可见 Chrome**。面板按钮中心命中，背景 rgb(18, 77, 73)，一次鼠标操作使计数从 0 到 1。三种尺寸和三档字号拼图 2120×2190，摘要一致，采集后标签、计数、窗口尺寸、字号和偏移与采集前相同。源码查询 16 个候选，终端前五个位置与文件一致。
- **隔离游戏副本**。HTML SHA-256 `9ecc02d91e481054bed564a4fe1975dd5c2e38edc051e9fac350ae5bebe282a5`，0.5.12.13、ML 2.101.1、SugarCube 2.36.1+34，Loader 列出 22 项。首次未完成欢迎确认时真实弹层阻挡点击。新副本按正常界面确认后，侧栏一次可信点击由收起变为展开。受控遮罩和悬停替换分别返回 covered、changed，均停止第二步且没有额外点击。刷新后旧绑定被拒，同目标核对 URL 并重新绑定后读到 Start。
- **Android 17 测试平板**。显式指定 ADB 后 Doctor 完整。核对前台、进程、socket 和目标后，同一界面设置按钮中心命中。能读计算色，层叠来源不完整。CDP 鼠标一次打开面板。用户反馈手指关闭再点开，同一文档确认面板打开，未保留完整触摸事件序列。手机尺寸 100%、120% 成功，150% 在 Page.captureScreenshot 超时，两次均无完整总图。样式已清理，视口 1363×876、16px、窗口偏移恢复。一次重载后旧绑定拒绝，目标 ID 不变，新绑定先观察到游戏仍在初始化，随后读到 Start 且按钮再次命中。自有 Chrome 已关闭，ADB 转发恢复为空，平板回到桌面。没有改设置或操作存档。

### 1. 取到正确源码

在新的 PowerShell 7 窗口选择一个个人开发目录。除单独启动 Chrome 的窗口，以下各段沿用同一窗口。使用新目录，保留已有工作树、历史记录和所有待确认操作。

```powershell
$ErrorActionPreference = 'Stop'
function Invoke-GoldHandoffCommand([string]$Program) {
    & $Program @args
    $rc = $LASTEXITCODE
    if ($rc -ne 0) { throw "$Program exited $rc" }
}
$Branch = 'test/8.1.1-toolbox'
$Fix = '7ba5eccab9e7f8c0376b08a83760fa8802f10bf6'
$Repo = 'https://github.com/102326/DoL-Dev-Tools-Paisley-Park.git'
$Work = Join-Path $PWD ("ge-toolbox-" + [guid]::NewGuid().ToString('N'))
Invoke-GoldHandoffCommand git clone --single-branch --branch $Branch $Repo $Work
Set-Location -LiteralPath $Work
$Tip = Invoke-GoldHandoffCommand git rev-parse HEAD
Invoke-GoldHandoffCommand git merge-base --is-ancestor $Fix $Tip
$Delta = @(Invoke-GoldHandoffCommand git diff --name-only $Fix $Tip)
if ($Delta.Count -ne 1 -or $Delta[0] -ne 'docs/HANDOFF_8_1_WINDOWS.md') {
    throw '分支内容已变化。先核对固定提交和新增差异，再决定验收范围。'
}
if (@(Invoke-GoldHandoffCommand git status --porcelain).Count -ne 0) { throw '工作树有改动，请保留并检查' }
"Testing $Tip"
Invoke-GoldHandoffCommand node --version
Invoke-GoldHandoffCommand .\DoL-Dev.cmd --help
Invoke-GoldHandoffCommand node scripts/dol-dev.cjs play action --help
Invoke-GoldHandoffCommand node scripts/dol-dev.cjs source --help
```

确认 Node ≥ 26、帮助里同时有 `web-click` 和 `web-activate`，`source` 的 `--out` 标为可选。先用当前工作树的 CLI，不要让旧全局 Skill 选到别处。

### 2. 在 Windows 复核独立包和文件占用

下面的脚本把 ZIP 和解压目录放在本机临时目录。按需将 `GE_TEST_CHROME` 改为实际的 Google Chrome 可执行文件。在本轮终端临时指定不存在的 Python，专门验证拼图不依赖解释器。需要复跑可选通用故事用例时，再把 `GE_TEST_STORY_FORMAT` 指向[仓库校验过的引擎文件](../tests/neutral-story.cjs)。缺少它时须记录这一个跳过。

```powershell
$Run = Join-Path ([IO.Path]::GetTempPath()) ("ge-check-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Run | Out-Null
$Zip = Join-Path $Run 'toolbox.zip'
$Bundle = Join-Path $Run 'unpacked'
Invoke-GoldHandoffCommand git -c core.autocrlf=false -c core.eol=lf archive --format=zip "--output=$Zip" $Tip
Expand-Archive -LiteralPath $Zip -DestinationPath $Bundle
$Cli = Join-Path $Bundle 'scripts/dol-dev.cjs'
$env:GE_ARCHIVE_CLI = $Cli
$env:GE_TEST_CHROME = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
if (-not (Test-Path -LiteralPath $env:GE_TEST_CHROME -PathType Leaf)) { throw '请指定实际 Chrome 路径' }
Invoke-GoldHandoffCommand npm.cmd --prefix $Bundle run check
"临时目录 $Run"
"浏览器 $env:GE_TEST_CHROME"
$PriorPython = $env:DOL_PYTHON
try {
    $env:DOL_PYTHON = Join-Path $Run 'no-python.exe'
    Invoke-GoldHandoffCommand node --test --test-concurrency=2 tests/pointer-chrome.test.cjs tests/contact-sheet.test.cjs tests/cli-chrome.test.cjs tests/patch-audit-chrome.test.cjs tests/canvas-audit-chrome.test.cjs
} finally {
    $env:DOL_PYTHON = $PriorPython
}
Invoke-GoldHandoffCommand npm.cmd ci --ignore-scripts --no-audit --no-fund
Invoke-GoldHandoffCommand npm.cmd ci --prefix tools/typescript --ignore-scripts --no-audit --no-fund
Invoke-GoldHandoffCommand node tools/typescript/build.cjs --check
Invoke-GoldHandoffCommand node --test tests/install-skill-failures.test.cjs tools/typescript/test/build.test.cjs tests/source-find-cli.test.cjs
```

确认两个 Windows 文件占用用例实际执行。构建测试会寻找 `Program Files\PowerShell\7\pwsh.exe`。按[安装说明](SKILL_INSTALL.md)在独立测试项目安装解压包里的 Skill。用全新 Codex 会话确认发现的是这份 Skill，解析结果指向 `$Bundle`。不要覆盖现有安装。普通查样式无需建持久任务。安装、路径解析、宿主发现分别记录。

### 3. 用一个按钮核实整条链

先在原窗口查看 `$Run` 和 `$env:GE_TEST_CHROME`。另开 PowerShell 7 窗口，按提示输入这两个路径。选一个空闲端口，保持该窗口运行。终端显示 `hostFile` 后，再回原窗口。

```powershell
$Run = Read-Host '本轮临时目录'
$Chrome = Read-Host 'Chrome 可执行文件'
$Bundle = Join-Path $Run 'unpacked'
node (Join-Path $Bundle 'scripts/dol-dev.cjs') host start --file (Join-Path $Bundle 'examples/workshop/panel.html') --chrome $Chrome --mode visible --port 18767 --out (Join-Path $Run 'panel')
if ($LASTEXITCODE -ne 0) { throw '浏览器启动或清理失败，请检查本轮实例' }
```

确认中性面板处于前台，`Readings` 仍是 0，`Log reading` 按钮可见。小窗口可能需要滚动。核对 `hostFile` 与下面的 `$HostJson` 相同。原窗口先跑只读检查。

```powershell
$HostJson = Join-Path $Run 'panel/chrome/host.json'
$Target = "chrome:$HostJson"
Invoke-GoldHandoffCommand node $Cli audit --mode cascade --target $Target --scope '#add' --property background-color
$Hit = Invoke-GoldHandoffCommand node $Cli audit --mode hitboxes --target $Target --scope '#add' | ConvertFrom-Json
$Hit
if ($Hit.centerHit -ne $true -or $Hit.truncated) { throw '先检查滚动位置和遮挡，重新观察后再决定是否点击' }
```

Mac 同一面板上，按钮在屏外时 `centerHit` 为 `null`，点击返回 `outside`。移入视口后测得背景色 `rgb(18, 77, 73)`，中心命中，点击后数值从 0 变为 1。只对确认过的中性面板执行下一段 **一次**。

```powershell
$Action = Join-Path $Run 'click.json'
New-Item -ItemType File -Path $Action -Value '{"type":"web-click","selector":"#add"}' | Out-Null
Invoke-GoldHandoffCommand node $Cli play action --target $Target --file $Action --test-environment yes --out (Join-Path $Run 'click')
```

先核对面板数字恰好变为 1，`click/manifest.json` 中 `input` 为 `cdp-mouse`，`status` 为 `dispatch-acknowledged`。动作超时、目标变动或计数不符时，保留现场，停止后续动作。不要重发，也不要改用 `web-activate` 补点。后者只测控件逻辑，允许绕过遮挡。自动化反例见[点击回归](../tests/pointer-chrome.test.cjs)。

独占该页面，确认没有其他设备模拟，再生成[九宫格](VIEWPORT.md#一张图检查九种布局)。

```powershell
$Grid = Join-Path $Run 'grid'
Invoke-GoldHandoffCommand node $Cli audit --mode contact-sheet --target $Target --out $Grid
$Report = Get-Content -Raw -LiteralPath (Join-Path $Grid 'manifest.json') | ConvertFrom-Json
$Image = Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $Grid 'contact-sheet.png')
if ($Report.status -ne 'complete' -or $Report.observedViewportRestored -ne $true -or $Report.sheet.sha256 -ne $Image.Hash) {
    throw '请核对九张原图、拼图摘要和视口恢复记录'
}
```

打开 2120×2190 总图，核对三种视口和 100%、120%、150% 字号，查看 `review`、`limited` 和遮挡标注。检查原视口、根字号、标签页和计数。采集完整仍可能存在布局问题。用 `source` 和[示例查询](GAME_SOURCE.md#有界候选工具与接续)在授权源码上查一次，检查终端只列前五个相对位置，再用 `--out` 保留明细比对。遇到退出码 2，先查缺失或截断原因。

### 4. 真实游戏和 Android 分开验收

1. **Windows 真实游戏副本**。另起隔离 Chrome，记录实际加载的游戏、Mod 版本和制品身份。选择无消费、可撤回的菜单操作，核对无遮挡时只发生一次预期变化。在测试副本用遮罩挡住同一控件，确认普通点击被拒绝、计数不变且后续步骤停止。检查悬停后替换节点、刷新后旧绑定失效。重新确认精确页面和 URL 后才[重新绑定](PC_RUNTIME.md#启动与资源)。页面未确认时不点。不要把仅收到点击事件写成业务通过。
2. **Android 接线**。仅使用获准、可恢复且可调试的测试安装。按[设备说明](DIAGNOSTICS.md#快速入口)核对 `doctor`、当前 Android 用户、设备、包、前台进程、WebView socket 与页面 ID。多目标时不按标题猜。先用 `hitboxes` 和 `cascade` 复核同一控件，再分开记录 WebView 的 CDP 鼠标和人工触摸行为。检查重载或进程重建后旧目标停止，未确认的操作不重放。浏览器鼠标结果不能代替真实触摸。
3. **Android 九宫格**。保留步骤 3 的独立 Chrome 供本机拼图。下面三项由现场确认后赋值，多 socket 时明确追加 `--webview-socket`。确认独占模拟、无已有覆盖。若设备不支持模拟，记录失败阶段和清理结果，不用 PC 图替代。

```powershell
if (-not $Serial -or -not $Package -or -not $PageId) { throw '先核实设备、应用和页面' }
$AndroidArgs = @('--target', "android:$Serial/$Package", '--target-id', $PageId)
# 多个 socket 时，确认唯一名称后再启用下一行
# $AndroidArgs += @('--webview-socket', $VerifiedSocket)
Invoke-GoldHandoffCommand node $Cli audit --mode contact-sheet @AndroidArgs --test-environment yes --exclusive-metrics yes --renderer "chrome:$HostJson" --out (Join-Path $Run 'android-grid')
```

4. **收尾**。检查 Android 原视口、字号、转发列表和临时页面。只清理本次拥有的资源。用 Ctrl+C 停止自己启动的 Chrome 服务，核对退出结果。原有 GER 数据库和未决记录不要清空、迁移或结算。实测只用可恢复副本，不使用日常浏览器或正式存档。

### 5. 回传结果

按 Windows CLI、独立包、真实游戏、Android WebView、人工触摸分别记录 `$Tip`、实际工具和系统版本、输入身份、观察结果、失败或跳过原因、清理情况及剩余限制。明确列出尚未验证的项目。只提交脱敏结论。原图、设备序列号、个人路径、Profile、存档、数据库、回执原件和游戏资源留在本机。若需要修复，在测试分支复现并复验受影响路径。合入和发布另行决定。

---

<details>
<summary>8.1.0 研发与 Windows M6 历史记录（按需展开）</summary>

## 8.1.0 历史研发接续

**Windows 已走通 [M6 联合验收](#windows-m6)。** 中性工程、真实游戏起始页和平板的结果分开记录。原验收条件与裁剪前对照仍在本页。交接时先核对当前分支提交和工作区，再按尚未覆盖的实际场景接续。旧 M7–M11 只用于追溯早期实验。

- 原研发分支 `experiment/gold-experience-8.1` 的最终源码见 [v8.1.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/v8.1.0)。[裁剪前对照](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/dff863b3acd23420f6b3488b45e3347669cccf46)为 `dff863b3acd23420f6b3488b45e3347669cccf46`。后续文档提交可以在它之后。
- 旧 `experiment/star-platinum-8` 停在正式 8.0.0 的 `a016978f39a47d7c6bc11f6f70ab537c8cad9022`，核对时落后 20 个提交。不要从旧分支重做已经完成的工作。
- 8.1 暂不定代号。保留现有 12 组 CLI、Node 26、CDP、GER、Evidence 与项目回执。六项能力沿用现有命令族。用 `project live` 接续连续构建。故障归属结合 `star watch` 和 `audit` 判断。
- 本轮取消多版本 × 多 Mod 的 Compat Matrix，冻结 Upstream Diff Radar。源码调查按需用 `source` 和 `git diff`。保留现有 Android Journey 的 `play matrix`。之前包含三个方向的下一版草案以本页的取舍为准。

## 贯穿 M0–M6 的两条工程原则

**不重复造轮子。** 先查现有实现和 Node 26、Chrome、CDP 能力。仍有缺口时再评估轻量纯 JS 库，默认不新增依赖本地编译或平台原生二进制的 npm 包。替换已验证的实现前，用同一份样例比较正确性、安装步骤和维护成本。把自研精力留给 DoL 的运行态判断和故障归属。

- **M1、M4** 复用 [inject 的离线拉帘](../scripts/lib/preview.cts)。九宫格可用同一批九张截图对照[8.1.1 的 Pillow 拼图](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/d939c261eb027f5be1101f0eea26274718dbb4eb/scripts/lib/contact-sheet.py)和独立 Chrome 页排版。保留摘要、尺寸、标注及清理校验，截图不得交给被测页。文件监听先试 Node 的 `fs.watch`，合并重复通知并复核实际输入摘要。用连续保存、临时文件替换和分段写入检验是否漏更或重复构建，再决定是否引入库。
- **M2、M3、M5** 保留[变量采集](../probes/typescript/state-tree.cts)和[深层差分](../scripts/lib/state-diff.cts)，复用现有 CDP、Timeline、Patch、样式和画布观察。重点补多 Mod 互刷的触发线索、规则实际生效情况及 Renderer 图层与素材的对应关系。

**节省 Token。** 以完成同一任务、得出同样可靠的结论为前提，减少无关阅读和重复调用。M0 让 Skill 按任务直达必要章节，帮助定位到具体子命令。M1–M5 让终端先给出关键发现、覆盖缺口和证据位置，详情按需读取。保留机器可读输出、退出码、目标身份、隐私和未决操作保护。M6 按[对照方法](#token-check)验证，不硬设 Skill 字节上限或节省比例。

## Windows 起步

在独立工作目录核对分支、工作树、基线继承关系和实际帮助。若已有本地修改或分叉，先确认归属，保留原工作树。以下 PowerShell 片段用于核对正式版源码。早期测试仍以各自标明的提交为准。

```powershell
$ErrorActionPreference = 'Stop'
git status --short --branch
if ($LASTEXITCODE -ne 0) { throw '工作树状态' }
$head = git rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $head -ne 'd24c2e97ad2ad3869de9d07b0ed7529801248599') { throw '核对 v8.1.0 源码' }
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

### Windows 首轮观察

- 验包要按安装合同核对 Skill。安装后的文档链接指向解压包的绝对位置，其余内容仍须与包内一致。首次按源码逐字比较安装结果失败，纠正后已核对链接和 resolver。另一次解压回归发现 CLI 测试的预加载替身指向源码树，未能拦截测试用的虚拟设备。现在从 `GE_ARCHIVE_CLI` 所在位置解析替身，测试的入口和模块来自同一份工具。

- 从 `7b7cf63` 的原实现写出[合成旧任务和租约](../tests/fixtures/legacy-return.json)。原现场不可达时旧代码提前放开暂停。修复后在原资源检查、新观察与二次核对均成立时才在事务中换代。两个 SQLite 连接验证原租约、预算、旧决策失效、并发接管和其他任务的未决回执。命令行回归也覆盖删除的入口和保留的 Android 矩阵离线计划。
- Windows、Node 26.13、Chrome 159，独立 Profile。Chrome 首次回绘前后出现 112 个不同像素，只做 1360 → 1359 → 1360 的宽度对照也得到相同的一对摘要。中性示例改在首次回绘后比较，仍要求撤销后的 PNG 摘要和控件样式完全相同。首轮 Node 702 通过、1 失败，修正后 703 通过、0 失败。两轮均跳过 3 项，包括 macOS 权限、特殊文件、未提供的可选 SugarCube 故事。构建 6、Python 10 通过。随后补充 Android 文档与进程失效提示，相关 34 项和生成物检查通过。
- 授权家庭平板，Android 17、WebView 158、同一测试 APK 与用户。一次普通启动，`doctor`、`host inspect`、`snapshot --only env`、5 秒 `star watch`。发现唯一页面，监看无事故目录。`StartConfig` 为 0.5.12.13，独立 GameVersion 未取得。一次起始页重载，进程、页面 ID 和 URL 不变，loader、默认 context 均变，旧 client 拒绝，旧监看退出 1，未跨页补拍。原 CLI 只报通用错误，后加专用提示，未用第二次重载追测文案。新绑定首次已显示文档 complete，但还没有 Passage，后续同一文档才读到 Start。未操作游戏业务、Mod 或存档。
- 同页两张隐藏画布。`Renderer.lastModel.canvas` 指向其中一张的 2D 上下文，另一张没有绑定。真实模型 580 层，原命令只投影前 128 层，后续 452 层中还有 3 层声明显示。两次只读调查都标为 partial。同一页面的图层声明不能证明绘制、可见性或 Mod 归属。PowerShell 下含重定向符的选择器使用直接 Node 入口，详见[诊断说明](DIAGNOSTICS.md#快速入口)。

### 平板窗口内提前核对的 M5 子项

同一个起始页的新绑定上，`Renderer.lastModel` 的原型与 `CanvasModel.prototype` 一致，模型与 `lastCall` 指向同一 2D 上下文。`layers`、`layerList` 和 `lastCall` 中 580 个对象的身份及顺序一致。五次分段读取覆盖 128 + 128 + 128 + 128 + 68 层，声明显示 18 + 3 + 0 + 0 + 0。两段含声明显示层的复查中，21 层的原图对象和处理后对象都是不同的 Canvas。来源与缓存对象能核对，无可见矩形。保留 `partial`，没有取得图片元素的解码证明。中性 Chrome 单独验证后段索引、缓存对象绘制、源地址不符、损坏图片的解码失败与替换、撤销监听。真实平板未安装绘图钩子、改动图层、进入存档或验证上屏。返回系统桌面后没有遗留转发。

### M1 · 九宫格与控件复核

Windows Chrome 用[九宫格](VIEWPORT.md)对照 3 个视口和 3 个根字号。中性页九格的根元素横向溢出均为 0，手机宽度下三个字号仍各发现一处祖先裁切和一处链接中心未命中。可滚动区域、首屏下方控件单列。采集后页面尺寸和滚动位置未变。超过节点预算的对照页生成了九张图，九格均标明检查范围有限。首次给总图加框时标注名遮蔽了原档名，导致拼图失败，改正后按同一入口复测。另用中性示例的窄屏改版检查了总图与原图。使用现成 Pillow 合成，未另建浏览器渲染进程。未测试真机触控。

### M1 · 连续预览

在 Windows 独立 Chrome 上，`inject --watch` 复用了原文档绑定、预览回执、截图与离线拉帘。Node 监听文件所在目录，复读指定文件并比较实际内容，无需另装依赖。重复保存、无关文件、临时文件替换、两次相隔 40 ms 的分段写入、截断图片和无效 CSS 均有对照。最后的输入无效时，保留前次画面并以非零退出。已替换的旧回执不能撤销新样式。页面编辑了 CSSOM 或同 URL 重载后，停止并保留未知清理状态。

- 受控 WebP 采用 8 × 8 两帧无损动画。在同一文档实测命中红、蓝两张对照 PNG 摘要，退出后恢复原样。不能由此推断动画帧率。
- 在 Windows 用 `DoL-Dev.cmd inject` 和独立的 `panel.html`，连续更新到 `night.css`，观察到 `watching → updated → reverted`、截图不同、最终无本次样式。验证了定时退出，没有模拟强杀后的恢复或系统级 Ctrl+C。该路线不构建业务 Mod，不重载游戏。

### M2 · 观察窗口与故障线索

- [状态差分](STATE_DIFF.md)用一次点击和由 Promise 控制的结算时点分开核对。纯 UI 操作净变化 0。订单 ACK 时忽略计时字段也为 0，结算后原始对比 4 条，减去计时字段得到新增、删除和更新各 1 条。首次测试把语句直接传给只接收表达式的客户端失败，修正了夹具。1203 条变化超出 1024 条明细，分类计数仍含后段的 NaN 和 undefined。别名、循环、访问器、超限及不完整覆盖仍走原实现。
- [Watch](STAR.md)原先在受控的主线程阻塞、两个节点反复改样式时安静结束。页面换址或同址重载会拒绝旧文档，但没有失联前现场。Windows Chrome 中性页现可区分正常动画、持续多目标样式写入和 2.1 秒阻塞造成的响应延迟。受控点击在中心被覆盖时以脚本触发，记录了按钮消失、焦点回到 body、正文换代。另两例文档失效保留上一读数和缺图原因，不补拍。不能凭这些判断是哪两个 Mod 互刷。
- 复核时原平板已休眠，未唤醒。M0 的平板实测仍对应当时的代码，不能替代这次新增字段与丢失现场保存的设备验证。

### M3 · 冲突线索

- 两个中性组件交替更新，单次调用深度封顶，计时器最多执行 96 次。关闭一侧未触发。双开触发持续写入，Chrome 警告栈给出了同一调用位置经另一位置再次进入的三帧。初次实际运行中，高频警告曾挤掉触发前的栈，且无堆栈的缺图对照失败。现保留采样时最近的一份重复位置，命中后只取触发时刻以前的证据。跨消息交替、缺失帧和触发后的栈均有反例。这不能指认实际 Mod。
- Windows 独立 Chrome 中，沿用已有观察器与中性替身验证两次 `do_patch` 的方法边界、发布摘要以及后续正文不同。替换处理函数时 Widget 声明和注册状态保持不变，处理函数摘要改变。另从 [SugarCube 2.37.3 上游发行页](https://github.com/tmedwards/sugarcube-2/releases/tag/v2.37.3)获取 Twine 2.1 local 的 `format.js`，核对 [既定完整摘要](../tests/neutral-story.cjs)后验证真实引擎的中性 Widget。没有随包分发引擎。CSS 对照中，隐藏、覆盖均未改变同一属性的计算值。
- 以上未接入真实游戏的 TweeReplacer 启动窗口，不推断逐规则命中次数、最终作者或像素归属。

### M4 · 同一项目连续保存

[`project live`](DEV_RECEIPT.md#保存后自动重建)沿用构建回执、独立 Chrome 启动器和脚本检查。在同一中性 Git 工程上，首轮、两次间隔 40 ms 的 JS 写入和一次临时文件替换 Twee 输入，产生三套不同的输入、资源和文档摘要。端口和测试 Profile 保持相同。每轮分别核对 ZIP、本轮输出脚本、CDP 脚本文本与页面探针。测试驱动只提取一行中性文字，未验实际项目的 Twee 编译器。

无关文件、相同内容、回执落盘未重复构建。脚本与 ZIP 字节不符时不启动浏览器，行为不符时保存失败。第四轮构建失败时没有启动第四个浏览器。另测页面自行重载，不重新派发。首轮反例还发现绑定文件被修改后会继续换代、重复目录只报通用错误，修正后分别停止并指出原因。独立配置会保留部分本地数据，正式复验需另起干净环境。

### M5 · 画布内部与可见画面

同一中性图层在独立 Chrome 中先后以 `invert(1)` 和 `none` 绘制。页面自行读取中心像素，确认从黑到白再到黑。第三次绘制发生在不透明遮挡下，画布内部已变化，浏览器整张 PNG 摘要保持不变。级联检查的中心命中依次为是、否、是。移开遮挡后，截图与最初完全相同。两次跟踪到的绘制都指向图层 0，原方法与描述符已恢复。产品不读取测试页面内的像素，`finalComposition` 仍保留未知。平板的实际观察范围见前文。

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

<a id="windows-m6"></a>

### Windows M6 实测

运行代码固定在 [1a6bd0d](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/1a6bd0d283dceb241039d7fd781fa7cef127a9a8)。使用 Windows、Node 26.13.0、Chrome 159。下列数字对应这份源码。交接文档更新后，按新提交另验解压包。

- **同一中性工程。** 两轮都先把按钮宽度从 152 px 预览到 173 px，退出后恢复原宽。保存 JS、再保存 Twee 后，显示依次从 Harbor 1 变为 Harbor 2、Signal 2。每次都取得新文档。重新读取旧回执，历史行为通过仍在，当前源码须重建、当前实载未知。
- **出错后继续。** 监看记录了两个组件轮流修改页面和同一调用位置再次进入，未给具体 Mod 定责。实际点击触发图层图片 404，重绘后资源恢复。随后让第四轮构建失败，确认只有前三轮通过，第四轮没有启动浏览器。修复输入后，用全新配置独立构建和加载，资源摘要、实际脚本文本摘要与第三轮一致，行为再次通过。
- **Windows 游戏起始页。** 两个独立 Chrome 配置使用同一份本地 0.5.12.13 输入，SugarCube 2.36.1、ModLoader 2.101.1。停在 Start，`inject --watch` 在原文档把轮廓偏移从 0 改为 −3 px、−5 px，退出后回到 0。所选一个数值字段无净变化。此页有画布，但未绑定模型，复杂级联也没有得出中心命中结论。没有套用平板结果。
- **同一输入的对照。** 监看在预览生效前已收到 `console.error`。另开独立配置，全程不预览，仍收到相同消息摘要和堆栈位置的首条错误。原因未知。对照页 Evidence 保留了 165 条错误级 Console 记录和 1 条异常，事件截断且缓存重放情况未知，不能据此计算新错误发生率。两次都关闭了自有宿主，未操作游戏业务、Mod 或存档。
- **源码回归。** Node 736 通过、0 失败，跳过 macOS 权限与特殊文件 2 项。Python 10 项、构建工具 6 项通过，含 Windows 文件占用、回滚和共享锁。类型和生成物核对通过。平板数据来自前文 M0 和 M5 的现场，没有在后续代码上重跑整套设备测试。

### 复核方法

用 `node --test --test-name-pattern="joined workshop" tests/live-chrome.test.cjs` 可复查中性联合场景。配置见下。用 `GE_TEST_KEEP` 指定已存在的私有目录可保留本轮测试项目和原始回执，默认只留测试输出。不要将这些目录放进 Git。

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

<a id="token-check"></a>
## 节省 Token 的对照方法与基线

以下是裁剪前的对照数据。实际读取量的 Windows 对照另列，不能用帮助文件大小推算完整任务的用量。

先核对宿主实际发现的 Skill 副本和它的 resolver 输出。[已安装的 Skill](SKILL_INSTALL.md) 不会随仓库自动更新。

**先区分材料量与实际用量。** 在 Node 26.13.0 上分别取 [7.2](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/a8b1dfa235c6ece17d10ef4a3f47c5f658832449) 和本页裁剪前的 8.1，按 Git 中的 UTF-8/LF 计文件大小，实跑两版 `node scripts/dol-dev.cjs --help`。表内为字节数和 [tiktoken](https://github.com/openai/tiktoken) 0.11.0 的 `o200k_base` 对照计数，各文件单独计数后求和。未读取个人会话，也没有测到宿主实际计费或额度消耗。

| 读取范围 | 7.2 字节 / 参考 token | 8.1 字节 / 参考 token |
|---|---:|---:|
| Skill 正文含头部 | 11,864 / 2,367 | 7,171 / 1,545 |
| 默认帮助 | 8,046 / 1,905 | 559 / 157 |
| Skill 加两篇诊断文档全文 | 51,150 / 12,125 | 47,185 / 11,511 |
| Skill 加 Gameplay 全文 | 67,514 / 16,056 | 41,709 / 10,405 |

后两行是全读情形。7.2 按任务分流，普通 CSS 问题对应 `INSPECTORS.md` 与 `DIAGNOSTICS.md`。持久任务和未决副作用的处理另查 `GAMEPLAY.md`。8.1 默认帮助已缩短，完整的 `--help all` 仍有 8,600 字节。实测 `play action --help` 与 `play --help` 输出相同，`star watch` 和 `host start` 也会打印整组帮助。优先试精确到小节的文档链接和子命令帮助，保留目标核对、未决操作、隐私与恢复条件。

**如何理解节省比例。** 只计 Skill 加默认帮助，4,272 降到 1,702，降幅 60.2%。若仍全读两篇诊断文档，连同 Skill 只减少 5.1%。在 8.1 内单看 CSS 快照命令查找，保持 Skill 和 `snapshot --help` 不变，将两篇全文换成 `DIAGNOSTICS.md` 的「开发工作区：CSS / Environment / 目标选择」一节，输入材料从 11,716 降到 2,769。这只比较选取的文本，未验证两种读法能否独立完成相同任务。

**裁剪前发现的额外读取**

- 7.2 独立 Chrome 用 `pc-start` 返回的绑定直接执行 `pc-observe` 成功。初次观察无需例行跑 doctor、列页和重绑。换页、旧文档或目标不明仍要重新核对。
- 8.1 `evidence` 在中性页收到一条 error 级 Console 事件，终端未给计数。`console.json` 中遗漏为 0、未截断，实时与缓存重放无法区分。建议摘要直接列出收到的错误数、缺口和来源限制，勿回显正文。
- 8.1 离线 `diff` 比较了 364 项，stdout 报告 2 项变化，仍需查看 `diff.json` 才知道是 `$readings` 和 `$items[74].weight`。这次 stdout 为 31 个参考 token，完整读入差分文件再加 395 个。将这两条中性变更作为 `sample` 追加到原摘要的离线样稿共 74 个。可试少量已脱敏路径、变更类别和剩余数量，保留覆盖标志。
- 两版用不存在的工具路径模拟缺依赖，`doctor` 仅报告 partial，报告内才列出 adb 和 devices 两项必需检查不可用。摘要可列出缺失的必需检查，避免误诊为设备故障。

建议在固定中性页面分别做一次布局排查、一次报错定位和一次变量差分，比较到达同一正确结论前的工具轮次、读取量、漏报和误判。宿主有用量统计时分开看总输入、缓存输入及输出，不能直接用文件大小推断整场节省比例。保留机器可读结构、退出码和完整本地证据。精简时先比较检索是否准确、能否少查一次文件，再决定 Skill 的大小。公开记录只留汇总，避免输出私人路径与变量值。

### Windows 阅读量对照

同一份中性页面、同一文档，对照 `dff863b` 和 `1a6bd0d` 的入口。用页面命中测试、已知修改和原始 JSON 独立核对结论。两边都先备好同样的快照，每题各调用一次工具。旧版额外读取一份提取所需事实的完整 JSON，新版只读终端摘要。表内为一次实测，加号右侧的数字是额外的文件阅读量。

| 要回答的问题 | 裁剪前的输出 + 文件 | 当前输出 | 独立核对结果 |
| --- | ---: | ---: | --- |
| 按钮中心能否命中 | 0 + 278 | 44 | 被覆盖。旧入口用 `hitboxes`，现用 `cascade` 的 `surface.centerHit` |
| 是否收到 Console 错误 | 61 + 274 | 72 | 1 条，遗漏 0，无法断言是新发生的错误 |
| 哪些变量变了 | 31 + 426 | 113 | 364 项中 2 处，`$readings` 和 `$items[74].weight`。仅对已审过键名的输入开启 `diff --sample-paths yes` |
| 缺哪个必要工具 | 8 + 481 | 22 | 受控缺失路径下 `adb` 和 `devices` 检查均为 ENOENT |

这次用 tiktoken 0.14.0、`o200k_base`。终端输出去首尾空白，统一换行与分隔符，以 OUT 代替本轮输出根目录。输出和文件分开计数。时间和摘要会影响单次数字。两边 Skill 均为 1545，默认帮助均为 156。单独查询 `play action`、`star watch`、`host start` 的帮助分别由 432、282、182 降到 166、137、66。已知要查哪个字段时也能直接查询 JSON，节省量会不同。这里没有计入宿主缓存、模型推理或搭建夹具的成本。

## 可复用的历史证据

[裁剪前的完整交接记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/dff863b3acd23420f6b3488b45e3347669cccf46/docs/HANDOFF_8_1_WINDOWS.md)保留旧包、样例、测试命令及失败记录。原文中造景、回场、冒烟的复跑清单已退出本轮验收。

- 原记录在 `757c9d6` 上使用 macOS ARM64、Node 26.13.0、独立 Chrome 158、临时 SQLite 与中性故事。Node 733 通过、0 失败、1 项 Windows 独占文件测试跳过。Python 10 通过。构建测试 5 通过、1 项 Windows 共享锁跳过。该数字不代表新范围通过。
- 旧验证曾在并发 3 时遇到 Chrome 未按时就绪，原因未确认。遇到同类问题保留对应实例的启动阶段证据，不切换到日常 Profile。后续并发 2 通过只能说明该次结果。
- 原交接时 Mac 核对了分支、源码和交接内容，并用隔离 Chrome、合成数据和 CLI 检查了上文的上下文开销。未改产品代码，未重跑整套回归，未开展本轮 Windows、真实游戏或设备验收。

</details>
