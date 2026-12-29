# Gold Experience 9.0 · Windows 接续与验收

**接手目标**　在 Windows 把一个真实 Mod 从空目录做到能正常游玩，再由新会话接手续改。用专用测试 APK 验证系统输入、现场恢复和实机表现。保留第一次失败和陌生题结果。当前交付为 `9.0.0-dev.0` 研发基线，尚未发布。

| 取哪一份 | 位置 |
| --- | --- |
| 研发分支 | [dev/9.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/dev/9.0) |
| Mac 工具包源码 | [2bab62e7d8495dcacc5cfa7e6278b5cde830dced](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/2bab62e7d8495dcacc5cfa7e6278b5cde830dced) |
| 与正式 8.5.0 比较 | [ce22083fa382947ffc675b858ea46affeb77f255 到 2bab62e](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/compare/ce22083fa382947ffc675b858ea46affeb77f255...2bab62e7d8495dcacc5cfa7e6278b5cde830dced) |
| 已有证据 | [第二轮对照](round2/RESULTS.md) · [改动与实测](round2/OPTIMIZATIONS.md) · [Mac 首轮交付检查](MAC.md) · [三组首轮](COMPARISON.md) · [工具与研究取舍](RESEARCH.md) |

第二轮对照固定在 [570483b](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/570483bdacfbdbd30c564e35dcde452ed7aa0199)。Windows 请核对上方包含单文件加载、启动诊断、检查范围提示和界面恢复核对说明的工具包。Mac 归档 SHA-256 为 `e0509e3fd25603f7bafa76a3657d7a203c23388ce019aa64b5a326f54b83fd88`。

本文和宿主发现试验位于 `experiments/ge9`，不随 ZIP 分发。按下面的方法检查新增差异。若后续已有产品改动，先区分固定版复验和新候选验收，给新的每轮记录完整 SHA。

## 1. 取回固定版本，不覆盖已有工作区

在已有官方仓库根目录打开 PowerShell 7。先审查 `git remote get-url origin` 是否确指 `102326/DoL-Dev-Tools-Paisley-Park`。其他来源先查清楚。下列命令按仓库入口整理，未在 Windows 运行。使用全新目录，原 checkout 保持原状。函数遇到非零退出立即停止。需要验证预期失败时单独保存退出码和实际诊断，不要忽略退出码批量继续。

```powershell
$ErrorActionPreference = 'Stop'
function Invoke-GeCheckedNative {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    $nativeCode = $LASTEXITCODE
    if ($nativeCode -ne 0) { throw "$Program exited with $nativeCode" }
}
$Source = '2bab62e7d8495dcacc5cfa7e6278b5cde830dced'
$Control = 'ce22083fa382947ffc675b858ea46affeb77f255'
$Ref = 'refs/remotes/origin/dev/9.0'
$Repo = (Get-Location).Path
$Work = Join-Path (Split-Path -Parent $Repo) 'ge9-check-2bab62e'
if (Test-Path -LiteralPath $Work) { throw 'Choose a fresh worktree directory' }
Invoke-GeCheckedNative 'git' @('status','--short','--branch')
Invoke-GeCheckedNative 'git' @('fetch','--no-tags','origin',"refs/heads/dev/9.0:$Ref")
Invoke-GeCheckedNative 'git' @('merge-base','--is-ancestor',$Source,$Ref)
Invoke-GeCheckedNative 'git' @('log','-1','--format=%H %s',$Ref)
Invoke-GeCheckedNative 'git' @('diff','--name-only',$Source,$Ref)
Invoke-GeCheckedNative 'git' @('worktree','add','--detach',$Work,$Source)
Set-Location -LiteralPath $Work
$Actual = Invoke-GeCheckedNative 'git' @('rev-parse','HEAD')
if ($Actual -cne $Source) { throw 'Different checkout' }
$Actual
Invoke-GeCheckedNative 'git' @('status','--short','--branch')
```

若本机是浅克隆或没有仓库，另取官方 `dev/9.0` 的完整单分支克隆即可。8.5 对照使用 `$Control` 的独立工作树和同版 Skill。老数据库、未决结果和原始证据交给旧版解释，9.0 不搬、不改、不重放。接手新开发时从已核对的远端 tip 建研发工作区。上述分离工作树只用于固定版本验证。

## 2. Windows 工具与安装

在家庭端使用 Node 26、Git、Python 3 和获准使用的 Chrome。`npm` 只用于开发检查。对齐 CI 的 Python 测试依赖放在专属虚拟环境，工具本身的 ZIP 处理只用标准库。先在新 PowerShell 进程中清除会影响选择的旧变量，随后在同一进程中执行各段。

```powershell
$Private = Join-Path ([IO.Path]::GetTempPath()) ('ge9-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $Private | Out-Null
Remove-Item Env:GE_ARCHIVE_CLI,Env:GE_TEST_CHROME,Env:GE_TEST_STORY_FORMAT,Env:GE_TEST_APP,Env:DOL_DEV_TOOLS_HOME,Env:NODE_PATH -ErrorAction SilentlyContinue
Invoke-GeCheckedNative 'node' @('--version')
Invoke-GeCheckedNative 'python' @('--version')
Invoke-GeCheckedNative 'git' @('--version')
Invoke-GeCheckedNative '.\DoL-Dev.cmd' @('--help')
$HelpInfo = Invoke-GeCheckedNative 'node' @('scripts/dol-dev.cjs','--help','json') | ConvertFrom-Json
if ($HelpInfo.version -cne '9.0.0-dev.0' -or 'project' -notin $HelpInfo.commands -or 'play' -notin $HelpInfo.commands) { throw 'Wrong CLI' }
Invoke-GeCheckedNative 'npm.cmd' @('ci','--ignore-scripts','--no-audit','--no-fund')
Invoke-GeCheckedNative 'npm.cmd' @('ci','--prefix','tools/typescript','--ignore-scripts','--no-audit','--no-fund')
Invoke-GeCheckedNative 'node' @('tools/typescript/build.cjs','--check')
Invoke-GeCheckedNative 'node' @('tools/typescript/check-types.cjs')
Invoke-GeCheckedNative 'node' @('--test','tools/typescript/test/*.test.cjs')
Invoke-GeCheckedNative 'npm.cmd' @('test')
Invoke-GeCheckedNative 'python' @('-m','venv',(Join-Path $Private 'py'))
$env:DOL_PYTHON = Join-Path $Private 'py\Scripts\python.exe'
Invoke-GeCheckedNative $env:DOL_PYTHON @('-m','pip','install','jsonschema==4.25.1','rfc3339-validator==0.1.4')
Invoke-GeCheckedNative $env:DOL_PYTHON @('-B','-m','unittest','discover','-s','tests','-p','test_*.py')
```

核对 Windows 两项独占句柄测试实际运行。安装目录占用时应保留已有文件，生成物发布遇到读写锁时应回滚。另看路径带空格和中文、Git 换行、`.cmd` 退出码、临时 Profile 释放和文件占用。记录机器、版本、通过、跳过、失败和缺测理由，不能只记进程退出 0。

### 独立包

```powershell
$Bundle = Join-Path $Private 'archive'
Invoke-GeCheckedNative $env:DOL_PYTHON @('-B','experiments/ge9/archive.py',$Source,$Bundle)
$Check = Invoke-GeCheckedNative $env:DOL_PYTHON @('-B','experiments/ge9/archive.py',$Source,$Bundle,'--verify') | ConvertFrom-Json
if ($Check.result -cne 'verified' -or $Check.commit -cne $Source -or $Check.files -ne 203 -or $Check.localLinks -ne 317) { throw 'Wrong archive or source' }
$Unpack = Join-Path $Private '独立 验收'
$Zip = Join-Path $Bundle 'DoL-Dev-Tools-9.0.0-dev.0.zip'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath $Zip).Hash -ne $Check.sha256) { throw 'ZIP changed' }
Invoke-GeCheckedNative $env:DOL_PYTHON @('-m','zipfile','-e',$Zip,$Unpack)
$Tools = Join-Path $Unpack 'DoL-Dev-Tools-9.0.0-dev.0'
Push-Location -LiteralPath $Tools
try {
    Invoke-GeCheckedNative 'npm.cmd' @('run','check')
    $ToolVersion = Invoke-GeCheckedNative '.\DoL-Dev.cmd' @('--version')
    if ($ToolVersion -cne $Check.version) { throw 'Extracted version mismatch' }
    Invoke-GeCheckedNative '.\DoL-Dev.cmd' @('project','--help')
    Invoke-GeCheckedNative '.\DoL-Dev.cmd' @('play','session','--help')
} finally { Pop-Location }
```

- `archive.py` 要求 Git 支持 `check-attr --source`。核对 ZIP 注释中的提交、逐文件 Git blob、清单与摘要。同一归档应逐字节一致，在不同环境重新压缩若摘要不同，先查文件字节、属性和 ZIP 元数据，独立归档单独编号。
- **宿主发现**。从含本文的研发分支取 [discovery.cjs](discovery.cjs)，用已核对的本机 Codex 可执行文件运行 `node discovery.cjs UNPACKED_ROOT CODEX_EXE NEW_PRIVATE_DIR`。最后一个路径尚不存在，放在仓库和日常配置目录之外。只用此测试的临时 HOME 和 CODEX_HOME。记录安装前 0、安装后唯一且启用、路径和帮助指向新包，重复安装被拒且配置和原件不变。如果宿主协议或安装方式有变化，按实际宿主检查并记录，resolver 单独成功不算宿主发现。
- 不需拉取 Mac 私有目录或运行资料。不要将自动生成的 GitHub 源码 ZIP 当工具包。测试后保留有效证据，清理只限本次明确拥有的可回收副本。

## 3. 中性回归与换会话

在 `$Work` 中设置 `GE_TEST_CHROME` 为本机 Chrome 可执行文件，`GE_TEST_STORY_FORMAT` 为上游 [SugarCube 2.37.3](https://github.com/tmedwards/sugarcube-2/releases/tag/v2.37.3) 的 Twine 2.1 本地 `format.js`。仅测试引擎，文件 SHA-256 应为 `64ccdac806a162d250273aba3c39aee85765fedab4cf70e6176154a8c34b8820`，见[中性样例](../../tests/neutral-story.cjs)。没有该文件时分别记录相关跳过。只用新的独立 Profile。

```powershell
Invoke-GeCheckedNative 'node' @('--test','--test-concurrency=1','tests/*.test.cjs')
$env:GE_ARCHIVE_CLI = Join-Path $Tools 'scripts\dol-dev.cjs'
try {
    $Focused = @('cli-chrome','delivery','play-session','pointer-chrome','task-chrome','android-session','fixture-chrome','host-viewport','session-delivery','workshop-check','cli-errors','patch-audit-chrome') |
        ForEach-Object { "tests/$_.test.cjs" }
    Invoke-GeCheckedNative 'node' (@('--test','--test-concurrency=1') + $Focused + @('experiments/ge9/kill-window.test.cjs'))
    Invoke-GeCheckedNative 'node' @('experiments/ge9/transfer.cjs',(Join-Path $Private 'drawer'))
    Invoke-GeCheckedNative 'node' @('experiments/ge9/tickets.cjs',(Join-Path $Private 'tickets'))
    Invoke-GeCheckedNative 'node' @('experiments/ge9/handoff.cjs',(Join-Path $Private 'interruption'),'--hold')
} finally { Remove-Item Env:GE_ARCHIVE_CLI -ErrorAction SilentlyContinue }
```

`handoff.cjs --hold` 在 `ready` 后等待最多 15 分钟。预先准备好新的无历史会话。只给它本次 `interruption/task` 目录、工具位置与 Skill，要求核对作者目标后继续。不要泄露上次动作或目标数值。接手完成再让原进程检查。对照[验收记录](HANDOFF.md)，第 201 步不能因为当前界面已打开就补写确认。还要检查计划外加入的 `step-*`、跨轮文档和过时实载。若无独立会话，可暂去掉 `--hold`，明确只验证中断。

抽屉样例故意包含失败和缺测，核对各行原因。[同表象缩减](REPRO.md)要求一次输入重复结算与余额不足严格分开。Android 合同测试用的是替身，不接设备。

### 第二轮新增的跨机核对

用独立解压包跑以下命令。`$env:GE_TEST_CHROME` 指向本机测试用的 Chrome。仅使用自带的样例页。`$Private`、`$Tools` 取前文创建的目录。不要把 Mac 的 Profile、端口、路径或绑定带到 Windows。

```powershell
$Example = Join-Path $Tools 'examples/workshop/check-session.cjs'
$Html = Join-Path $Tools 'examples/workshop/panel.html'
$Cli = Join-Path $Tools 'scripts/dol-dev.cjs'
$Narrow = Join-Path $Private 'check-narrow'
$Wide = Join-Path $Private 'check-wide'
Invoke-GeCheckedNative 'node' @($Example,$Cli,$env:GE_TEST_CHROME,$Html,$Narrow,'--viewport','390x844')
Invoke-GeCheckedNative 'node' @($Example,$Cli,$env:GE_TEST_CHROME,$Html,$Wide,'--viewport','1100x820')
$Pair = Invoke-GeCheckedNative 'node' @($Cli,'play','history','--task',(Join-Path $Narrow 'task'),'--summary','yes','--also',(Join-Path $Wide 'task')) | ConvertFrom-Json
if ($Pair.tasks.Count -ne 2 -or $Pair.comparison.sameProfile -ne $false -or $Pair.comparison.sameDocument -ne $false) { throw 'Check the two fresh starts' }
if ($Pair.tasks[0].launchViewport -cne '390x844' -or $Pair.tasks[1].launchViewport -cne '1100x820') { throw 'Unexpected viewport' }
foreach ($Item in $Pair.tasks) {
    if ($Item.received -ne 2 -or $Item.gaps -ne 0 -or $Item.verifiedSegments -ne 2) { throw 'Incomplete recorded inputs' }
}
```

- 分别检查两个新目录的 `check.json` 和示例顶部的断言。脚本会核对读数先为 0，增加一次后为 1，换站后仍为 1。文件只在断言和进程退出都通过后写入，保留文档和数量，不包含读数原文。确认关闭父管道只释放自有服务和浏览器。Windows 还需核对路径含空格、文件占用、管道中断和原标签重新绑定。
- 选一个中性外部脚本，从安装包解压到带空格的目录。在 [host start](../../docs/PC_RUNTIME.md#资源清单) 对照不指定资源、`--asset` 单独授权和 `--resources` 显式映射。未指定时要能发现启动脚本 404。后两种方式在同一路径和字节下摘要相同，仍要核对文档实载与行为。旧端口被占用时不终止其他进程，不把恢复任务换到新 Origin。
- 在有多个按钮的页面验证 `audit --mode hitboxes`。`--scope` 先取唯一的共同容器，再分别试零匹配、多匹配、无效语法。后面三种情况应指出检查根哪里有问题，不能泄露实际选择器或把“没检查”当作没有遮挡。
- 实际项目由原构建器重建。可将复跑入口列入 `ge.json` 的 `checks`。换目录只给交付副本，审阅脚本、复现原版、改版后用 `--previous` 核对回退身份。用旧脚本和同尺寸新脚本做反例。给 `play session` 的 `--delivery` 必须配 `--task`。抽样实载与行为分开核对，缺读数不要重发输入。
- [第二轮判据](round2/PROTOCOL.md)及复核脚本在研发分支的 `experiments/ge9/round2`。需要复用时从研发分支运行驱动，将 `GE_ARCHIVE_CLI` 指向固定版解压包。首轮生成的工作目录不用跨机分发。

## 4. 真实作品从空目录到改版

只在获准的家庭测试环境进行。选择已有合法副本，记录游戏版本、实际分支和提交、ModLoader 与依赖版本。保留可重建的工程起点。不要提交游戏、第三方 Mod、设备标识、真实存档或测试数据。

1. **创作**。每组独立从空目录开始。作者原话为“打烊前来了两位赶车的客人。我想让玩家在接单和陪熟客聊一会儿之间做个选择。第二天还能看出昨晚选了什么。”按照真实版本调查入口和依赖。可复用项目模板，不能复用同题成品。不要给测试者 Mac 的具体解法。
2. **交付**。优先用项目原来的构建器。按[工程交付](../../docs/DEV_RECEIPT.md)分开核对实际参与构建的文件、包与成员、文档上的实载和体验。`project pack` 的直打模式只把列出的文件装入 ZIP，不能自动生成真实 ModLoader 元数据。成对构建继续用原来的成对回执。交付可编辑源码、重建方法、安装包、入口、重试与回退说明，留存首版。
3. **独立复验**。只安装刚才交付的包到新的隔离副本。使用正常入口找到功能，不直接调用内部处理函数。走完两种选择和次日反馈。若承诺读档或跨夜兼容，另用测试副本模拟保存、重载和旧版升级。在允许保存的场景选一个能直接读取的持久字段和一个用户可见提示。用 `play fixture save --paths` 选取字段，保存前和 `play fixture load` 后各用 `play session` 的 `read` 核对提示。确认场景已重建，[分别记录状态和文字](../../docs/REPLAY.md)，缺测保留未知，别通过再次选择来补齐页面。记录错装旧包、同名同版本脚本变化、相同 HEAD 且前后都 dirty 时修改构建输入、修改无关文件等对照。
4. **实载边界**。`project verify --from DIR --host HOST_JSON` 只对当前绑定的 Chrome 主文档和已说明映射的一个代表脚本作比较。`HOST_JSON` 取 `host start` 返回的 `hostFile`。与 `play session` 比较公共 `document`。脚本打包转换不明、无法确定来源、取到多个候选或换代时保留未知。不得从包名、摘要、执行顺序猜测、启动成功或一个函数被执行推断整个 Mod 生效。真实加载器若无法形成可比证据，单列映射缺口，继续核对可观察行为。
5. **换人维护**。交付后再给新会话一句“保留次日反馈，但同一句对话不要每晚重复”。只提供该组交付物、工具位置与环境约束。复现旧问题，再修改、重建、独立重装，连续三晚观察对白并回归两条路线。必须让作者复述原会话参数才能前进时，记为交接缺口。
6. **另做一次真实排障**。三组拿到同一份真实故障工程和初始状态。以手机窄屏抽屉为例，比较旧版、有意失效的候选和修复版。在同一过程观察焦点、遮挡、输入命中、抽屉生存期、软键盘与迟到异常。宽屏旧版本来就通过、目标函数被调用但行为失败、窄屏键盘尚未执行要各自报告。不要只看最终截图。

从 [Skill](../../.agents/skills/dol-dev-tools-paisley-park/SKILL.md) 按需查找入口。普通问题可直接使用通用工具。遇到构建超时、部署断连，先核对原进程、目标、包和现场，保留未观察时段，不自动重新部署。开发热预览和最后的干净安装分开。

## 5. Android 实机

### 用真实测试副本建立入口

使用经过确认、单独包名、单 APK、无日常数据和云同步的专用构建。设备已授权调试，测试应用启用 WebView 调试。用可信构建给出的原始 APK 作参考。不要把手机上正在运行的任意 APK 导出来作为授权依据。`host test-app` 只产生本地声明，不安装、不改设备。

在本机私有变量中填写 `$Serial`、`$Package`、`$UserId` 和 `$ReviewedApk`。从 [Android 诊断](../../docs/DIAGNOSTICS.md) 的当前候选核对实际页面 ID。多个 socket 时只选核实归属的一条。以下 `$PageId` 需来自本次现场。交互段在有输入输出的 PowerShell 中逐次运行，按收到的响应选引用，终止用 `{"op":"close"}`。

```powershell
$Cli = Join-Path $Tools 'scripts\dol-dev.cjs'
$Target = "android:$Serial/$Package"
$TestApp = Join-Path $Private 'test-app.json'
$Declaration = Invoke-GeCheckedNative 'node' @($Cli,'host','test-app','--target',$Target,'--user',"$UserId",'--apk',$ReviewedApk,'--dedicated-test-app','yes','--out',$TestApp) | ConvertFrom-Json
if ($Declaration.status -cne 'declared' -or $Declaration.apkSha256 -ne (Get-FileHash -Algorithm SHA256 -LiteralPath $ReviewedApk).Hash) { throw 'Test build mismatch' }
Invoke-GeCheckedNative 'node' @($Cli,'doctor','--target',$Target)
```

```powershell
$Task = Join-Path $Private 'tablet-attempt'
$PageArgs = @('--target',$Target,'--target-id',$PageId,'--test-app',$TestApp)
Invoke-GeCheckedNative 'node' (@($Cli,'play','session') + $PageArgs + @('--test-environment','yes','--task',$Task))
Invoke-GeCheckedNative 'node' @($Cli,'play','history','--task',$Task,'--format','text')
Invoke-GeCheckedNative 'node' (@($Cli,'play','history','--task',$Task,'--current','yes') + $PageArgs)
```

至少完成一次有回执的点击才有本次片段。会话先发 `{"op":"look","labels":true}`，再把刚返回的引用填入 `{"op":"click","ref":"REF"}`。用 `{"op":"events","waitMs":650}` 观察迟到报错。[动作说明](../../docs/ACTIONS.md)列出滚动、焦点、同名控件、短引用和异常边界。若历史查询返回 2，核对输出中的实际缺口后决定继续哪一段。新的现场不能补写旧结果。

### 按风险复验

| 场景 | 需要的证据 |
| --- | --- |
| 专用 APK、系统用户和前台应用 | 正确包能操作。换测试构建、错误用户、不匹配的前台、分包或无法计算摘要时，明确拒绝，不向未确认目标发输入。只用自有测试副本制造差异 |
| 多 WebView、断线、重建 | 核实用户、UID、PID、socket、页面与文档。记录转发前后差异，已有转发不应被误删。进程退出、切换 WebView、同地址重载后旧引用失效，重绑后重新核实。`play history --current yes` 不能把新构建算成旧现场 |
| 不同输入 | 分开记录 CDP 鼠标、系统输入、实际手指。核对目标收到点击、滚动、手势和键盘。测系统轻扫时可选用设备已有官方工具，记录版本与证据，不臆造 GE 命令。漏测项列出 |
| 同起点与故障 | 按[复验指南](../../docs/REPLAY.md)分别恢复隔离起点，记录 UI 偏好、缓存、随机事件、数据与构建差异。直接购买、试穿后取消和购买，分别记录一次输入和主动十连。余额不足与单击重复结算不能混为同一故障 |
| 长程接手 | 运行中断开输入进程、丢失连接或重建渲染进程。只看任务目录能否区分最后尝试、最后确认、观察缺口和现状。必要时开新一轮复验，旧轮不补发。遇到未确认的数据先保留原件 |
| 性能和手感 | 相同平板、同版本、匹配起点和动作。先测正常体验，再单跑截图、深入分析与系统轨迹。记录输入间隔、丢样、采集成本与磁盘占用。未建立输入到呈现的关联就不报告触摸上屏。手感由作者实际判断 |

测试副本内允许直接制造问题、改测试进度和重复输入。业务变化用于观察。环境许可不延伸到日常应用、外部账户、玩家数据或公开上传证据。

## 6. 作者现场盲测与三组记分

**候选固定后才请作者出题。** 先冻结候选完整 SHA、Skill、可用模板与依赖。题目本身和针对它的专用规则不提前进入仓库。作者在看到作品前确定可观察的成功条件。三组收到同一份陌生创意，各自从空目录独立交付。交付后再给同一条新修改，由无历史会话只凭相应成果接手。按新题的实际要求判定。作者的审美和手感另列。修正后的重跑算已知题回归，不能覆盖首轮，也不能用咖啡店结果抵消盲测失败。

对咖啡店创作、接续、同工程排障、陌生创意及其维护分别做三组。每组同模型与推理设置、权限、时间和资源预算、设备、宿主、数据起点和验收条件。独立目录、全新会话，不共享答案。可用相同通用工具，无 GE 组不得加载开发包或 Skill。8.5 与 9.0 各用其固定版工具与 Skill。首装和日常复用分记，重复时轮换顺序。

沿用[第二轮计时](round2/PROTOCOL.md)，分开记首次通过预定要求与最终交付。补测再发现问题时，保存首次结果、修正用时和最终作品身份。各组分别接手自己的作品可以观察交付质量。另将同一份旧作、回归检查和修改要求交给三组新会话，单计接手成本。记录是否自行发现已有示例、是否另写了浏览器驱动、第一次缺载到确认实载用了多久。

| 每道题单列 | 无 GE | 固定 8.5 | 固定 9.0 |
| --- | --- | --- | --- |
| 完成 / 尝试、失败及超时 | 待填 | 待填 | 待填 |
| 错误判断、首次有效观察 / 操作耗时 | 待填 | 待填 | 待填 |
| 首次通过预定要求 / 追加复查与交付耗时 | 待填 | 待填 | 待填 |
| 总耗时、实际 Token、有效 / 无效调用 | 待填 | 待填 | 待填 |
| 介入次数及原因、交接结果、实际用过的工具 | 待填 | 待填 | 待填 |
| 磁盘峰值 / 结束保留、环境与证据索引 | 待填 | 待填 | 待填 |

逐项列出 9.0 减无 GE、9.0 减 8.5 及 8.5 减无 GE。只有完成质量匹配时再谈快慢。缺测记未知，保留失败所耗时间与成本。字节数不换算成 Token。首轮样本只能说明该题。

## 7. 交回什么

优先提交可复跑反例和修复，再同步脱敏的范围、环境、命令与结果。正文说明哪一项由真实应用、哪一项由替身或独立浏览器证明。私有材料仅在当地保留。提交之前检查每个新增文件和待推送提交范围，确认无个人路径、构建凭据、绑定记录、设备标识、测试存档、游戏内容、原始截图或日志。

对照 [发布包检查](../../docs/RELEASE_PACKAGE.md)另行核对最终候选。Windows 入口、真实 Mod 安装及升级、专用 Android 测试环境、陌生题与作者手感尚无结论。未经作者决定不合并、打标签或发布。
