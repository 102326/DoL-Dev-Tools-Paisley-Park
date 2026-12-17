# Gold Experience 8.1.0 开发版 · Windows 与设备接续

正式 8.0.0 参照提交为 `a016978f39a47d7c6bc11f6f70ab537c8cad9022`。8.1 的 Mac 运行代码和测试固定于 `ebb54444a8587668446f69922539cfcff322c882`。接手时以本次交付的 `artifact-manifest.json` 中的完整 `sourceCommit` 为准。后续若更换了源码或包，先确认差异，再决定复用哪些证据。此页随 Git 源码保留。

## Mac 已验证

- Node 26.13.0、独立 Google Chrome 158.0.8127.108、临时 SQLite 和中性页面。开启 `GE_TEST_CHROME` 和 `GE_TEST_STORY_FORMAT` 后，用 `node --test --test-concurrency=4 tests/*.test.cjs experiments/gold-runtime/test/*.test.cjs` 跑过 691 项，690 项通过，0 失败。跳过了 Windows 独占文件句柄测试。构建工具单独测试的 Windows 共享锁也需要补验。
- [命令迁移](CURRENT_STATUS.md)覆盖 12 组入口。测试已检查 Chrome 首次绑定、同一标签页变更后拒绝旧操作、显式重绑、真实点击、读回 DOM 与状态，以及竞争输出路径不被覆盖。
- [热预览](PREVIEW.md)实测按钮 20 → 48 → 20 CSS 像素，离线拉帘可操作。被替换或经 CSSOM 篡改的样式拒绝撤销。[九宫格](VIEWPORT.md#一张图检查九种布局)逐格验证三档宽高、三档根字号及清理。页面锁死字号时保留部分记录。
- [隔离回场](STAR.md)验证首发事件、短暂空白、主文档过滤、无事不生成事故目录、15 步轨迹和隐私过滤。额外用 SugarCube 2.37.3 原版引擎加载自制中性故事，核对回合起点、实时变量和重绘文字。未运行 DoL。
- GER 使用独立临时 Store。已区分预留预算后的未派发、回场已核对、派发后结果未知。旧决策作废，其他 Session 的未决副作用仍阻止回场。回场不结算业务结果。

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
npm test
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
node --test --test-concurrency=3 tests/cli-chrome.test.cjs tests/inject-chrome.test.cjs tests/contact-sheet.test.cjs tests/watch-chrome.test.cjs tests/star-chrome.test.cjs
if ($LASTEXITCODE -ne 0) { throw '解压包回归' }
```

## 真实目标待验

- **Windows Chrome**　按 [PC 运行时](PC_RUNTIME.md)核对进程、独立 Profile、目标 ID 与 URL。再用 `DoL-Dev.cmd` 复跑中性样例的预览、撤销、监看、回场和布局检查。核对进程退出与临时样式清理。未捕获事故退出 0，抓到事故退出 2，失败或不完整退出 1。对照 `manifest.json` 和 `capsule.status`，不能只看退出码。
- **Android 测试 WebView**　先核对自有测试包、用户、PID、调试 Socket、页面和数据隔离。用明确 `--target android:SERIAL/PACKAGE --target-id ID --webview-socket SOCKET` 验证快照、原生与网页证据各自归属、真实输入、样式清理及可用的视口覆盖。切到后台、重建 WebView 或断连后，旧绑定须拒绝，不补拍为同一现场。无法核对清理时停止复用该测试现场。
- **真实游戏兼容性**　仅限家用已授权的可丢弃副本。先核对实际引擎、Mod、存储、同步及回场会执行的脚本。若存档通道开启、存储不明或状态不可无损表达，`diagnostic` 是保护结果，不能宣称回场通过。不得为通过测试清库或改玩家保护设置。可安全回场时独立核对 Passage、变量、可见状态和业务后果。保留商店、穿戴与保存见证的正负例，普通导航不得代行已移除的活动。
- **交付判断**　保留原始证据在本机，只传脱敏结论。不要搬运个人浏览器、游戏、存档、Store 或未决动作。Mac 证据不能替代以上实测。本任务不授权发布、移动标签或合并主线。
