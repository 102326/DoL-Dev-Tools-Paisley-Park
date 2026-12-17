# Wonder of U 8.0 · Windows 创作者试玩与原生验收接续

2026-12-14 · 接手人先读[创作者计划](CREATOR_PLAN.md)和[雨夜咖啡店交接记录](cafe/mod/HANDOFF.md)。当前研究版为 `8.0.0-alpha.3`，正式版仍为 7.2.0。此轮不改主线、不升版本、不发版。

**2026-12-16 更新。** [Windows 现场记录](README.md#2026-12-16--windows-现场记录)已覆盖商业街复查与失物招领的单包、双包验证。实际结束点是[验证代码](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/1e8e2a553976afefe839ce37ebe2f8644da36843)。下次优先做第 5 节的作者复评，无需为了接手重跑游戏。以下命令留作复核。

## 从哪里接手

- [固定源码](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/c118f9eb45b09edb253aa1b1eec4c28716137ddc)对应[该提交的 CI](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/actions/runs/49276101609)。复核时用 Git 读取对应提交，自动生成的源码 ZIP 会排除本目录。
- [Mac 记录](README.md#2026-12-14--mac-中性接续)覆盖 9 项定向测试，含 3 项隔离 Chrome 测试。另查了离线页面、长手记导入、候选包重建和拒绝覆盖。没有使用游戏、平板或采集新版作者反馈。
- Windows 之前已验证咖啡店 0.1.1 新装和从 0.1.0 保留进度升级。店内对照 `--week` 已完成。第三晚 18:30 的新复现命中压力上限，[逐晚入口](cafe/mod/README.md#商业街入口复查)仍未完整跑通。平板最后确认 0.1.0 进店可选，未观察作者结算。

## 1　准备独立工作目录

下面各段在同一个 PowerShell 7 会话中执行。复核这次试玩时用下方固定提交，原研究分支为 `research/wonder-of-u-loader-20261113`。保留现有工作树及所有未提交内容。需要 Git、Node ≥26、可用 `python` 调用的 Python 3 和自有 Chrome。

```powershell
$ErrorActionPreference = 'Stop'
$base = '1e8e2a553976afefe839ce37ebe2f8644da36843'
$current = git branch --show-current
if ($LASTEXITCODE) { throw '读取本地分支失败' }
$changes = git status --porcelain
if ($LASTEXITCODE -or $changes) { throw '先核对本地改动，不覆盖工作区' }
$head = git rev-parse HEAD
if ($LASTEXITCODE) { throw '读取 HEAD 失败' }
if ($head -ne $base -and $current -ne 'research/wonder-of-u-loader-20261113') { throw '请核对固定提交或原本地研究分支' }
git merge-base --is-ancestor $base $head
if ($LASTEXITCODE) { throw '当前提交与固定源码关系不符' }
$delta = git diff --name-only $base $head
if ($LASTEXITCODE) { throw '无法比较源码' }
$lab = 'experiments/wonder-of-u'
$head
$delta
if ($delta | Where-Object { $_ -notin @("$lab/README.md","$lab/WINDOWS_CREATOR_HANDOFF.md","$lab/CREATOR_PLAN.md","$lab/cafe/mod/README.md","$lab/lost-found/README.md") }) {
  throw '当前版本已推进，先审阅变化及本轮适用范围'
}
node -e "if (Number(process.versions.node.split('.')[0]) < 26) process.exit(1)"
if ($LASTEXITCODE) { throw '检查 Node 版本' }
python -c "import sys; assert sys.version_info.major == 3"
if ($LASTEXITCODE) { throw '检查 python 命令' }
npm.cmd ls --omit=dev --depth=0
if ($LASTEXITCODE) { throw '检查锁文件与本地依赖' }
$raw = node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs
if ($LASTEXITCODE) { throw 'Skill 定位失败' }
$tool = $raw | ConvertFrom-Json
if ($tool.root -ne $PWD.Path -or $tool.version -ne '8.0.0-alpha.3') { throw '检查当前目录及 DOL_DEV_TOOLS_HOME' }
$version = node scripts/dol-dev.cjs --version
if ($LASTEXITCODE -or $version -ne $tool.version) { throw 'CLI 与 Skill 版本不符' }
```

首次安装依赖可使用 `npm.cmd ci --ignore-scripts --no-audit --no-fund`，检查退出码后继续。若要复跑 Mac 的 9 项检查，按[本地复跑](lost-found/README.md#本地复跑)指定 `GE_CREATOR_CHROME`，检查退出码、失败与跳过数。浏览器用例未运行时单列。

## 2　从源码重建两份可安装包

```powershell
$cafe = "$lab/cafe/mod"
$desk = "$lab/lost-found"
$out = 'artifacts/creator/' + [guid]::NewGuid().ToString('N')
$new = "$out/cafe/GERainCafe-0.1.1.mod.zip"
$case = "$out/desk/GELostDesk-0.1.0.mod.zip"
$cafeHash = '6cc5c3ac72bb95cb38020323865a2339a26fe0cd54d6f2b45e114274edb30df7'
$deskHash = '418e209bd06bc1041bfba8b7bb357e71d3ead337c8ec58b496618a99786e4b51'
python "$cafe/build.py" "$out/cafe"
if ($LASTEXITCODE) { throw '咖啡店构建失败' }
if ((Get-FileHash -LiteralPath $new -Algorithm SHA256).Hash -ne $cafeHash) { throw '咖啡店摘要不同' }
python "$desk/build.py" "$out/desk"
if ($LASTEXITCODE) { throw '失物招领构建失败' }
if ((Get-FileHash -LiteralPath $case -Algorithm SHA256).Hash -ne $deskHash) { throw '失物招领摘要不同' }
```

差异先查实际输入、包成员和换行，暂停相应包的导入。修改后另存新包与新摘要，保留原基线。需要交付可改工程时另用 [creator-kit.py](cafe/creator-kit.py) 生成创作套件，加载器只导入里面的 `.mod.zip`。

## 3　复查商业街首次中断

限自有 DoL 0.5.12.13 固定 HTML，沿用[原加载器与验证器约定](cafe/mod/README.md#商业街入口复查)。确认本地端口 19486 空闲，勿结束其他进程。脚本新建隔离 Chrome、测试进度和 GER Store，占用其中的专用空槽 1。禁止接入日常 Profile、玩家存档或已有正式 Store。

```powershell
$env:GE_CAFE_GAME = (Resolve-Path -LiteralPath (Read-Host '固定游戏 HTML 文件路径')).Path
$env:GE_CAFE_CHROME = (Resolve-Path -LiteralPath (Read-Host 'Chrome 可执行文件路径')).Path
$gameHash = '0e804505ee6829170936922efce86669387ea17522cd1a3c89c9058edde4e6f8'
if ((Get-FileHash -LiteralPath $env:GE_CAFE_GAME -Algorithm SHA256).Hash -ne $gameHash) { throw '游戏输入不符，保留版本限制' }
node "$cafe/verify.cjs" $new --street-week
if ($LASTEXITCODE) { throw '停止本轮，检查验证器打印的独立目录和首次中断' }
```

以本次打印的 `artifacts/rain-cafe-*` 目录为准。核对 [verify.cjs](cafe/mod/verify.cjs) 的 `source.json`、安装意图、重启实载和目标归属，再查 [week.cjs](cafe/mod/week.cjs) 输出。

- **完整通过**需 `summary.json` 的 `game`、`zip`、`version` 与上述输入吻合，`access` 为 `street-evenings`。应有 13 份 `street-N.json`，均为 `visible`。首晚首次进店一次，两组从同一个店内存档起跑，各再走六晚商业街。14 次操作有不同的 `attemptId`、独立回执和通过的检查点，`pending=false` 且 `pendingEffects.count=0`。两组各 70 分钟，`totals.net.pounds` 为 63、`totals.backstory.pounds` 为 21、`totals.difference` 为 42。
- **一旦中断**保留首个异常的 `result` 和 `trace`，有 `failure.json` 时一起查看。对比渲染当时与 500 ms 后的出行链接、门牌、店内链接与错误数。按[分类器](cafe/mod/street-check.cjs)区分缺少出行链接、链接晚出现、门牌不唯一、随后被替换和不可见。查清事件、注册与渲染时序后再决定是否修改。保留特殊场景的出行限制，禁止拼接轮次。
- **结论边界**　脚本推进时间并设置 `eventskip=1`，次晨在店内核对。即使跑完，也只能说明这轮布置下可达。旧异常未复现就记录未复现。自然赶路与街道事件另测。

## 4　失物招领原生验证

按[本地复跑](lost-found/README.md#本地复跑)分开验证单包和双包。预留 19487 和 19488。本轮用 PC 宿主直接操作原生测试进度，未新增自动选路配方。

1. 按[源码查找](../../docs/GAME_SOURCE.md)记录版本、分支、提交和实际加载来源。核对原版失物、车站、出行事件及其他 Mod 的命名和数据归属。无法确认时保留[离线页](lost-found/index.html)，不导入。
2. 用另一份隔离进度按[失物招领步骤](lost-found/README.md#windows-接续)从 ModLoader 导入 `$case` 并重启。使用[现场诊断](../../docs/DIAGNOSTICS.md)核对实际包、脚本与样式、`GE Lost Desk` 注册和 `geLostDesk` 状态。咖啡店验证器只接受咖啡店包。普通商业街有 `Cliff Street` 出行链接时只出现一个入口，受限事件没有额外出路。再验证两包并用，各一个入口。
3. 询问和检查后离开再入，核对线索、时间和金额，专用槽保存。每次读回核对同一起点，分别验证 18 号「补过的翅膀」、17 号「拿错的伞」、暂存「明早再来」。暂存是结局。旧按钮不能二次交还，已结束进度重载仍保留唯一结局。回原生地点另存后再测停用。
4. 按[研发回执](../../docs/DEV_RECEIPT.md)分开记录构建、实载和行为。若需自动对照，先确认[项目实验](../../docs/PROJECT_EXPERIMENTS.md)能表示该机制，沿用同起点和零支出约束。缺少可核验映射时保留人工结果。

## 5　作者复评与平板验收

- 直接在[咖啡店工程](cafe/作品接续.md)接续作者的反馈。作者对首版只表示“效果不错”。门牌和两把黑伞由开发方提出。请作者选最想改变的一处，按[创作指南](../../docs/CREATOR.md)保留原选择，交付可重试的改版，记录本人决定保留、撤回或再改的理由。未获得具体反馈时 M4 继续待验，第二题材也待选。
- 平板需单独确认授权、设备、包、WebView 目标和备份。先读当前实载，保留 0.1.0 与旧进度。获准升级后核对 0.1.1 新文档及成员、门牌、触控与返回、当晚不重复收款、05:59 与 06:00 回信边界及读档。失物招领通过 PC 验证后再单独测平板。作者正在使用的进度保持原样。

## 6　结束或中断时留下什么

超时、断连、目标或文档换代后，先核对绑定、实载、账本与未决回执。无法确认的效果记为 unknown，停止依赖它的动作，不自动重装、重放、清账或替旧任务结案。

交回源码提交、工具与游戏版本、制品 SHA-256、实载判断依据、各项实际结果、首次偏差及下一步。区分作者本人、Agent、PC、平板与合成测试。只同步复核过的脱敏结论与必要代码。游戏资源、测试包、存档、私人手记、设备标识、绝对路径、Profile、SQLite、截图和原始日志均留本地。
