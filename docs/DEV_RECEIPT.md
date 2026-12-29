# 工程交付与研发回执

## 从空目录交付，换目录接手

已有项目优先沿用自己的打包、依赖安装和验证入口。没有构建器，且项目文件可以直接作为 ZIP 成员时，在工程根写一份 `ge.json`。只列经审查的相对文件名。示例假定隔离宿主以同源外部脚本加载 `entry.js`。实际 Mod 要按其加载器要求补齐元数据和资源。

```json
{"schemaVersion":1,"files":["entry.js"],"notes":"README.md","scriptMember":"entry.js","scriptPath":"/entry.js"}
```

在 `README.md` 写明作者希望保留的行为、依赖、重建命令、入口、重试方法、已测范围和遗留问题。仅把准备安装的成员放入 `files`。不要收录账号、存档、Profile、本机绑定或运行证据。用 Node 26 和 Python 3，可用 `DOL_PYTHON` 指定解释器。下列命令从项目目录运行，CLI 取 Skill resolver 返回的绝对路径。

```sh
node "$CLI" project pack --file ge.json --out v1
node "$CLI" project verify --from v1
node "$CLI" project pack --file v1/source/ge.json --out rebuilt
node "$CLI" project verify --from v1 --host "$HOST_JSON"
```

- 交付目录含可编辑的 `source/`、安装包 `mod.zip` 和最后写入的 `delivery.json`。只把安装包交给对应加载器。保留旧目录再做下一版。缺少清单的输出视为未完成。检查限定为列出的文件，无法发现漏列的依赖或证明来源可信。手工核对交付目录中的额外文件。
- `verify` 只读核对交付副本与清单。用新目录独立安装。需要核对浏览器实载时，使用 [host start](PC_RUNTIME.md) **首行 JSON 返回的 hostFile**，不拼接路径。只比较当前绑定文档的一个代表脚本。页面未提供可比较映射时保留未知。结果不匹配或未知退出 2，输入无效退出 1。脚本匹配后仍需实际进入功能、操作、检查结果。
- 要继续探索，比较 `verify --host` 与 [`play session`](ACTIONS.md#连续探索) 首行的 `document`，或查询同一任务的历史文档摘要。不同或缺失时先核对页面。`documentSha256` 是原研发回执的内部校验值，不能跨这两个入口比较。
- 对已有编译流程，可在清单加入 `"build":"receipt"`，用 `--recipe` 和 `--receipt` 选择原始单包构建。此时 `files` 列的是交付源码，须包含驱动与配方声明的所有输入。脚本成员、URL 和转换要与构建一致。打包仅复制已核对的 ZIP，不执行驱动。将可移植的重建方法写入说明，在另一台机器上生成本地配方，不带原机器的路径和凭据。多包项目继续使用下方成对构建。
- 只支持普通文件，最多 512 个声明项，单文件 64 MiB、合计 256 MiB，ZIP 不超过 64 MiB，代表脚本不超过 1 MiB。直接打包可比较成员字节。不同压缩器的 ZIP 摘要可能不同。

### 把可复跑的检查交给接手者

如果已有测试，保留项目自己的入口。将检查脚本及其小型合成输入列到 `ge.json` 的 `checks`，例如 `"checks":["checks/verify.mjs","checks/expected.json"]`。最多 32 个，与 `files` 合计不超过 512 个。打包会复制和核对这些文件，在安装包外保留。使用已有编译回执时也要确认构建器本身没有打进测试代码。工具不执行 `checks`。不要在里面保存浏览器绑定、日志、凭据或个人内容。

在 `README.md` 写出安装、正常入口、检查命令和预期现象。让检查脚本接受这次解析出的 CLI、本次 `hostFile` 和新输出目录。不要写死端口、路径或旧引用。核对后审阅脚本，再对原版运行。保留原来的断言，给反馈中新增的现象补一条能区分旧版与修复版的检查。

如果还没有验证脚本，可以从 [check-session.cjs](../examples/workshop/check-session.cjs) 复制一份。先试自带的中性样页，再改顶部 `check` 的操作和断言。下面的 `HTML` 是隔离安装后的页面。项目声明 `"checks":["checks/verify.cjs"]` 后，脚本会随源码复制到 `v1/source`。按页面选一种运行方式。

- 只加载 `/entry.js` 时，`INSTALLED_JS` 指向从本次 ZIP 解出的该文件。只把它放在 HTML 旁边不会自动开放。
- 需要其他路径或多个文件时，`RESOURCES` 指向[资源清单](PC_RUNTIME.md#资源清单)。把每个 URL 映射到实际安装的文件。

```sh
node examples/workshop/check-session.cjs "$CLI" "$CHROME" examples/workshop/panel.html run-sample --viewport 390x844
node v1/source/checks/verify.cjs "$CLI" "$CHROME" "$HTML" run-single --asset "$INSTALLED_JS" --delivery v1
node v1/source/checks/verify.cjs "$CLI" "$CHROME" "$HTML" run-v1 --resources "$RESOURCES" --delivery v1 --viewport 1100x820
node "$CLI" play history --task run-v1/task --summary yes --format text
```

`host start` 提供的文件使用 `Cache-Control: no-store`。如果浏览器读不到缓存的 HTML，先按 `hostFile` 的 `resourceDigest` 核对宿主 `resources.json` 和安装文件摘要。这只能说明服务器提供了哪些字节。再用 `project verify --host` 或下述带 `--delivery` 的点击，核对绑定文档实际执行的代表脚本。

示例每次启动独立 Chrome，从首行取绑定，结束时关闭管道并等自己的两个进程退出。`read(selector)` 返回一次完整读数，`click(label, resultSelector, optionalScope)` 用本次唯一控件点击，核对接收并返回即时读数。结果延迟时可在 `check` 里用 `send({op:'events',waitMs:500})` 后再读。不要为了读数重复点击。可选 `--delivery` 在**每次点击前**核对代表脚本，没有点击时另做 `project verify --host`。脚本末尾的 250 ms 只覆盖这段观察窗口。失败保留本地记录，只有断言和退出都成功才写 `check.json`。新一轮另选目录，不分发运行目录。

```sh
# 修改一份可编辑副本，保持 v1 原样
node "$CLI" project pack --file editable/ge.json --out v2 --previous v1
node "$CLI" project verify --from v2 --previous v1
```

把当前交付和原版分开命名。`--from` 指向当前交付物。核对成功后，`entry`、`notes`、`checks` 和 `install` 都相对这个目录。可选的 `--previous` 记录回退副本的安装包与声明输入摘要，不存旧机器路径，也不替你安装或回滚。接手时省略旧目录则 `previous.status` 为 `not-checked`。指定后，已声明且两份摘要都匹配才是 `matched`，选错或未声明退出 2，旧副本损坏或缺失退出 1。没有声明旧版的首版工程仍可单独核对。

## 现有工程的构建与部署

Gold Experience 在随包提供的 `scripts/dol-dev.cjs` 中提供 `project`。用于在本地负责源码、制品和独立 Chrome 的开发者或 Codex，将构建、派发、实载和行为留在同一个回执目录。

```sh
node scripts/dol-dev.cjs --help
node scripts/dol-dev.cjs project --help
```

使用已审阅的本地配方、Node 26 和 Git。构建时需要 Python 3 读取 ZIP 成员，接手时用 Node 直接核对整包 SHA-256。配方会执行本地 Node 驱动，请先审阅源码和参数。文件参数使用绝对路径，在回执目录内可写 `--receipt .`。

## 保存后自动重建

只改样式或图片时，用 [`inject --watch`](PREVIEW.md#边改边看)留在原页面预览。改 JS、Twee 等需要项目构建的输入时，可以在独立 Chrome 中用 `project live`。先确认页面和构建驱动适合重复运行，使用专用测试数据。需要登录或连接真实后端的项目先核对这些数据通路。浏览器会加载项目代码，探针也能执行 JavaScript。

```sh
node scripts/dol-dev.cjs project live --recipe "$PLAN" --chrome "$CHROME" --port 18769 --mode visible --test-environment yes --probe "$PROBE" --expect "$EXPECT" --out "$NEW_DIR" --watch 300
```

选一个空闲端口。路径填绝对路径，输出目录须全新。省略 `--watch` 只核验一轮。提供 1 到 3600 秒时，首轮通过后开始计时。以下[配方](#配方)片段适用于构建驱动以一个目录为参数的项目。

```json
{
  "schemaVersion": 1,
  "root": "/project",
  "driver": "/project/build-for-preview.cjs",
  "args": ["@out"],
  "inputs": ["src/entry.js", "src/menu.twee"],
  "python": "python3",
  "artifact": "@out/mod.zip",
  "scriptMember": "entry.js",
  "scriptPath": "/entry.js",
  "transformation": "utf8"
}
```

- `@out` 由工具为每轮创建。它和 `@out/文件名` 只作为完整参数展开。驱动仍由项目提供，沿用自己的编译器，将源文件编译成 ZIP 和可独立打开的测试页面。驱动向 stdout 输出实际使用的输入列表，格式见下文。
- 每轮生成 `index.html`、`mod.zip`、`entry.js` 和 [`resources.json`](PC_RUNTIME.md)。资源清单里将 `/entry.js` 指向本轮输出目录里的绝对文件名，页面用同一个 URL 载入脚本。仅映射本轮的普通文件。每个 ZIP 选一个外部 `.js`，对应文件的字节须与选定 ZIP 成员相同。内联脚本或自定义安装流程仍用单步回执。
- 收到 `LIVE_RESOURCE_INVALID` 时，先核对本轮输出。`@out/index.html` 指向构建后的首页，`resources[0].file` 指向 `resources.json` 中第一项的文件路径。修正构建或映射后用新目录再运行。
- `--probe` 是只读表达式文件，例如 `document.querySelector("#status")?.textContent === "Ready"`。`--expect` 写 JSON 值，例如 `true`。选择有意义、可重复核对的结果。页面若异步初始化，让探针在有限时间内等待明确状态，命令不会自动重试失败的行为。
- 只监听 `inputs` 声明的文件。保存触发后复读内容，合并短时间内的多次写入。修改驱动、配方、探针或期望值后，核对改动并开新会话。构建、回执和 Chrome 输出均应排除在输入之外。

终端每轮通过时输出一行 JSON。`round-0001/verified.json` 分开记录源码、整包摘要、浏览器实际加载的代表脚本与探针结果。`host` 和 `receipt` 相对于本次 `--out`。在下一次保存前可用当轮的 `host` 做页面检查。实载核对只覆盖所选脚本，完整 ZIP 安装和未选资源另验。

源码变化时，工具核对旧文档后关闭自有 Chrome，用同一专用 Profile、端口和新资源快照重新启动。内存进度会丢失，持久数据可能保留。需要独立复验时另开新目录。页面自行重载、失联、构建失败、脚本不符或行为未达预期都会停止，保留原记录。查看 `session.json` 的轮次、停止原因和清理状态，再查相应 `receipt`。结束时仅关闭本次浏览器和本地服务。进程意外中断时先核对现场，保留起动意图和原目录。

## 从一个目录接手

交班方在构建完成后执行一次以下命令，将原配方、原 Chrome 记录、已审查的只读探针和预期 JSON 封存到回执。需要保留旧版单包 URL 映射时可加 `--script-path`。操作可以在派发前完成。文件副本含本机路径和浏览器身份，仅在可信本地工作区保存。

```sh
node "$CLI" project prepare-handoff --receipt "$DIR" --recipe "$RECIPE" --host "$HOST" --probe "$PROBE" --expect "$EXPECTED"
```

旧回执的 `start.argv` 仅记录创建时的工具，勿照抄已退役的命令名。保留原文件，使用下方 `project resume` 读取。接班方先看回执目录中 `handoff.json` 的 `start`，其中有本次构建所用 CLI 的本机路径和参数。交接研究工作树时，注明其分支、提交和项目 resolver。从实际工具根目录运行 `node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs`，核对返回的 root、cli 和封存入口。同版本的不同目录可能有不同内容。如果解析失败，记录实际调用的 resolver 路径，先确认交接指定的是哪一份。定位后进入回执目录执行以下命令。

```sh
node "$CLI" project resume --receipt . --format text
```

将 `$CLI` 设为上一步核对过的入口。已有脚本和 Agent 省略 `--format text` 即可继续读取 JSON。两种输出只观察原目标，不执行封存探针。只想看历史记录、不连接浏览器时，用 `status`。

| 接手时看到什么 | 如何继续 |
| --- | --- |
| `current.source` 为 `needs-rebuild` | 看 `sourceIdentity` 中构建时和现在的输入摘要、驱动是否变化。即便 Git HEAD 相同，也可能需要重建。 |
| `current.archives` 为 `mismatch` 或 `unknown` | 按 `files` 中的角色核对原配方指向的 ZIP。摘要不同为失配，文件丢失、过大或无法读取为未知。保留原回执，核对原件或另建候选。 |
| `current.load` 为 `matched` | `scripts` 对照选定脚本转换后的文本与 CDP 读回的文本。`binding` 是本次检查使用的目标与文档摘要。脚本匹配不证明整个 ZIP 都已加载。 |
| `script-unobserved` | 当前没有观察到指定脚本。核对原文档和脚本映射，不直接推断部署失败。 |
| `history.behavior` 为 `passed` | 这是原来的行为记录。查看顶层 `next`，不要把 `history.next` 当成当前指令。若 `history.deployment` 仍为 `unknown`，保留原状态，不重发部署。 |

以顶层 `reason`、`hint` 和可选的 `argv` 确定下一步。先处理未决目标、文档和实载问题。确认脚本后，若本地 ZIP 无法匹配，`inspect-local-archives` 提示核对原包，不能把历史通过归给替换包。旧回执未封存时可继续使用下表的单步入口。

`continue --receipt . --step rebind` 需要原浏览器、Tab 与完整 URL 均相符，并独占记录新文档绑定。已确认的实载或派发回执锁定文档，替换文档需要单独核验。`check-load` 记录当前实载；`check-behavior` 在收到授权后执行封存的本地探针并留下`snapshot --only page` 证据，也可通过 `--evidence ABS_DIR` 核对已有的 `play action` 或 `snapshot --only page` 证据。行为需要操作时，先完成已授权的项目操作。每次继续前都会重新检查现场。构建、部署、刷新及交互仍由项目显式执行。来自未知来源的探针、驱动和回执应先审阅。

`resume` 返回诊断时退出 0，通过与否应读取 JSON；输入损坏或命令失败退出 1。曾通过的行为保持历史身份。成功采集的本地 Evidence 可通过 `history.localEvidence` 打开。一次新采证失败后可在回执的 `evidence-*` 目录查看现场；未决部署继续保留。

## 单步核对已有任务

| 问题 | 命令 | 如何解读 |
| --- | --- | --- |
| 上一次走到哪里 | `status --receipt DIR` | `load`、`behavior` 和 `next` 来自这份回执的历史证明 |
| 当前源码是否仍对应这份构建 | `verify-source --receipt DIR --recipe ORIGINAL_RECIPE` | 比对声明的构建输入字节与驱动。无须启动浏览器 |
| 原目标是否还在运行该构建的脚本 | `verify-current --receipt DIR --recipe ORIGINAL_RECIPE --host PC_HOST` | 分别给出 `source`、`archives` 和 `currentLoad`。三项全部匹配才退出 0，任一失配或无法核对退出 2 |
| 新制品是否需要派发 | `deploy-begin --receipt DIR --recipe RECIPE --host PC_HOST` | 源码和制品须可核对。已实载匹配时可直接验证行为，否则在已知不匹配时保留一次派发意图 |

两个 `verify` 命令是只读操作。退出码 0 为匹配，2 为需要重建、失配或无法完成对照，先读 JSON 再决定下一步。命令错误退出 1。若回执是旧研究格式且没有可核对的原配方摘要，历史记录仍可读，明确比较时返回 `unknown`。

`source: needs-rebuild` 可以与 `currentLoad: matched`、`behavior: passed` 同时出现。它表示当前源码和那次构建的输入字节不同，旧制品还在运行，历史行为仍通过。此时为新候选建立新回执；旧回执、旧文档及正在运行的制品照原样保留。HEAD 和 dirty 标记仅作来源信息，未纳入输入清单的 README、说明或 Evidence 不影响比较。配方不一致、输入缺失或无法安全读取时，源码结果为 `unknown`。

人工复核时，从原配方的 `root` 取构建输入仓库，执行 `git -C "$SOURCE_ROOT" rev-parse HEAD`，对照 `build.json` 中的 `inputs.head` 和输入字节摘要。工具仓库、回执目录与构建输入可能位于不同 Git 根。`verify-source` 只检查声明的构建输入和驱动，不要求 ZIP 仍在磁盘上。成对构建的 `artifactSha256` 是组合摘要，单个 ZIP 请看 `archives.files`。

### 构建、派发与验证

1. 用 `build --receipt NEW_DIR --recipe LOCAL_JSON` 创建新回执。构建前后各读取一次输入字节，构建器报告使用范围，并验证每个新 ZIP 的成员与摘要。失败记录阻止后续派发。
2. 用 `verify-current` 先看现场，再用 `deploy-begin` 记录决策。只有明确已知不匹配且输入仍匹配时才会留下派发意图。实际部署由目标项目自己的已授权入口完成，一次派发后按现场判断。
3. 如果派发确认无法取得，先读原回执并观察原 Profile、浏览器和 Tab。显式 `host bind` 新文档后用 `check-load --receipt DIR --host FRESH_PC_HOST` 核对实载。如果工具明确确认派发和新绑定，可以先用 `deploy-ack --receipt DIR --host FRESH_PC_HOST`。派发为 `unknown` 时，后续实载与行为可以独立得到证明，同一回执的未决状态不会触发重发。
4. 用现有 `snapshot --only page` 或获准的 `play action` 在已验证文档生成新 Evidence，使用 `check-behavior --receipt DIR --host FRESH_PC_HOST --evidence NEW_EVIDENCE --probe PROBE_JS --expect EXPECTED_JSON` 核对。回执检查采集文档、时间、探针和观察结果摘要，行为结论来自实际观测。

手工接续未封存的旧回执，需要原配方、原绑定和验收探针。对需要支持脚本 URL 未写入配方的旧单包，`verify-current`、`deploy-begin` 和 `check-load` 可接收 `--script-path /release.js`。作用域限于原来核对的同源映射。

## 配方

单 ZIP 使用 `schemaVersion: 1`。字段包括项目 Git 根目录 `root`、Node 入口 `driver`、`args`、构建相关的项目内相对路径列表 `inputs`、`python`、新输出 `artifact`、ZIP 成员 `scriptMember`、同源 `scriptPath` 和文本 `transformation`。建议为新配方在构建时封存 `scriptPath`。

成对 ZIP 使用 `schemaVersion: 2`，共享项为 `root`、`driver`、`args`、`inputs` 与 `python`。每个 `artifacts` 元素填写 `role`、`artifact`、`scriptMember`、`scriptPath` 和 `transformation`。角色、输出与映射各自唯一。两份 ZIP 都要校验成功才会记录构建通过。需要各自保存 ZIP 全字节摘要、所有成员摘要与选定成员的文本摘要。

驱动在 `root` 下执行，stdout 返回 `{"inputs":["src/entry.js"]}`，所报路径必须在配方声明范围内。适合在驱动提供实际构建图的项目中直接使用它；基于保守的构建输入清单时，记录该清单的覆盖边界。对生成器加入新输入、改工具配置或改变依赖版本，先审查新配方再建立新回执。当前对照以可重复读取的本地源码、配方、驱动和项目选择的锁文件为依据。

转换支持 `utf8`、`utf8-strip-bom`、`utf8-inline-html`。后者只适用于已确认以同一方式转义结束标签的内联转换。浏览器端从绑定文档的上下文取得脚本文本和可比哈希。它能证明各角色的代表性脚本，完整 ZIP 的安装身份以及样式、注入阶段、初始化顺序和业务效果仍需各自的证据。界面行为验证沿用原 Evidence 合同。

详见 [PC 运行时](PC_RUNTIME.md)和[研发流程](DEVELOPMENT_FLOW.md)。
