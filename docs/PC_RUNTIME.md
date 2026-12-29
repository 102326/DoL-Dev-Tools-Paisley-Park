# PC 本地测试入口

查样式或遮挡可直接用 [audit](INSPECTORS.md)，留截图和事件可用 `snapshot --only page`。

只连接本工具创建的隔离 Chrome。9.0 启动后在新 Profile 里独占创建随机标记 `.ge-test-profile`。记录与标记必须相符，另查进程、浏览器、Profile、页面和文档。旧版记录缺标记时，用新目录启动并保留旧环境，不要给个人 Profile 补标记。标记用于防误选，不能防止本机恶意篡改。

## 启动与资源

使用 Node 26+、已安装的 Google Chrome、经审查且获准使用的 HTML。选择必需资源，不托管整个目录。以下环境变量分别替换成当前机器的绝对路径，输出父目录须已存在：

```sh
node scripts/dol-dev.cjs host start --file "$HTML" --resources "$RESOURCES" --chrome "$CHROME" --port 18767 --mode visible --out "$NEW_INSTANCE"
```

### 两种视口各从第一步开始

要核对页面首次打开时的行为，给两个进程分别指定新目录。每个进程保持运行，分别取首行 JSON 的 `hostFile`，再各自用 `play session` 或 `play action`。按下 Ctrl+C 只停止自己启动的实例。

```sh
node scripts/dol-dev.cjs host start --file "$HTML" --resources "$RESOURCES" --chrome "$CHROME" --port auto --mode headless --viewport 390x844 --out "$NARROW"
node scripts/dol-dev.cjs host start --file "$HTML" --resources "$RESOURCES" --chrome "$CHROME" --port auto --mode headless --viewport 1100x820 --out "$WIDE"
```

`--port auto` 直接占用系统分配的回环端口，实际地址看 `url`。`--viewport` 的宽高各为 240–2560 CSS 像素。两项都仅用于新 Profile。需要同一 Origin、恢复旧 Profile 或核对原有存储时，使用原端口和原绑定流程。

手动指定端口的范围为 1024–65535。若收到 `PC_LOOPBACK_DENIED`，先核对当前环境是否允许本地监听。`PC_LOOPBACK_BUSY` 表示端口已占用。新实例可用 `--port auto`，恢复原实例时先核对端口归属，不要结束无关进程。这两种错误都发生在启动 Chrome 前，目录已保存资源清单。重试时另给 `--out`。

从脚本启动时可加 `--stop-on-eof yes`，为子进程保留独立的标准输入管道。用完调用 `child.stdin.end()`，等 `host start` 正常退出。过早关闭管道可能拿不到就绪记录。默认启动不受输入结束影响。只关闭这个进程托管的 Chrome 和本地服务，保留 Profile。参见[可复用的检查脚本](DEV_RECEIPT.md#把可复跑的检查交给接手者)。

固定视口从同源的空白准备页面开始。确认进程、Profile 和目标后设置浏览器尺寸，加载一次项目入口，核对新文档和可见尺寸，通过后才返回 `viewport`。这是桌面 Chrome 的 CSS 视口，缩放系数 1，没有模拟系统触摸或移动浏览器。首行只描述启动时的核对，后续可用 `read` 查看当时的宽高。需要改动尺寸的 `audit --mode contact-sheet` 和 `audit --mode viewport` 请另开不带 `--viewport` 的实例。切换同一文档的宽度会保留选择、焦点和进度。

固定尺寸只属于最初的页面目标。显式绑定其他标签时不沿用该尺寸，重新绑定原目标后仍保留固定尺寸保护。需要确认当前布局时读取实际视口。

### 资源清单

**只给 `--file` 时只提供 HTML。** 把文件放在同一目录里不会自动开放。要让页面引用从 ZIP 解出的一个文件，例如 `/entry.js`，可加 `--asset` 和该文件的绝对路径。工具用文件名作为根路径，仍检查类型、符号链接、大小和内容摘要。与 `--resources` 互斥。

```sh
node scripts/dol-dev.cjs host start --file "$HTML" --asset "$INSTALLED_JS" --chrome "$CHROME" --port auto --mode headless --out "$NEW_INSTANCE"
```

首行 `resourceFiles` 是除 HTML 外纳入本次快照的文件数。若本轮服务器在就绪前收到标为脚本或样式的 GET 并返回 404，会附 `missingAtReady` 和排查方法。只统计 HTTP 请求头中对应的类型，不显示哪些路径被请求。不覆盖迟到请求、其他请求类型或脚本执行错误。没有提示时仍需核对实际加载与行为。多个文件或自定义 URL 用下面的清单。

`--mode headless` 用于自动验证。`--resources` 指向以下格式的清单。把示例的 `file` 换成本机绝对路径。

```json
{"schemaVersion":1,"resources":[
  {"urlPath":"/assets/app.js","file":"/reviewed/test/app.js"},
  {"urlPath":"/assets/site.css","file":"/reviewed/test/site.css"}
]}
```

HTML 位于 `/index.html`，`/` 同样提供该文件。按 HTML 中真实相对路径填写资源 URL，支持空格、Unicode 文件名及对应百分号编码；拒绝目录穿越、编码斜杠、畸形编码和重复 URL。白名单支持 HTML、JS、CSS、JSON、常见图片、字体、音视频；不支持目录、通配符、隐式依赖发现或任意代理。清单最多 12 MiB、32,768 项附加资源。其中，除 URL 与文件类型一致的 PNG、JPEG、GIF、WebP 和 ICO 外，其余资源合计最多 512 项。入口 HTML 上限 128 MiB，其它单项 64 MiB，合计 512 MiB。启动时读取快照并记录摘要；修改磁盘文件后需要停止并新建测试实例，当前服务不会热更新。禁止将私人资源加入清单；这不是不可信代码沙箱，获准 HTML 中的脚本仍可使用浏览器能力或请求外部网络。

仅监听 `127.0.0.1` 和指定端口，不自动换端口；端口冲突明确失败。仅允许对应 Host 的 GET/HEAD，无目录索引或 CORS 开放。服务不注入会破坏游戏内联脚本的夹具 CSP。命令输出实际 URL、owned host.json 和浏览器 PID；清单摘要位于输出目录。Profile、日志、探针结果和截图均留本地，不默认上传。

保持启动命令运行。Ctrl+C、SIGTERM 或本轮 Chrome 退出后释放自己的 HTTP/Chrome；不处理日常 Profile，不自动删除任何 Profile。强制杀死宿主进程或断电不能保证清理；通过实例内 `chrome/launch.json` 和 host.json 核对原进程，不按进程名批量杀浏览器。启动失败也保留日志和记录；`PC_STOP_UNCONFIRMED` 表示退出尚未确认。

`PC_CLEANUP_UNCONFIRMED stage=pc.cleanup` 表示本轮某项资源清理未完全确认；浏览器或 HTTP 仍可能存在，不能直接重用实例、Profile 或端口。启动和清理同时失败时，HTTP 清理前的有限诊断仍保留在 `startup-failure.json`（若写入成功）；程序接口抛出的 `AggregateError.errors` 按原失败、清理失败排序，`cause` 保留首个失败，CLI 不回显这些原始异常。正常停止时也保留浏览器与 HTTP 的双重失败，包括 `false`、`null` 等异常值；仅浏览器失败则保留原异常。

Chrome 启动器在 CDP 关闭抛错时仍尝试停止自己创建的浏览器；在返回可用句柄前发生清理失败也不会放任浏览器继续运行而报告成功。日志 FD 各尝试关闭一次，某个失败不跳过其他 FD，也不重新关闭结果未知的 FD；未知 FD 是否实际已关闭仍无法保证。`launch.json` 尽量在日志 FD 关闭前保留进程身份，文件写入本身失败时仍可能没有该记录。清理不自动重试、删除 Profile 或处理其它浏览器。

## 初始绑定失败的定位记录

`PC_DOCUMENT_CHANGED` 保留原错误码。首次绑定在原就绪期限内未完成时，可以附带有限 `reason`：`initial-empty-document`、`initial-url-mismatch`、`initial-context-unavailable` 或 `initial-loader-unavailable`。它们只说明观测到的未就绪状态，不推断 Node、HTTP、GPU 或设备根因。已经建立的文档绑定失效仍沿原语义拒绝，不被归类为初始等待。

`host start` 在 HTTP 服务建立后、Chrome launch 拒绝时，会尽力在实例目录独占创建 `startup-failure.json`。记录只含固定诊断与 HTTP 计数，无路径、页面 URL、请求头、正文或原始异常；不能写入或已有同名文件时不覆盖、不替换原启动异常，也不跳过原有 HTTP 清理。其他直接绑定入口不保证产生这个文件。

HTTP 字段是关闭服务前的快照：`connections`、`requests`、规范首页 GET 的 `mainGetRequests`、`mainResponsesFinished`、`mainResponsesClosedEarly`。各计数到65535饱和，`truncated`说明丢失精确总数。HEAD、错误 Host 和其他资源不计入首页GET；Node默认 HTTP 解析错误处理不变。

结合原 `chrome/launch.json` 和本地 Chrome 日志，可以区分“尚无完整请求”“首页请求未完成响应”“响应已结束但文档仍未提交”等观测位置。服务计数不能归属于某个Tab，也不能证明浏览器已提交文档或脚本已就绪。`readyRecordReturned:false`只表示没有返回可用owned记录，不证明页面从未运行脚本。记录不改变超时、目标选择、身份检查或重试策略，不默认上传。

F07历史两次空文档的物理原因仍未定位。受控扣住首页可重现相同表象，扣住脚本可得到另一种状态；这些控制与后续成功运行不能追认为旧失败根因已修复。

## 选页和新文档

```sh
node scripts/dol-dev.cjs host pages --target "chrome:$HOST_JSON"
node scripts/dol-dev.cjs host bind --target "chrome:$HOST_JSON" --target-id "$EXACT_TARGET_ID" --url "$EXACT_URL" --out "$NEW_HOST_JSON"
node scripts/dol-dev.cjs snapshot --only page --target "chrome:$NEW_HOST_JSON" --scope main --out "$NEW_EVIDENCE"
```

只列出 owned 浏览器的候选页面，不按标题或 URL 猜选。绑定必须明确 target ID 和完整 URL，且属于原 HTTP origin；输出必须不存在。多页同 URL 仍须明确 ID。刷新、hash/history 变化和导航使旧合同失效，必须重新观察并显式绑定。绑定核对进程、browser ID、Profile、target、origin、frame/loader/uniqueContextId；执行前后核对文档，页面表达式内再次核对完整 URL。断开不会取消已排队工作；原文档仍在时可显式重新连接，换文档则创建新合同。关闭原目标后不会采用替代标签。

## 动作与结果

```sh
node scripts/dol-dev.cjs play action --target "chrome:$NEW_HOST_JSON" --file "$REVIEWED_ACTION_JSON" --out "$NEW_ACTION_EVIDENCE" --test-environment yes
```

例如 `{"type":"web-click","selector":"#purchase"}` 会检查目标中心并发送鼠标输入。要直接触发 DOM 逻辑时才用 `web-activate`。它可能绕过遮挡。[完整动作说明](ACTIONS.md#固定动作)还包括 `web-focus` 和 `web-input`。不支持 Android 原生动作。按目标串行调用，避免与 CUA、手动操作或另一个进程同时派发。普通 Debug 没有跨进程业务锁或去重；重复调用可以重复点击。

`play action` 在同一文档内对比派发前和收到回执后的现场。无需写探针，命令会返回简报，详情保存在本次目录的 `diff.json`。

怀疑重绘或异常来得较晚时，可以在**第一次执行**上加 `--observe-ms 650`。仅独立 Chrome 的单次 `play action` 支持，取值为 1 到 5000 的整数毫秒。省略时仍只采样一次。若刚才已经点过，先检查原有记录和页面，避免为了补采再次触发操作。

- 收到回执后，先把动作前到首次采样的差分保存为 `initial.json`，等待指定时间，复核原文档，再把动作前到复查时的累计差分保存为 `diff.json`。启用 `--state-diff yes` 时，所选字段的终点也在等待后读取。
- 默认 JSON 输出和 `manifest.json` 中的 `observation.initial` 是首份简报。加 `--format text` 可在终端核对输入方式、[控件变化](ACTIONS.md#使用)、焦点和报错。`laterConsoleErrors` 和 `laterExceptions` 只统计两次采样间新收到的事件，已包含在最终 `diff` 里。两个时间点可能漏掉中途短暂的状态，采样结束后仍可能发生错误。
- `dispatch-acknowledged` 只说明输入有回执。`observation.status` 为 `observed` 表示两次差分都取得了现场，`unavailable` 表示有采样不可用（退出码 2）。`pending` 或 `interrupted` 表明复查未完成。以上结果都不证明购买或换装成功。
- 复查前若仍有未关闭的页面弹窗，命令报告 `PC_DIALOG_PENDING` 并停止。先查看原页面、`manifest.json` 和已经写出的证据。不会替你回答弹窗或重发输入。

怀疑输入后会延迟出现弹窗时，在第一次派发前另开终端启动 [`star watch`](STAR.md)，等它输出 `watching`。若收到绑定主框架的弹窗事件，监看会保留部分证据，退出码为 1。

若超时信息带有 `reason=page-dialog-opened`，Chrome 报告过页面弹窗，但当前连接没收到关闭事件。若弹窗在动作命令退出后才出现，下一条命令可能只报超时。先检查页面和原动作记录。即使截图失败，之前的点击也可能已经生效。工具不会记录弹窗正文、代选答案或重放点击。

- `scene` 对照 SugarCube 的 Passage 和页面上的场景标记。`focus` 记录实际焦点及原节点是否断开。例如 `a#dynamic-3` 变成 `body` 时，先查重绘后键盘还能否继续操作。
- `macroErrors` 比较可见的 `.error` 节点，最多检查前 128 个。另记这一步收到的控制台错误和异常次数。相同位置的重复错误仍计数，优先提示本连接新出现的位置、无法定位的错误和新增错误节点。窗口内出现的错误可能来自后台任务或缓存。
- `variables` 比较顶层变量，最多检查 4096 个键，列出前 48 项变化。数字、布尔值和空值保留前后值，字符串只记类型，跳过访问器和疑似敏感字段。对象换引用单独计数，不追踪内部改动。`available: false` 表示没读到，`truncated: true` 表示记录不全。变量名和数值按私有数据处理。

这份对比只反映即时变化。如果动作会延迟结算，等预期条件出现后用 `snapshot --only page` 或已审的 `--probe` 复查。不要因为当下没看到变化就再点一次。

观察与动作均保存有界 DOM/CSS、截图、连接期间 Console/Network 元数据和文档身份。事件只覆盖本连接窗口，不保证捕获启动前错误。默认不读取正文或输入值；截图、URL 和可选状态探针仍可能包含私人内容。

多步复现使用现有 `play journey --file REVIEWED_JSON --target chrome:ABS_HOST_JSON --out NEW_DIR --test-environment yes`，单步也可使用 `play action` 的同一入口。计划格式与等待合同见 [ACTIONS](ACTIONS.md)。Chrome 支持 screenshot、dom、css、console、network、storage、environment、web-performance 八类检查点；其它请求明确记为 unsupported，并停止后续步骤。共享截止预算适用，超时不重放动作。派发前在 manifest 写保守 Unknown，正常 ACK 后更新；进程中断不代表取消或零副作用，没有断电 fsync 或业务去重保证。

可选 `--probe ABS_REVIEWED_JS` 读取获审的页面表达式，例如测试页的 `window.neutralWorkshop.read()`。表达式在页面执行，工具不证明它只读，不是权限沙箱。其摘要与执行前后结果留本地供独立核对；不要把源码中的预期值当现场结果。

派发前写入本地 manifest；进程中断时 `dispatching-unknown` 保留不确定性，无自动重放。`dispatch-acknowledged` 只说明该次原动作收到确认，`businessOutcome` 始终不自行推断。后续证据失败不抹掉已经收到的 ACK。新连接只证明当前观察结果。

## 保留进度与跨机器

默认保留独立 Profile。原浏览器完全关闭后，在新的输出目录使用同一 HTML/资源、同一端口和 `--resume-from ABS_OLD_HOST_JSON`；工具复用原 Profile，默认要求相同 origin 与资源摘要、旧 PID/端点不再运行。源码修改经审查后可同时使用 `--allow-resource-update yes`，仍要求相同 origin，记录前后资源摘要，建立新的 browser/document 合同；这不结清旧待定动作。保留 Profile 也保留 Service Worker、Cache Storage 等状态，HTTP 摘要证明服务端快照，不能单独证明浏览器实际加载版本；更新后必须检查页面自身的加载标识或实际行为，不自动清空缓存。端口变化应明确作为新测试环境，不能把新 origin 的空存储误判为丢档。

Windows PowerShell 同样调用 `node scripts/dol-dev.cjs ...`，变量用 `$HTML` 等，Chrome 路径如 `C:\Program Files\Google\Chrome\Application\chrome.exe`。清单中的 file 必须换成 Windows 本机路径；JSON 可用 `ConvertTo-Json` 生成。host.json 含本机进程和 Profile 身份，不作为另一台机器可直接重用的连接文件。Chrome 为外部可选依赖，不安装 SDK/ADB。

## 标准 Evidence

```sh
node scripts/dol-dev.cjs evidence --target "chrome:$HOST_JSON" --out "$NEW_EVIDENCE" --scope main --css yes --storage yes --environment yes --web-performance yes
```

标准 Evidence 保存 incident、原 target 的去路径身份摘要、通用采集和每步完整性；Android 专属请求标 unsupported。已审查的可选 Integration 可通过原 `--integration` / `--integration-file` 入口在 Chrome worker 中执行，固定原 target/document；导航或模块失败不使已完成的通用采集失效，详见 [Integration 文档绑定](INTEGRATIONS.md#chrome-原文档绑定)。Chrome 环境仅含 browser/runtime，不补造 Android 元数据；Compare/Known Good 的完整性要求见 [EVIDENCE_TOOLS](EVIDENCE_TOOLS.md)。

## 验证范围

Windows Chrome 156 的多标签实验中，后台页面的截图曾超时；简单后台页对照未复现，完整流程的协议追踪确认超时命令为 `Page.captureScreenshot`。工具不会为截图自动切换前台，后续采集失败仍保留已收到的动作 ACK；不要因此重放点击。PC 夹具将同 URL 干扰页明确设为后台，选页和干扰页状态断言保留。该编排调整不证明所有后台截图问题已解决。

8.1 在源码目录设置 `GE_TEST_CHROME` 为 Chrome 可执行文件绝对路径后，运行 `node --test tests/cli-chrome.test.cjs tests/inject-chrome.test.cjs tests/watch-chrome.test.cjs tests/star-chrome.test.cjs`。使用独立临时 Profile。指定 `GE_ARCHIVE_CLI` 可让这些测试调用独立解压包内的 `scripts/dol-dev.cjs`。通用引擎对照单独设置 `GE_TEST_STORY_FORMAT`，未提供会跳过该项。测试的受控页面不包含实际游戏。旧的 7.0 实验脚本已退出当前源码，相关历史可在 [8.0 基线](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/a016978f39a47d7c6bc11f6f70ab537c8cad9022/experiments/tusk-act4-7) 核对。
