# DoL Dev Tools — Gold Experience — 诊断工作流

想知道按钮能不能点，先查[控件中心的遮挡](INSPECTORS.md)。想知道哪条样式在起作用，查[计算值和候选规则](MOD_AUDIT.md)。只做这些检查，无需启动持久试玩、安装额外的 Mod 或配置项目集成。

需要保留截图、错误计数或性能数据时，再用 [Evidence](EVIDENCE_TOOLS.md)。它默认不包含试玩文本和任务记忆。另见[安装与搬迁](SKILL_INSTALL.md)、[版本差异](CURRENT_STATUS.md)和[工具结构](ARCHITECTURE.md)。

## 快速入口

只用桌面浏览器时，直接看 [PC Chrome](PC_RUNTIME.md) 的 `host start`。`doctor` 会检查 ADB 和 Android 设备。缺少这两项中的任一项都会返回 `partial` 和退出码 1，PC 入口仍可单独使用。

先看终端结果时，`doctor`、`host inspect` 和 `snapshot --only dom,css,storage,env` 都可以省略 `--out`。快照可任选其中一项或多项。只提供调试端口时要指定页面 ID，工具无法确认它属于哪个应用。下面的例子保留详细记录。

在 PowerShell 中传递含 `>`、`&` 等符号的 CSS 选择器时，用 `node scripts/dol-dev.cjs` 并给选择器加单引号。`.cmd` 启动器会经过命令解释器，符号可能被当成重定向，导致命令尚未到达工具就失败。

```powershell
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
node scripts/dol-dev.cjs doctor --out artifacts/doctor.json
node scripts/dol-dev.cjs doctor --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/doctor-app.json
node scripts/dol-dev.cjs evidence --profile capture --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/screen-001
node scripts/dol-dev.cjs evidence --profile performance --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/perf-001
node scripts/dol-dev.cjs evidence --profile logcat --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/log-001 --seconds 30
node scripts/dol-dev.cjs evidence --profile record --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/video-001 --seconds 5
```

Windows 可用 `DoL-Dev.cmd` 替换 `node scripts/dol-dev.cjs`。先创建输出父目录；目标目录或 JSON 文件必须不存在。
当前维护源码要求Node.js 26.0.0+；已发布6.1.0包保留原Node22.12+要求。ADB 不在 PATH 时设 `DOL_ADB`，其值是已有 adb 可执行文件；不自动安装或修改系统 PATH。
Doctor的ADB `unavailable / ENOENT`优先检查已有SDK/platform-tools位置；仅当前进程设`$env:DOL_ADB = 'PATH_TO_EXISTING_PLATFORM_TOOLS/adb.exe'`，用`& $env:DOL_ADB version`核对后重新采集到新输出，不覆盖初次partial。不要把可选scrcpy缺失当作ADB缺失。
其他可选工具环境变量为 `DOL_ANDROID_CLI / DOL_PYTHON / DOL_SCRCPY`。所有设备命令绑定显式 serial 和 package，不猜目标。

3.0.3 起，CLI 失败使用固定 `[CODE stage=STAGE]` 提示。已审类型包括 INVALID_CLI_ARGUMENTS / cli.parse、UNSUPPORTED_CHECKPOINT_NAME / journey.validate（固定 field=name）、GAMEPLAY_RUNTIME_UNAVAILABLE / runtime.prerequisites；其余保留 COMMAND_FAILED，Session 异常可标明 game-session.cancel 等实际调用阶段，原因仍 unknown。Action/Journey checkpoint 不接受 name，Gameplay 开发 checkpoint 的 name 是另一接口；不要混用。未知参数、字段值、路径、异常正文与堆栈不回显，stage 不是根因判断或自动重试依据。
Doctor 会列出不可用的必需检查及原因。例如 `adb (ENOENT), devices (ENOENT)` 表示当前进程连 ADB 命令都没找到，无法据此判断平板是否在线。若能运行 ADB 但设备未就绪，终端另行提示。缺少可选工具不影响必需检查，不会自动换用另一台设备。
Doctor 只查询工具版本、设备、App、socket、run-as 可用性、已有转发、Perfetto 与输出目录权限；run-as 只执行 id，不读取私有数据。不创建转发、不修环境、不安装辅助 APK。
Doctor的`complete`只表示其必需检查满足；App进程与WebView socket检查可能仍不可用。进入CDP前分别核对这些检查，不能仅凭不可用推断崩溃或调试被关闭。是否恢复运行现场由本轮Done决定，纯源码任务不为补覆盖而启动App。
<a id="webview-target"></a>

### WebView 页面存在，为什么没选中？

默认只连接标题恰好为 `Degrees of Lewdity` 的唯一页面。`CDP_TARGET_TITLE_MISMATCH` 表示发现了页面，但标题没有匹配。即使只看到一个页面，工具也不会代你选中它。`CDP_TARGET_MISSING` 表示没有可选页面或指定 ID 已经不在列表里。

先确认当前 App 的 PID 和 WebView 调试 socket。已为该 socket 建立自己的本地转发时，把下面的 `PORT` 换成实际端口，查看目标清单。

```sh
node scripts/dol-dev.cjs host inspect --endpoint http://127.0.0.1:PORT --out artifacts/targets.json
```

核对清单里的页面 ID 和调试目标，再给 `evidence` 或 `evidence --profile series --webview yes` 加上 `--target-id ID`。同一主进程存在多个 socket 时，用 `--webview-socket VERIFIED_PID_SOCKET` 指定已核对的名称。独立端口不能单独证明 App 身份。旧目标消失时，重新检查现场，保留未决动作。

需要现有 CDP 转发时可给 Doctor `--endpoint http://127.0.0.1:PORT`；独立端点的 App 关联标为未验证，不自动创建转发来让检测通过。
scrcpy 只检测，不启动；人工需要时自行选择设备运行 scrcpy，并用 Chrome 的 `chrome://inspect/#devices` 调查。工具不替代 DevTools。

`evidence --profile` 可单选 capture、performance、logcat 或 record，只运行请求的采集。
它们不启动或重启 App、不点按、不安装游戏、不访问存档；App 已安装但未运行时信息如实记录，不自动启动。
Screenshot / Record 是当前屏幕，可能包含系统栏、用户资料或其他 App；`complete` 不保证它是目标页面。分享前检查隐私。

## 常规 Evidence、复现说明与 Support

受绑定执行若报告`ANDROID_DOCUMENT_URL_UNAVAILABLE stage=context.identity`，表示当前CDP信息不足以独立核对完整文档URL。核对原目标、协议能力和现有绑定，不把可选字段缺失猜成空片段，也不通过换Tab/Store或重放未决动作绕过失败。普通诊断不因此强制建立GER Goal。

已知CDP失败可在CLI及失败步骤的附加`diagnostic`中区分`cdp.discovery`（发现）、`cdp.connect`（连接）和`cdp.command`（命令等待）。新分类的发现/连接超时分别为`CDP_DISCOVERY_TIMEOUT`/`CDP_CONNECT_TIMEOUT`；发现阶段本来携带的`ETIMEDOUT`及命令等待的`ETIMEDOUT`仍保留，避免改变旧有失败分类。仅固定白名单方法名可进入method字段，其余省略；原始请求、页面异常和路径不输出。旧命令超时message/reason仍保留历史标签`CDP evaluation timeout`，实际阶段与方法读新增字段，不据旧标签推断所有命令都是JS求值。无新字段的旧制品仍按原范围解释。超时不证明设备故障、远端取消或可以重放，partial状态及已成功制品保留。

| 已有诊断阶段 | 按缺口检查 | 证据边界 |
| --- | --- | --- |
| `cdp.discovery` | 原endpoint、目标列表及显式target选择是否仍可核对 | 发现超时不证明App崩溃；不自动选择标题相似的其它页面。 |
| `cdp.connect` | 原目标的调试连接是否可建立，现有端点与宿主生命周期是否变化 | 连接失败不自动授权重启或重建目标。 |
| `cdp.command` | 实际method、原请求收据和已保留的成功制品；缺method时保留未知 | 等待结束不证明远端取消；有副作用的原操作须按原结果证据处理。 |

这些是调查出口，不是自动重试步骤。授权内的独立只读补采可按当前目标继续，不能把它与未知副作用重放混为一谈，见[恢复与收口](DEVELOPMENT_FLOW.md#恢复与收口)。

采集成功后也要看覆盖范围。

- DOM 超限时查看 `manifest.json` 的 `coverage` 和 `dom-contract.json` 的 `truncationReasons`。
- `Console received` 列出收到的 `console.error`、运行异常两项计数，以及省略的事件总数和截断标志。即便 `console.json` 的 `events` 已存满 200 条，`received` 仍计入后续收到的错误。`Runtime.enable` 可以回放缓存，无法区分旧消息与刚刚发生的报错。`captureStart/End` 是主机接收窗口，`timestampMs` 用目标时钟。
- 游戏版本分别核对 `StartConfig.version` 和 `GameVersion`。包装 App 的 `versionName` 来自 ADB，不能填补未知的游戏版本。

可选`GameVersion`来源只在安全名称列表确认存在后查询。缺列表、列表无效或对象未列出时该来源为null/unknown，不靠试查缺失对象来取得版本；已列出对象的真实查询仍执行，既有异常与日志不被屏蔽。unknown本身不证明游戏或Loader故障；该取舍可能使旧Loader少一个可用来源，且列表与查询不是原子快照，不能保证并发卸载时绝无日志，也不外推到所有Loader版本。

```powershell
node scripts/dol-dev.cjs evidence --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/evidence-001 --scope '#passages' --logcat-seconds 30
node scripts/dol-dev.cjs evidence --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/evidence-002 --scope '#customOverlay' --integration soft-and-wet --record-seconds 5 --repro repro.json
node scripts/dol-dev.cjs evidence --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/evidence-external --scope '#passages' --integration-file integrations/examples/dom-summary.cjs
node scripts/dol-dev.cjs evidence share --from artifacts/evidence-001 --out artifacts/support-001
node scripts/dol-dev.cjs evidence share --from artifacts/evidence-001 --out artifacts/support-with-image --include-screenshot yes
```

复现文件是用户明确选择的 JSON，字段 summary / expected / actual / note 为文本，steps 为最多 20 条文本数组，每段最多保留 256 字符。示例：

```json
{"summary":"目标页面布局变化","expected":"工具栏在卡片上方","actual":"工具栏位置不同","steps":["手动打开目标页面"],"note":"人工复现说明，提交前检查隐私"}
```

复现说明在任何采集开始前校验，过大或字段类型错误直接拒绝；它不会指示工具执行其中的步骤。
路径、常见凭据经过处理，但自由文本可能仍有个人信息，明确标记人工复核。不要填入存档正文、角色数据、账号或私有 URL。

Evidence 默认仍是常规范围；logcat 与 recording 只在显式请求时加入。Soft & Wet 缺失或未知 API 不使 Generic 失败。
没有 DOM scope 时不全页扫描；指定 scope 必须命中唯一节点。JSON 携带 schemaVersion / incidentId / source / timestamp；二进制通过 manifest 关联并计算 SHA。
每一步记录 completed / failed / skipped / unsupported，部分失败保留成功制品。需要的步骤缺项为 partial，CLI 返回非零；这不是游戏测试失败判定。
时钟只做近似对齐，设备秒级日期可能有通信误差。各源顺序采样，不把会话身份当作同时采样证明。

Support 从已有 Evidence 投影，保持原 incidentId，另加 supportId；不重新连接设备。
默认只投影版本、Android 版本、Console 类型摘要、Logcat 数量、简化兼容状态、失败步骤和用户复现说明。省略设备型号、serial、package、DOM、Network、性能原始数据和所有原始日志。
默认不复制截图、录屏、trace 或 bugreport；截图必须明确选择。其他二进制不会因为 `--include-screenshot` 被带入。
每个被投影制品必须与 manifest SHA 和 incidentId 匹配，缺失或不一致标为 partial，不把错误文件当作同一次现场。
Support 也需要分享前人工检查，不自动上传 Issue。

## 日志、性能与录屏限制

Logcat 只读取已验证 App PID 的最后最多 300 条，按设备 epoch 过滤最近 1..300 秒；不清日志、不读默认全系统日志。
默认保留 timestamp、level、固定 tag 类别与数量，省略正文和自定义 tag。缓冲分隔行与前导空白兼容；其他未识别格式明确失败。
因此默认元信息可以发现错误时段和类别，但不能替代原文用于定位具体异常。窗口有 1 秒粒度，达到尾部上限会标记可能截断。
Console 也省略正文，异常可保留内置异常类型、行列和 script URL 散列；Network 只留经处理摘要，不保存请求 / 响应正文、headers 或私有 URL。

gfxinfo/meminfo 不 reset，不做泄漏诊断。非零 Flags 的帧样本首版不推断其语义，报告排除数量；没有可解析时长样本时 median / p95 为 null，不伪造零。
App汇总帧数属于累计Android指标，不代表当前复现区间或整个游戏速度。`evidence --profile memory`可补准确packageList关联进程，但不能证明某个page的renderer归属。

Recording 限 1..30 秒、4 Mbps，先创建独立 `/data/local/tmp/dol-dev-UUID` 目录，输出后只清理自己创建的文件和空目录。
设备文件清理失败会报告警告并使包为 partial；不执行递归删除，也不触碰第三方文件。
容器头检查不等于完整解码或播放验收，需外部播放器或 ffprobe 查看。主机默认保留本地 MP4，不自动上传。

## DOM 与视觉比较

DOM Snapshot / Diff：

```powershell
node scripts/dol-dev.cjs snapshot --only dom --endpoint http://127.0.0.1:PORT --target-id ID --scope '#passages' --out artifacts/dom-001
node scripts/dol-dev.cjs diff artifacts/dom-001/dom-contract.json artifacts/dom-002/dom-contract.json --out artifacts/dom-diff
```

独立 endpoint 的 App 关联未验证；调用者先核对对应 socket / 页面。基础只描述结构与 data 属性名，不读取 HTML、正文、input 值或 data 值；范围与截断明确记录。
Diff 使用结构地址，插入节点可能导致地址移动，不能证明节点身份或自动决定兼容失败。
兼容契约先区分原生、第三方和UI自有节点及明确允许的例外；由目标项目定义identity、handler、父子/兄弟关系的稳定要求。UI自有组件重建或约定的有限移动不自动构成失败。精确对象/事件断言留在项目测试或审阅后的直接探针中，不扩大通用Snapshot字段。

```powershell
node scripts/dol-dev.cjs diff golden.png current.png --out artifacts/visual-001 --tolerance 8
```

Visual Diff 是可选 Python + Pillow 能力。`DOL_PYTHON` 可指向已有环境；缺依赖明确报错，其他命令不受影响，不自动安装。
图片必须同尺寸；不隐式缩放，最多 800 万像素、单文件 64 MiB。RGBA 合成在白底后比较 RGB，输出 golden/current/diff PNG 与统计，清除输入图的嵌入元数据。
tolerance 为 0..255，任一 RGB 通道差值超过它才计为变化像素。报告 changedPixels / ratio / meanMaxChannelDifference，不输出通过/失败的视觉结论。
工具不会验证页面、字体、背景、平台、viewport、游戏状态或 Visual Tier 一致；调用者应记录并核对这些比较条件。不要自动替换 Golden 或将像素差作为发布门槛。

## 重型入口：显式选择敏感采集

```powershell
node scripts/dol-dev.cjs evidence --profile performance --deep --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/trace-001 --seconds 10 --sensitive yes
node scripts/dol-dev.cjs evidence --profile bugreport --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/bug-001 --sensitive yes
node scripts/dol-dev.cjs evidence --full --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/full-001 --scope '#passages' --sensitive yes
```

这些内容不能通过普通结构化 redaction 变成适合公开分享的文件；必须显式 `--sensitive yes`，否则采集前拒绝，不作为常规 smoke。
Full 在常规范围上加入默认 10 秒 recording、30 秒 Logcat、10 秒 Perfetto 和 bugreport。它们顺序执行，各自失败不删除其他成功制品。
Support 永远不投影 trace / bugreport；数据仅本地，不提供上传、查看器或原文自动解析。

Perfetto 包装已有的官方 `record_android_trace`，通过 `DOL_PERFETTO_RECORDER` 指定经过检查的本地脚本，`DOL_PYTHON` 指定 Python。
不自动下载；缺 recorder 为 unsupported。预检 Android API >=29 和系统 Perfetto，避免官方 helper 在旧平台自动 sideload；不传 root / sideload / no-guardrails。
固定参数为显式 serial、`--user`禁止helper尝试root、1..30 秒、32 MB buffer、目标 App 和 sched/gfx/wm，`--no-open` 禁止自动打开或提供 viewer。
保留 helper SHA、采集参数和 trace 的 SHA / 字节数；文件非空不代表 trace schema 或内容正确，尚未接入 trace processor。
helper 运行超时为采集时长 +30 秒；系统 trace 本身可能包含设备线程与其他进程信息，须人工检查隐私。
已有选定真机3秒trace与完整bugreport验收；前者另行复用android-profiler的官方Trace Processor确认schema、约2.9785秒跨度和目标进程调度数据，后者用标准库验证ZIP CRC/main entry。核心仍不内置解析器，traceParsed=false与外部验证收据分开。Support不复制两种二进制，见[最终验收](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/FINAL_ACCEPTANCE.md)。
官方参数核对来源：[record_android_trace](https://github.com/google/perfetto/blob/main/tools/record_android_trace)。不同本地脚本版本须核对参数，不把该链接当作已安装版本证明。

bugreport 使用固定设备的 ADB 本地输出，主机调用上限 180 秒、接受文件大小上限 512 MiB，ZIP 头检查不等于 archive 完整性检查。
命令超时并不保证 Android dumpstate 已停止，系统可能保留副本；工具不清理系统 bugreports 或其他数据。
成功或失败产生的局部文件都保留；失败时标记失败，不能用非空文件冒充完整捕获。
内容范围见 [Android 官方 bugreport 说明](https://developer.android.com/studio/debug/bug-report)：可能含全系统日志、stack、服务状态与文件内容，不只是目标 App。

## Skill 与当前边界

仓库内 [.agents/skills/dol-dev-tools-paisley-park/SKILL.md](../.agents/skills/dol-dev-tools-paisley-park/SKILL.md) 路由诊断、复现和开发闭环，支持[独立安装](SKILL_INSTALL.md)。本机已有安装及独立任务使用证明，自动发现仍取决于宿主和实际请求。
Skill 面向整个 DoL Mod 生态，路由实际工具，不复制实现。Live Site First、证据先行、来源分离、最小充分诊断；测试环境允许任务范围内的主动复现，具体操作边界见 [架构](ARCHITECTURE.md)。
1.2提供独立有限Action/Journey，不自动遍历控件或抓取网络正文。保留Android CLI独立入口，原始布局不直接进入脱敏包；helper运行/安装需明确选择。
独立Action/Journey可以在明确测试环境执行点击、输入、导航、重启、旋转和普通游戏复现；Inspect/Doctor/Evidence保持观察语义。真实存档、正式用户数据和凭据的破坏性操作需对应显式授权。范围见[BLUEPRINT](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/BLUEPRINT.md)。诊断层无常驻后台服务或云端遥测；Gameplay 使用独立的本地 SQLite Store。

## 公共格式与第三方 Integration

1.1 的 `--integration-file` 显式执行一个已审阅的本地 `.cjs`；相对路径按调用目录解析，可与内置 Soft & Wet 选项组合。没有 CDP 时直接跳过，模块缺失/不支持/失败不影响 Generic 完整性。10 秒 Worker 总时限并非安全沙箱或远端副作用回滚。完整限制、作者隐私责任与独立 DOM 示例见 [Contract 1](INTEGRATIONS.md)。

现有 Evidence / DOM / Support 的公共结构见 [FORMATS](FORMATS.md) 与 [JSON Schema](../schemas/diagnostics-v1.schema.json)。Support 不复制第三方自定义诊断正文；截图仍需单独选择。

## 开发工作区：CSS / Environment / 目标选择

下面是1.2的增补入口，现场证明与条件边界见[能力覆盖](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/CAPABILITY_COVERAGE.md)。

```powershell
node scripts/dol-dev.cjs evidence --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/facts-001 --scope '#passages' --css yes --environment yes
node scripts/dol-dev.cjs snapshot --only env --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/environment-001
node scripts/dol-dev.cjs host inspect --endpoint http://127.0.0.1:PORT --out artifacts/targets.json
node scripts/dol-dev.cjs snapshot --only css --endpoint http://127.0.0.1:PORT --target-id ID --scope '#passages' --out artifacts/css
node scripts/dol-dev.cjs diff BEFORE_JSON AFTER_JSON --out artifacts/css-diff
node scripts/dol-dev.cjs diff BEFORE_JSON AFTER_JSON --out artifacts/environment-diff
```

CSS 最多 200 节点/深度8，只读样式白名单与矩形，URL 值整体省略，长值/节点截断如实标记；结构地址不是稳定节点身份。Environment 使用公开 loader 元信息，最多300项；reportedIndex 是报告顺序，enabled/loadOrder 未知时为 null，不能当作全部导入/禁用库存或实际执行顺序。

版本来源：versions.json / manifest.gameVersion 继续只读 GameVersion Mod；Environment.runtime.gameVersion 保持既有 StartConfig 优先读取。两者新增 gameVersionSources.startConfig / gameVersionMod，分别保存受限版本字符串或 null；CLI 同时显示来源，Support / Issue Report 与 Environment Diff 保留允许的来源元信息。某来源无值不表示其它来源不可读，不用 wrapper 版本补成游戏版本，也不猜无值原因。较旧制品没有来源字段时按 unknown 处理；来源元信息由缺失变为有值不证明游戏升级。现场采样是顺序观察，来源冲突须保留并按实际问题复核。

默认 CDP 仍要求唯一标准 DoL 标题；可用 `host inspect` 的 ID 通过 --target-id 显式选择 page，缺失/歧义不自动回退到另一页。ADB 转发支持当前唯一 PID 的标准/browser WebView socket；多候选时须 --webview-socket 指定当前 PID 的已核对名称。独立 endpoint 入口不自动证明 App 关联。

Action/Journey 当前开发入口与边界见 [ACTIONS](ACTIONS.md)。Inspect/Doctor/Evidence 仍保持观察语义，操作属于独立命令。

`play record` 记录短时可信事件元数据，输出待审核候选。`play matrix` 在明确设备和 App 上执行有限的 Journey 用例。见 [操作与复现](ACTIONS.md)。

`audit --mode viewport` 用声明无原 override 的测试 page 做有限宽度采集，见 [VIEWPORT](VIEWPORT.md)；`evidence --profile layout`/`evidence --layout yes` 显式选择现有 Android CLI helper，见 [NATIVE_LAYOUT](NATIVE_LAYOUT.md)。`audit --mode leak` 的数值与可选 detached 能力、清理未知的限制见 [PERFORMANCE](PERFORMANCE.md)。`evidence timeline` 离线对齐有有效时钟锚的证据，不隐藏源端截断、缺失锚或无法投影的时间源，见 [EVIDENCE_TOOLS](EVIDENCE_TOOLS.md)。

`evidence --profile memory`/`evidence --processes yes` 使用 Android 公开 packageList 关联与逐PID内存，不猜 JS renderer，见 [PROCESS_MEMORY](PROCESS_MEMORY.md)。`audit --mode overlay` 把新的 Hitboxes JSON 投影为无正文 SVG，见 [INSPECTORS](INSPECTORS.md)。目标项目自身 Build→Deploy→Verify 流程和独立可运行夹具见 [WORKSHOP](WORKSHOP.md)。

1.2发布后开发源码提供 `snapshot --only lifecycle`、`diff`、`evidence --lifecycle yes` 和 Journey 原生checkpoint；仅采当前user/UID绑定的系统退出元信息，见 [APP_LIFECYCLE](APP_LIFECYCLE.md)。观察与重启动作分开，不访问Mod内部对象、栈正文或存档。

## 独立 Android CLI 与兼容入口

统一入口的默认 Evidence 使用 ADB 截图和限定范围的 CDP 采证。需要 Android CLI 的自动标注及原始布局时，使用下面保留的独立入口；原始布局不自动进入脱敏 Evidence。

Windows可通过 `winget install --id Google.AndroidCLI --exact --source winget` 安装；其他平台见[官方安装说明](https://developer.android.com/tools/agents/android-cli)。这个独立 Node.js 采集入口不需要 npm 依赖。默认使用PATH中的`android`，也可指定现有CLI/SDK，不会自动改全局SDK配置。

```powershell
$env:DOL_ANDROID_CLI = "$env:LOCALAPPDATA/Microsoft/WinGet/Packages/Google.AndroidCLI_Microsoft.Winget.Source_8wekyb3d8bbwe/android.exe"
$env:DOL_ANDROID_SDK = 'PATH_TO_EXISTING_SDK'
New-Item -ItemType Directory -Path artifacts -Force
node scripts/dol-dev.cjs host android --serial DEVICE_SERIAL --allow-helper yes --out artifacts/session-001
```

Windows 可用 `DoL-Dev.cmd host android --serial DEVICE_SERIAL --allow-helper yes --out artifacts/session-001`。目标目录必须尚不存在，父目录需先创建。输出原图、标注图、完整布局JSON及命令状态/耗时报告；失败时保留已采资料，不覆盖旧报告，不偷偷重试或换设备。所有CLI调用加`--no-metrics`，单命令超时30秒。`complete=true`只说明制品结构可读取，不能证明屏幕已解锁、画面正确或测试通过；必须查看截图与目标控件。

`layout`首次可能安装Google独立的`com.android.cli.interact.instrumentation`辅助APK。需用户允许USB安装，它不替换游戏。若手机拒绝，报告失败并使用已有ADB/CDP回退，不关闭系统保护或反复安装。采集器不点按、不启动/重启应用、不安装游戏APK、不操作存档。

标注编号可交给官方`screen resolve`生成坐标（本命令不点击）：

```powershell
& $env:DOL_ANDROID_CLI --no-metrics screen resolve --screenshot=artifacts/session-001/annotated.png '--string=input tap #N'
```

视觉分块不等于业务控件语义，执行前核对实时画面。不能以布局JSON替代DOM、游戏变量、原节点身份或性能证明。采集失败时可用`adb -s DEVICE_SERIAL exec-out screencap -p`获取截图（用二进制安全的文件写入方式）；网页检查继续走下面的CDP入口。

早期 Android CLI 采集证明见 [历史索引](HISTORY.md#早期入口与相邻项目)。真实截图/布局/日志仅本地保存，不上传仓库。

## ADB/CDP 回退与精确检查

安装 Android SDK Platform Tools，使 `adb` 可用；开启设备 USB 调试。应用必须支持 WebView 调试。以下命令中的 `DEVICE_SERIAL` 和 `SOCKET_NAME` 必须替换为实际值。

```sh
adb devices
adb -s DEVICE_SERIAL shell cat /proc/net/unix
adb -s DEVICE_SERIAL forward tcp:50806 localabstract:SOCKET_NAME
node scripts/adb-evaluate.cjs probes/status.js
node scripts/adb-evaluate.cjs probes/wardrobe.js artifacts/wardrobe.json
```

从 `/proc/net/unix` 查找对应应用的 `webview_devtools_remote` socket，去掉开头的 `@`；不要使用另一应用的 socket。应用重启后需重新核对。先创建 `artifacts` 目录；输出文件已存在时不会覆盖。

端口可通过环境变量 `DOL_CDP_URL` 调整。PowerShell 示例：

```powershell
$env:DOL_CDP_URL = 'http://127.0.0.1:50806'
node scripts/adb-evaluate.cjs probes/shop.js
```

附带探针只读取版本、页面和布局统计，不购买、换装、加载存档或推进剧情。执行器本身会执行你指定的任意 JavaScript，因此只运行检查过的脚本。接口不存在时返回空值，不代表该版本已验证兼容。

## 私有应用数据备份

先在游戏里保存并退出应用，避免文件在读取期间发生变化；本工具不停止应用，不操作存档槽，不恢复数据。

```sh
python scripts/adb-backup-app-data.py --serial DEVICE_SERIAL --label before-test
```

ADB 不在 PATH 时使用 `--adb` 指定路径；其他包名使用 `--package`。需要应用允许 `run-as`，不支持时明确失败，不尝试 root 或绕过限制。输出默认在已忽略的 `backups/` 中，包含真实私有数据，不要上传。TAR 可读性及 SHA256 检查不等于恢复验收。

Backup 始终独立于 Evidence / Support，不默认执行。DoLWorkbench、Mod Center 和 Soft & Wet Runtime 不属于工具包本体。


## Agent task notes

从 5.0 主 Skill 迁入的任务专属执行提示；从对应任务路由按需阅读，不是普通 Debug 的额外前置流程。

Verify the executable environment in the actual command process. If ADB needs `DOL_ADB` and your tool launches a new shell for each call, set it in the same invocation as each CLI command; an earlier shell assignment does not persist. An observation failure before App/CDP metadata is available may be setup failure: check the known tool path/environment and device power/foreground before attributing it to gameplay. Preserve failed observations and budgets; correct an evidenced cause instead of retrying unchanged calls.

If Doctor reports adb unavailable/ENOENT, first verify an existing caller-selected SDK/platform-tools adb executable. Set DOL_ADB to that absolute file path in the current process, check its version, then rerun Doctor to a new output. Do not install tools, change system PATH or guess a different device. An unavailable optional tool is separate from a required ADB prerequisite.
Doctor `complete` does not mean the App is running or its WebView is inspectable: read app-process/webview-socket checks before dependent work. An unavailable check alone does not establish a crash or disabled debugging. Restore live state only when this task's Done needs it; source-only work may already have sufficient proof.

| Mode | Cheapest useful path | Escalation |
| --- | --- | --- |
| quick-inspect | Existing evidence or `doctor`; `evidence --profile capture` and manually inspect its current screen; scoped `snapshot --only dom` / CDP if needed | `evidence` when independent sources are necessary |
| compatibility-diagnose | Scoped DOM contracts of affected versions → `diff` → optional integration in `evidence` | Compare structure with Runtime/Adapter interpretation; missing integration does not prevent generic diagnosis |
| visual-diagnose | Capture affected screen → `diff` with a comparable Golden → DOM/CSS investigation | Check viewport, fonts, platform, game state and optional visual tier before attributing differences to a regression |
| performance-diagnose | `evidence --profile performance` for gfxinfo/meminfo → Chrome Performance if needed | A concrete unresolved scheduling/rendering question can justify Perfetto, separately scoped |
| full-evidence | `evidence` with an explicit DOM scope, short `--logcat-seconds`, optional integration and user reproduction note | Add short `--record-seconds` if motion matters; `--full --sensitive yes` requests system trace and bugreport only for a concrete unresolved problem |
| reproduce | Reviewed JSON `play action` / `play journey`, static `--plan`, then execution on the identified test environment | Stop after uncertain actions; keep checkpoints and cleanup evidence; see [ACTIONS](ACTIONS.md) |
| structure-and-events | CSS snapshot/diff, `audit`, short `audit --mode timeline` or storage metadata only as needed | See [INSPECTORS](INSPECTORS.md); incomplete data cannot prove deletion, pixel occlusion or ownership; Observer instrumentation is explicitly opt-in |
| evidence-review | Offline `diff` / `evidence report`, caller-selected `evidence reference` snapshots | See [EVIDENCE_TOOLS](EVIDENCE_TOOLS.md); report generation does not authorize an upload, and reference selection does not prove business correctness |
| controlled-experiment | Review `play matrix --plan` or scoped `play record` candidates. | [Actions](ACTIONS.md) covers target ownership and cleanup. |
| viewport-and-native | Reviewed `audit --mode viewport --plan` or explicitly selected `evidence --profile layout` | See [VIEWPORT](VIEWPORT.md) and [NATIVE_LAYOUT](NATIVE_LAYOUT.md); metrics require no original override and exclusive ownership; native layout may run/install the existing CLI helper |
| development-loop | Observe implicated source → scoped fix → target-owned build/deploy → same-scene verification | See [WORKSHOP](WORKSHOP.md); retain source/artifact hashes, actual loading proof and before/after evidence; browser fixture proof is not Android deployment |

Perfetto (`evidence --profile performance --deep`) needs a reviewed official recorder selected through DOL_PERFETTO_RECORDER, supported Android, and explicit sensitive capture selection; do not download it automatically. `evidence --profile bugreport` also requires explicit sensitive selection and may leave an Android system copy. Development action/journey commands use reviewed local JSON, --plan and explicit --test-environment yes; see [ACTIONS](ACTIONS.md). Audit real target semantics, stop after failed/uncertain actions, never automatically retry a dispatched action. Never treat this skill as permission to install tools or touch private app data. The private Backup command is separate from Evidence/Support and requires the user's corresponding task scope.


- Live Site First: for a runtime issue, inspect the current device screen, actual WebView via CDP and Android/App via ADB as needed before guessing from source. Android CLI shows annotated device screen/layout; Chrome Inspect/CDP is the core bridge connecting agents to the live WebView, with scoped DOM/CSS, Console/exception and Network metadata, Storage/Performance observations and optional integrations; ADB exposes Android/App system state. Chrome DevTools also supports interactive investigation. Choose the smallest necessary sources and respect collector privacy limits.

- Evidence/record create temporary transport or capture resources; acknowledge their scope. `doctor` checks environment and must not repair it. Original Android CLI layout may install a helper APK; do not silently substitute it for a failed read-only collector.

## 以前版本的验证记录

[7.0 收口](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/CLOSEOUT_7_0.md) · [5.0 收口](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/d85b7e275881b8c78ce66432b4e988511f748655/docs/CLOSEOUT_5_0.md) · [0.3.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/FIRST_BATCH.md)。这些记录只覆盖各自版本运行过的项目。
