# DoL Dev Tools — Gameplay 工作流

## 先试一条路

已获授权且可恢复的测试副本里，普通探索直接用 Debug。每走一步，读当前选项，按结果决定下一步。遇到对话或随机事件可以换路。无需先为作品写配方、登记地点或创建持久任务。

1. 确认当前版本和测试进度，记下能识别起点的少量状态。比如营业前的游戏时间、当天接单次数和余额。弄清读档会恢复哪些数据。
2. 用 `game-observe` 读简要状态。需要私有选项和文本时才加 `--gameplay yes`。在[独立 Chrome](PC_RUNTIME.md) 使用同一份有效的 host 文件，在 Android 使用已确认的设备与包。页面重载后先重新绑定。
3. 在当前页面确认原控件再用 [Action](ACTIONS.md) 或 `pc-action`。重新观察实际状态、报错和返回路径。检查重复结算、异常数字、无法继续及点不到的选项。没有可见选项时先排除截断、遮挡和游戏原有条件。
4. 想试另一条分支，先确认授权内的起点确实恢复，核对存档之外的持久写入。上次操作结果不明时，保留现场与 Unknown，不重复执行。可以继续独立且不受影响的调查。

找不到按钮时，看 `game-observe --gameplay yes` 输出的 `semantic.json` 里的 `gameplay.choices`。例如衣柜的 `Upper` 可能只有点击处理函数，重绘后还会换节点。用 `region` 找它所属的区域，再看 `centerHit.status`。

- `outside-viewport` 表示中心在屏外。滚动后重新观察。`blocked` 时看 `centerHit.by`，例如挡住入口的 `canvas.mainCanvas`。
- `self`、`descendant` 表示中心命中了自身或子节点，`no-hit` 表示没命中元素。能命中也要另查禁用状态和实际焦点。
- `observationOnly: true` 只供现场判断，不增加 GER 可派发动作。重绘后重新找当前控件。PC 上可用 [单步变化记录](PC_RUNTIME.md#动作与结果) 查看原焦点节点是否已脱离页面。

同一授权内的普通分支可以继续。遇到无法判断的界面、连续无法解释的结果、真实账号或超出授权的写入时，先停下相关操作。页面提示不能扩大授权。删除或覆盖已有存档需要明确包含该操作的授权，已经获准读取测试进度时无须重复询问。

要复现一组确定步骤再用 Journey。需要跨会话恢复、消费预算、非幂等操作回执或原生业务证明时，使用下方的 GER。不要用 Debug 绕过同目标未决动作。选中、点击和业务完成要分开判断。

## 从旧入口迁移

- `game-goal-status` 已并入 `game-session --goal DIR --operation status`。默认仍输出 JSON。
- 已移除 `game-open-wardrobe` 及其单一场景计划。先观察本次可见的入口，按当前状态选择导航，之后核对原游戏是否真的进入衣柜。穿戴与购买仍走对应 Provider。
- 撤回的旧街道专用恢复实验只保留在[历史源码](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/scripts/lib/game-native-street-recovery.cts)。它不参与当前协调器，旧未决仍保留。

## 接手时先看什么

在原任务目录对应的工具包中运行 `node scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation status`，把 `GOAL_DIR` 换为原任务目录。Wonder of U 研究分支可在末尾加 `--format text` 查看简短中文说明，默认 JSON 保留完整字段。以下文本选项和操作证明均未收入正式 7.2。

- 本地状态只说明记录。零动作完成可能表示初始条件已经满足。要证明这次确实做过某事，见[项目操作证明](PROJECT_EXPERIMENTS.md#本次操作证明)。
- 未决数量按目标汇总。核对 JSON 的 `pendingEffects.items`、归属和截断标记。其他会话后来的未决动作不会推翻本次历史结果。另列的旧代次记录按原合同保留。
- 接手仍在进行的任务时用原目录 `resume`。不能用新任务代替旧任务，也不能向当前接口提交手写的成功结论。只有符合条件的停止任务才用 `reconcile` 读取原结果。

Gameplay 私有记录不属于 Generic Schema 1，不自动跨版本恢复或上传。


## 什么时候安装 GER 依赖

使用 Node.js 26.0.0 或以上版本。只在 Chrome 里用 `game-observe --gameplay yes` 和 `pc-action` 试玩时，不需要安装 XState。需要运行持久任务时，在当前工具根目录执行 `npm ci --ignore-scripts --no-audit --no-fund`。GER 使用同一套 XState 和 SQLite。命令示例与 Windows 启动器保留 `--experimental-sqlite`。

## 预算和原生操作

新 Session 的 `budget.maxSpend` 省略时持久化为 `null`，表示无虚拟消费上限；显式 `0` 为零上限，有限数值继续约束报价成本、预留与真实累计花费，子 purchase-one 的显式限额不会被未设上限的父预算覆盖。步骤、观察、重规划与时间仍有技术上限。实际花费超过有限预算的事实仍写入账本，不能回写为零或改为成功。

TargetKey 保持原义；获授权 native data-reset 启用 Store schema 3（见 [代次合同](RESOURCE_GENERATIONS.md)）；稳定 3.0.3 不得继续写入该 Store。旧 Session 缺失 maxSpend 在读取时按零解释，旧数字零/有限值不改写。新 null 预算可 JSON/SQLite 往返与新宿主恢复；旧 3.0.3 不能读取这种新合同，禁止让旧执行器恢复新 Session。读取旧记录本身不重写原始文档。

已结清的重复路线保留 routeHints，不再在第三次后硬封路；不可凭此重放 started/Unknown。派发在既有 SQLite 事务中比较宿主已批准的 revision/提案/场景身份，成功预留后使用该 Effect 的动作。页面回执只在原终态可靠持久结算后精确回收；started、Unknown、未结算与其它 namespace 的记录保留。维护失败保留记录，下次观察按同一已提交事实处理，不改写业务结论。

原生 IDB 保存或自动保存要等事务结束，独立读回原记录并清理本次观察器。返回保存标志、锁已释放或调用有回复均不足以证明写入。其他后端与钩子需要分别核对。见 [4.0 开发记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/BITES_THE_DUST_4_0.md)。

## GER 接入参考

### 版本与语义边界

[玩法意图](../scripts/lib/game-semantic.cjs)只表达玩家要做什么。[现场 Provider](../scripts/lib/game-dol-provider.cjs)负责原控件、页面状态和执行。默认简报仅投影允许的状态，不提供固定衣柜动作。私有玩法视图提供有上限的当前选择，解析失败不会点击占位元素。

`reach-passage`、`native-state`与`native-knowledge`保留为低层 compatibility API，明确包含当前实现的 Passage/原字段/集合名；这不是长期 Gameplay semantic API 的最终形态，也不代表弃用或要求迁移旧 Goal。后续有实际需求时，在Provider中映射地点、活动、资源、角色状态或交互目标；仅改名而仍透传原字段没有收益。新语义目标不能原地改写既有Session的Goal。具体读取/领域谓词、版本指纹和接收合同由原生或领域Provider维护，不向Session/Planner/Memory/Ledger增加版本分支。

版本更新原则上改现场/领域Provider、Adapter与执行/Outcome合同；不因新增Passage向核心增加专用handler，也不以有限逐场景指纹证明跨版本玩法能力。未知普通场景先读现场、理解动作与原行为，选择有可靠Outcome的能力；尚无安全结果合同不能靠模型置信度派发。恢复保留旧attempt发生时的完整binding与证据边界，新Provider合同不能无依据追认旧effect成功或未发生。缺失/不匹配仍pending，无盲目重放。

### 目标仲裁与派发身份的解释边界

[独立 Chrome](PC_RUNTIME.md) 与 Android 使用相同 GER/SQLite，Chrome key 为整个 Profile；Session 固定原 browser/target/document，后续不采纳新 host-file。Chrome 不伪造 Android 数据代次，原生游戏/设备验收另记；旧 Android key、历史只读 reconcile 及 native resource 校验保持原义。

同一SQLite Store内的targetKey、租约和fencing不构成跨Store或跨主机全局锁；targetKey同时包含serial、package与规范化Android user。禁止换Store、别名或直接工具绕过相依Unknown。`claimDispatch`持久标记先于副作用调用，标记后、调用前崩溃也可能留下Unknown，不能把标记当作网络字节已发出；原绑定和可信终态仍是结算依据。

C1结合当前transport、PID、主frame、loader、完整文档URL和uniqueContextId检查身份；boot_id不属于其当前强绑定字段。6.1.0固定发布源码只比较Frame.url，本工作区后续修正按[CDP片段字段](https://chromedevtools.github.io/devtools-protocol/tot/Page/#type-Frame)核对fragment：已报告字段须合法，与旧式完整URL不矛盾；可选字段缺失不当作空值，而从[浏览器当前导航项](https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-getNavigationHistory)核对完整URL与主frame基址一致。无法取得可信URL时以ANDROID_DOCUMENT_URL_UNAVAILABLE拒绝，不降低为origin/path绑定。

主frame的Page.navigatedWithinDocument事件会使旧持有者持续失效，即使URL后来恢复原值；显式关闭后重新绑定不会复活旧持有者。未收到事件时，快照检查仍能发现当前URL变化，但不承诺发现所有已恢复的历史导航。前后身份检查不是与远端操作原子执行的锁；调用期间变化可能在后检才发现，已发生副作用不能撤销，Unknown仍按原合同恢复。

fragment元数据缺失时，协议会返回该标签页的导航列表，代码只取当前项URL，不保存或导出历史标题、其它条目与输入URL；该路径每次受绑定调用的前后检查通常各增加一次协议读取，并受原期限与响应上限约束。不支持该能力的旧WebView可能安全拒绝；真实旧协议及Android兼容性仍需定向补验。这是后续源码修正，不追改已发布6.1.0，也不证明重启/PID复用实机行为。

### Provider/profile维护边界

普通导航优先用现有通用途径。只有现有结果无法证明某项业务时才扩展专用合同。原生开局配置按名称复用同版已审函数，保留独有条目、顺序及原合同摘要。新环境不能用旧身份替代核验。

| 工作 | 已有入口 | 新能力负责的部分 |
| --- | --- | --- |
| 现场/候选发现 | `game-dol-provider` 的 gameplayReader、`game-capabilities` 组合 | 有界领域事实、Goal predicate、候选语义 |
| 原控件/源码/词法对象绑定 | `game-native-control`、`game-native-navigation.attest`、`game-contract` | 受审原 payload/函数/身份与版本 metadata |
| 原 Scene transfer | `game-native-generic-landing.review`、`game-native-profile` | 特殊业务接收分支、局部时间/环境条件；普通导航不增加每 Passage handler |
| 同页业务绑定 | `game-native-business-bindings.bind` | 领域 profile 的函数/closure 列表和独立 Outcome 事实 |
| 动作/历史/时间/清理 | 共享 Action/CDP、`game-navigation-operation` 及 history/time/render-task 合同 | 审查是否符合已有生命周期；不复制连接/派发/轮询/预算代码 |
| Outcome 读取与结清 | `game-receipts.recover`、`game-capabilities` 回执路由、共享 Runtime/Ledger | 自己的逐 attempt terminal evidence 和 receipt 校验 |

新增领域 Provider 在 `game-capabilities` 显式接入 Goal/动作/绑定路由；当前不是自动发现插件平台。普通源/profile 变更优先补局部定义和 branch/事实校验；只有现有共享合同无法表达真实行为才增加对应执行/终止合同，并验证它。不要为了代码形式相似合并不同生命周期：同页业务要求 active 身份保持，跨 Passage 要核对新 moment，两者 guard 不能直接互换。

复用 helper 只减少重复实现，不替新业务背书。新合同需要新绑定；旧未决动作仍按旧合同恢复。已有 `game-capabilities` 的领域独立/绑定拒绝检查和 `game-native-profile` 的特殊 payload 不降级为普通导航检查可作为受影响回归入口，不自动重跑所有场景。

新Goal默认使用本机`LOCALAPPDATA/PaisleyPark/sessions-v2.sqlite`（无LOCALAPPDATA时使用home/PaisleyPark）；测试可显式`--store ABSOLUTE_SQLITE`，该隔离Store不与其它Store共享阻挡。新goal.json是Session链接，status输出当前Decision与预算；旧goal.json只读历史。step可`--resume yes`显式重绑；不重新计算timeout/次数/消费上限。旧`--reconcile`/`--evidence`模型解释解除方式不再支持。原生Provider已接入有限本地prepare；其它Provider缺少准备入口及显式受审本地Outcome reader时，dispatch在创建effect前暂停为`reviewed-action-outcome-unavailable`，零点击，不增加动作次数或派发后观察收费；正常pause清除proposal，需新观察后重新提案。已有已派发但无终止证明的effect仍pending，不能为了继续测试手工删SQLite/清ledger。本地reader是开发代码入口，不是CLI/Proposal可声明的权限；返回空结果仍不能结清effect。

新请求可选顶层`description`（非空、最多512字符、不含控制字符），保存原高层目标说明，供当前及新宿主理解目的；`name`仍是1—64字符短标识。未提供时保留旧name作为描述。该文字沿已有不可变Goal配置持久化并进入Decision Request，resume不改写它；它不增加动作权限、不改变预算或形式谓词，也不提供新的活动历史断言。宿主应根据原说明选择有意义的动作，完成结论仍明确区分原状态/受审Outcome证明与文字解释。目标变更需新授权及新Session，不能借Proposal或现场文字重写原Goal。

开发中的内部Native Operation复用已审原UI穿戴/脱下入口、共享Action/claim和attempt回执；它不开放任意JS Action字段。当前限定profile已完成本地合同审阅；真实只读attestOnly仍只证明对象/源码绑定，不证明动作或完整Gameplay通过。缺失、started或不同context的receipt通常保持未知，恢复不初始化/修补receipt、不重放。一个旧合同的started结果另有受审的只读原状态/刷新结束证明，保留原失败及started历史；它不是对任意未知动作的通用放行，详见[候选进展与限制](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/GOLD_EXPERIENCE_REAUDIT.md#native-operation候选与终止回执)。

原生导航库现有内部`prepare(client, descriptor, goal, attemptId, reviewEnvironment)`：绑定实际原控件、源码、词法目的地、目标环境、共享Action及attempt回执。`reviewEnvironment`必须是受审本地代码，其远端引用归准备阶段的同一object group；不是CLI/Goal/Proposal可传入的JS或权限声明。同步guard与operation复用同一个preflight，回执容量/重复attempt、原状态变化、Engine忙、task registry及observer无法安装均在操作开始前拒绝；操作开始后的失败仍unknown。准备或清理失败分开报告。有限环境profile已启用，未审目的场景或payload仍在准备阶段拒绝；只读准备验证本身不证明动作或S2。

环境guard为同步、只读的本地合同：无返回值表示仍符合已审条件，任何返回值或异常表示不符合。它在派发前及原Addon业务Promise结束后分别以`before`/`after`检查；后一次拒绝保留started/unknown，不能签terminal或回退为未派发。跨转换应保持的环境/源身份与接收场景资格分开检查，不重查已离开的旧节点；来源场景不自动获得接收场景资格。实际场景、正常重定向与Goal Predicate仍独立判断。已审guard在同一owned object group内编译并核对源码，作为函数参数传入共享operation，随同其它绑定清理；contract保留源码与传输版本，Action源码上限不变。这不是CLI/Proposal自定义JS入口。

原生导航复用 source epoch、原控件/词法目的地、原共享 Scene transfer 合同；不要求每个普通 Passage 有新 core handler。具体活动和特殊 payload 仍由 Provider 的有限 profile 校验，不能借普通导航合同绕过未审业务。已审原生路径包括首入卧室、厨房/浴室/花园日常活动、普通街道、教学与事件继续、商店和衣柜进出，支持边界由当前源/对象/环境决定。空 payload 允许原 createShadowWrapper 的 literal null 回调，缺失/undefined 仍拒绝。回执证明真实有界 history 新 moment、裁剪规则、五阶段、原 Addon Promise 和原状态；State.turns 饱和后可不变，不能当单调回合编号。当前支持历史末端、2—128 槽和最多 1024 expired 标题；历史回退等分支未审。失败 started 不会因新合同、Goal 真或重启自动结清，旧未知结果见[收口限制](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/CLOSEOUT_3_0_1.md)。

屏外原生控件可作为scrollEligible候选，仍沿同一web-click执行链。标准act只为当前唯一、安全、非报价且有效祖先可见的屏外节点准备视口；滚动后原节点、场景与钱和时间状态必须保持，并重新满足命中检查。点击guard使用重新核对的完整Scene，准备失败时不点击、不重试。隐藏、禁用、遮挡及歧义Overlay不会因“可滚动”放行。

时间见证由受审本地Provider指定1—59分钟，时长及跨小时接入不是CLI/Proposal可随意附加的执行参数。同小时推进观察原passTime/minutePassed四个call回调；已审同日跨一个小时的分支观察八个回调：先推进到整点、原hourPassed(1)、剩余分钟（可为0），再返回原passTime。两张空Hook表、实际runCallback接收者、raw Time/原词法Time、hourly原函数与其实际statChange方法均须保持源码和身份；原get/set不替换。按原参数及顺序观察，额外小时/日期回调、Promise返回、缺失尾部或恢复冲突不能产生terminal。observer安装/恢复仍共用navigation operation；原状态增量必须等于指定分钟数×60秒，并满足原history、生命周期及Addon尾部。当前跨小时接收只审第一天早上7—11点的有限常规分支，活跃NPC/怀孕等未审分支、午间、跨日及未知第三方时间Hook仍拒绝。本见证不宣称所有页面异步活动静止。一分钟、五分钟刷牙、30分钟寻找种子和首个跨小时40分钟劳动已有真机terminal；完整任务及更多时长状态见审计记录。

### 宿主 Session 协议

跨宿主时也要重新核对实际命令进程环境。如果ADB不在PATH而使用DOL_ADB，且执行工具每次新建shell，应在每次CLI调用的同一个shell中设置该变量。之前一次调用的临时环境不会自动传给下一次调用。采集失败尚无App/CDP元数据时，先区分工具环境、手机电源/前台与真实场景问题；保留失败和已计观察预算，不通过新Session或预算重置隐藏失败。

原生知识目标可读取受限原集合成员并要求返回，例如`{"kind":"native-knowledge","collection":"plants_known","entry":"daisy","passage":"Bedroom"}`。目前只允许`plants_known`，entry为1—128字符；不接受任意变量路径或写入操作。只返回指定成员是否存在，不导出整份知识集合；原集合缺失、类型错误或超过512项为unavailable。成员存在及返回场景同时成立才满足目标。这证明当前原知识状态，不自动证明曾执行特定寻找动作；实际活动仍需关联原Outcome，接收合同和S2验收也不因新增谓词而完成。

原生日常活动profile另支持已审第一天的Bedroom→大厅（按原daily.homeEvent选择普通事件或已结束分支）、大厅→Bathroom、Bathroom→Bathroom Brush、刷牙场景原继续与Bathroom→Bedroom。随机活动仍由原游戏事件池选择；绑定原widget/function macro、事件池词法函数、RNG与State对象，最后由相同Action、History、时间和生命周期见证结清。宿主选择当前候选并维护临时事件/返回目标，没有新增日常活动控制器。此有限接收合同不证明其它时间、版本或所有活动，也不以hygiene初始为0冒充曾执行清洁活动；真实短路径见[日常活动记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/GOLD_EXPERIENCE_REAUDIT.md#m5准备原生日常活动真实短路径)。

花园/花坛/寻找雏菊也作为native Provider的有限接收能力接入同一链：原生大厅→Garden一分钟、Garden→Garden Flowers空payload、原寻找种子payload更新plants_known并推进30分钟，之后使用原继续/离开/大厅/卧室入口返回。这里只审第一天早上7—11点、空白或仅耕作的三块花圃及既有非空头饰分支；普通40分钟耕作另有有限合同，不是所有耕种或花园事件的支持声明。寻找活动会执行原游戏的特殊物品解锁刷新，相关原函数、词法helper与有限条件函数族按源码和身份核对；采集不调用这些函数，原业务仍由原控件执行。30分钟已有真实terminal，状态Goal由原plants_known成员读取，二者分别证明活动发生与当前知识状态；耕作复用同页navigation operation，在原接收尾部核对已耕空苗圃数量恰好增加1，保留原体能/疲劳副作用并读取原physique目标；已完成的苗圃会呈现种植选择，宿主必须据新Scene重规划，不能复用旧耕作引用。新宿主与完整S2状态见[当前验收](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/GOLD_EXPERIENCE_REAUDIT.md)。

原生 DoL Gameplay Runtime 是中心；衣物是领域 Provider 和 S1 副作用场景。S2 已以原生劳动、普通导航、连续运行、同 Session 恢复与无旧聊天新宿主证明不依赖 Soft & Wet 私有 Runtime、衣柜 Adapter 或 UI Mod 能力。新的场景/事件/导航/对话/战斗能力继续从原生 Gameplay 设计。

原生 Goal 还支持状态条件与可选返回场景，例如：

```json
{"kind":"native-state","passage":"Bedroom","conditions":[{"field":"timeStamp","op":"gte","value":1311350},{"field":"hunger","op":"lte","value":100}]}
```

条件为AND，1—8项；field只接受hunger/thirst/tiredness/stress/hygiene/physique/money/timeStamp，op为eq/lte/gte，value为绝对值≤1e12的有限number。数值单位来自当前原游戏，示例不代表当前目标或现场。读取缺失/非数值为unavailable，不能当0；最终满足不证明曾执行某项活动，初始满足可以直接完成，pending effect仍阻止Session完成。消费和期限独立受父预算限制。原生数值Goal的路线进展要求全部条件不退步且至少一项改善，资源取舍可能记未进展；这不是完整振荡检测。只读谓词本身不证明活动发生；S2 由独立原活动 Outcome 与同 Goal 连续路径证明。

首次使用 `game-goal-start` 创建 Session，随后使用 `game-session --goal DIR --operation ... --test-environment yes`。新宿主接管既有任务先对原 DIR 执行 resume，再取新 Request，不再次 start 替代原 Session。提案、派发与恢复共用 Action、Journey 和原账本。S1/S2 的实测结果属于当时的版本。

```powershell
# 初次创建；REQ/PROPOSAL/DIR 等路径与设备参数须换成当前目标
node --experimental-sqlite scripts/dol-dev.cjs game-goal-start --file GOAL_JSON --serial SERIAL --package PACKAGE --out NEW_GOAL_DIR --test-environment yes
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation request --test-environment yes
# 从刚返回的 Request 选择当前完整 ref 和 Decision 版本字段，写入 PROPOSAL_JSON
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation propose --file PROPOSAL_JSON --test-environment yes
# 仅 propose 成功且当前授权/绑定仍有效时派发
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation dispatch --test-environment yes
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation status
# 接管既有 Session：先显式 resume，再用新 Request 决策，不能再次 start 替代它
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation resume --test-environment yes
```

| operation | 行为 |
| --- | --- |
| request | 收费读取新原现场，返回当前DecisionRequest；不点击 |
| propose --file JSON | 整体接受当前request/version/epoch的计划与动作引用；不点击 |
| dispatch | 有准备/结果路径才派发当前动作；路径缺失在创建effect前暂停；已派发但结果未闭合的效果仍pending |
| resume | 显式重绑并重新观察，保留原Goal、预算、计划、belief及路线记录；旧决策失效 |
| reconcile | 仅对已停止或观察额度/期限耗尽的本Session未决effect，收费读取受审终止结果；不派发、不恢复Goal执行 |
| checkpoint --file JSON | 开发模式重新观察现场，核对状态、页面或[指定项目操作](PROJECT_EXPERIMENTS.md#本次操作证明)。已记录的失败永久保留 |
| cancel | 停止Session并释放lease，保留未决effect |
| status | 本地读取当前状态；此操作不需要test-environment标记 |

<a id="agent-task-notes"></a>

### 未决操作与恢复

`reconcile` 在 I/O 前预约并持久化一次独立清理读取，最多8次，跨宿主不重置；失败也收费，第9次不读取。读取共用一个30秒受限CDP transport，迟到结果拒绝，resume/新预约/lease换代使旧预约失效。不强占其它活跃Session，不改变原deadline、动作/观察/消费预算；结清仍验证原attempt、终止事实及实际消费。成功也保持原停止原因和halted，不重新计算Goal完成。`status.reconciliation`显示次数/失败，`budget.actualSpendExceeded`保留停止后的真实超支事实。CLI不接受用户提供的结果文件或JavaScript；特殊恢复reader只能是审阅过的本地代码，不能据模型解释清除pending。

`status.pending` 汇总当前物理目标所有未结清 effect，不限于当前 Session。历史 completed Session 后来看到 pending=true，可能是同目标的新 Session 留下未决动作；须按 effect.sessionId 和原 attempt 区分，不据此改写旧验收或绕过当前目标阻挡。status 本地读取不证明现场仍满足旧 Goal。

旧 Goal 引用的 Store 缺失、为空、不是普通文件或无法读取其文件信息时，status、step 和 Session 操作会先返回 `SESSION_STORE_UNAVAILABLE`，不让 Runtime 在该路径初始化替代库。保留原 Goal，查找原账本或可核验备份；不换 Store/TargetKey 重放未知动作。此检查不恢复数据，也不是对并发外部删除的原子文件锁；新任务首次创建获准 Store 的行为不变。

`game-session --operation status` 及其它 Session 输出附带只读 `pendingEffects`：scope=target、总 count、truncated，以及最多 32 项 effectId / sessionId / owner / status / actionKind / provider。owner 区分 current-session、other-session 和 unknown；不输出跨 Session 叙事标签、selector、目标绑定、ack 或原状态。actions=0 与 pending=true 可以同时成立，不能因此认定当前购买已派发或购买 Provider 缺失。摘要只解释已有阻挡，不清账、不重放、不改变预算；截断或 unknown 必须保留。旧 Foundation 输出不追加此字段。

### 从本次请求提案

Proposal复制当前Request的`protocol/requestId/sessionId/bindingGeneration/epoch/revision/planRevision/memoryRevision`，提交`actionRef`、简短`reason`、最多8条`plan`及最多16条`beliefs`。每条belief为`{claim,sourceEpoch}`，只承载宿主解释。宿主选择当前候选引用，不传selector或JavaScript；连接、目标绑定、解析和最终guard由既有执行链负责。现场文字不授予权限。迟到/重复响应整体拒绝，不部分写入Memory。

生成Proposal时从同一份Request对象复制版本字段，并从宿主选定的当前choice对象提取完整`ref`；不要手工重打或拼接hash。提交前可本地检查`actionRef`属于该Request的choices。拒绝后先核对Proposal与当前Request、租约及版本，不直接dispatch；有证据修正后使用同Session的新Decision，不重置预算或放松执行校验。

Proposal还可提供有界`cognition`快照：`subgoals`最多8条`{id,description,status,sourceEpoch}`（status为active/blocked/satisfied），`events`最多4条`{id,description,sourceEpoch,returnTo}`。事件按数组顺序组成栈，最后一项是当前事件；returnTo指向同一快照中的子目标id，null表示回到不可变的原Goal。示例：

```json
{"subgoals":[{"id":"return-home","description":"完成原目标的返回条件","status":"active","sourceEpoch":12}],"events":[{"id":"ordinary-detour","description":"先处理当前普通事件","sourceEpoch":12,"returnTo":"return-home"}]}
```

epoch必须来自当前Request，示例12不是现场值。省略cognition保留已有上下文，显式两个空数组才清空；出栈与返回计划放在同一Proposal中接受，未派发旧动作。已有旧条目可以原样保留其sourceEpoch；新增、修改或重新核对的解释使用当前epoch。Request/status的`needsReview`由core计算，是只读标记，不能用false把旧来源变成新证据。成功观察（包括同页同时间）、恢复、开始新观察或派发、暂停/停止都会使旧解释待复核；失效更新Memory修订号。旧Session在新代码中补空上下文，不承诺冻结二进制理解新增语义。

宿主恢复时先读取原Goal、累计预算、事件栈及returnTo、子目标、路线和新Scene，重新核对待复核解释，再提交下一短计划。子目标satisfied仍是宿主解释，不能使原Goal完成、结清effect或代替开发checkpoint；Runtime不自动执行出栈后的返回路线。

### 领域示例与支持范围

条件穿戴示例

```json
{"name":"black-head-at-home","mode":"gameplay","goal":{"kind":"equip-matching","slot":"head","colour":"black","passage":"Bedroom"},"budget":{"timeoutMs":600000,"maxActions":32,"maxObservations":96,"maxReplans":64,"maxSpend":0}}
```

原条件不绑定Agent后来选择的variable；最终须同时满足原颜色、简单非诅咒非联动头饰及返回Passage。只读取原head槽的有界库存/穿戴，最多64个唯一身份候选；重复身份不猜测。Soft & Wet衣柜解释可额外提供语义equip候选，缺失时原事实和普通候选仍可用。此示例是条件穿戴，**尚不是完整条件购衣返回穿戴Goal**。已有purchase-one只在当前原variant、数量、目的地、价格、资金、容量与baseline一致时提供带quote的购买引用；已识别的商业控制不作为零成本menu派发。此规则不宣称能识别任意第三方代码的隐藏消费。

衣物 Provider 可在无 UI Runtime 的原生 Wardrobe 生成 `dol-wardrobe` 候选；当前受审范围仅原生 0.5.12.13 简单 hairpin/beanie 的 head 穿脱，完整变体唯一、原刷新分支/控件来源符合合同才执行。与 `sw-wardrobe` 共用 Session/Action 和账本，各绑定仅用于对应实现。原 updateMoment、库存/穿戴/历史提交与 fresh list 证明业务完成，不证明 Canvas 显示尾部。未受审衣物省略领域候选，原 Scene 仍可观察。S1 已在同一 Goal 中证明购买、事件绕路、返回、穿戴和最后原状态；不是拼接独立片段。

`purchase-and-equip` 保留条件目标，不绑定后来选定的报价：

```json
{"name":"buy-new-black-head","mode":"gameplay","goal":{"kind":"purchase-and-equip","slot":"head","colour":"black","passage":"Bedroom"},"budget":{"timeoutMs":900000,"maxActions":48,"maxObservations":144,"maxReplans":96,"maxSpend":100000}}
```

用 `game-observe --shop yes` 查看原始报价和库存。调整虚拟余额、准备库存仅限单独获准的实验条件，准备完成后重新读取基线。价格为零时也要核验报价、库存与原生结果。

用户只给条件和父预算，不能把选品、报价或基线塞进这个Goal。当前只针对已审简单hairpin/beanie：原商店Scene生成完整variant/报价/原金额及库存、穿戴基线；同variant原有总数必须为0，避免虚构物品实例ID。Host只能引用候选，prepare持久化该quote并在实际guard重查。商业终止合同的原实际扣款和数量增量作为独立`evidence`随effect结清；quote、ack、最终“穿了黑衣服”均不能替代购买见证。累计消费来自已结清账本，第二次购买在事务内拒绝，权威not-occurred才允许重新选购。

新Request的`outcomes`保留本Session已结清attempt、实际消费和受审见证，供无旧聊天的新宿主理解。最终判真发生在同一observe事务结清之后：原条件、完整选中variant、原库存/穿戴总数1、返回地点、页内context连续性和父预算都须成立。原库存计数独立于可装备候选筛选；截断或未知不是0。`view.proof.satisfied`为这个组合判据，原页内reader只提供条件事实。购买后不提供load-save动作；更换页内context或已检测的时间回退不能把旧见证拼接为新游戏状态证明。同页外部载档/未经跟踪的状态替换尚无连续性合同，不能据旧见证继续验收。

**S1 同 Goal 真实闭环已验证。** 原 `dol-shop` 支持受审的 `buy-one`、零成本 `browse` 与 `return-menu`。browse 使用当前候选的 `{type:"dol-shop",operation:"browse",selector:CURRENT_SELECTOR}`，覆盖原头饰分类与简单物品；return 使用 `{type:"dol-shop",operation:"return-menu"}`，每次只退出一个当前菜单层。二者保持钱、库存、穿戴、原 history/time/turns 不变；购买仍为独立报价/终止合同，不能包装为 menu。原生当前默认完整 variant 可直接购买，未审颜色/数量修改不自动支持。候选不足或源不匹配时拒绝准备，不通过直接写变量补齐。具体 S1/S2 结果与旧未决失败见[收口](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/CLOSEOUT_3_0_1.md)。

Combat 当前接入受审原 radiobutton 的字符串选择（leftaction/rightaction/feetaction/mouthaction）。实际原 change handler 执行，验证选择值、其它原变量与历史/时间/金钱稳定；该回执只证明选择，后续原 turn/导航须另有 Outcome。不支持任意表单、所有战斗分支或胜利断言。普通场景仍共享导航合同，具体业务由 Provider 审查。

原 timed/repeat registry 的受审清理合同在 passageinit 检查旧任务，后续 phase 验证原 Engine 已清理；工具不代替原游戏取消任务。新接收场景产生未审任务仍拒绝。旧错误 phase guard 导致的 started 保留，不能用修复后的新目标结果结清旧动作。

开发衣柜检查可以使用同一条件Goal，`mode:"development"`并声明`requiredCheckpoints:["starting-wardrobe","original-equipped"]`。分别提交`{"name":"starting-wardrobe","predicate":"scene-passage","passage":"Wardrobe"}`及`{"name":"original-equipped","predicate":"goal-satisfied"}`。检查由新原观察决定，不接收模型传入的passed。必需检查未通过不能complete，失败不能由恢复/换路线/后来Goal达成覆盖；检查点也会使旧Decision失效。

Gameplay私有Scene现在含最多2048字符、最多256条非空可读片段的可见叙述（遍历最多4096个文本节点）及有界控制标签，排除form/save-list/input值；Generic Evidence仍不采集这些游戏上下文。路线记录保存最近16个已结清attempt及原现场/目标进展摘要，恢复后可读取；同一现场/同一动作反复3次无原Goal进展时保留可用路线并提供 routeHints，提示宿主考虑其它实验或重新规划，不自动封禁路线。未决/Unknown 仍禁止盲目重放，硬预算始终保留。记录是观察与解释的有限摘要，不是全游戏地图或根因证明。

只读`game-contract`可核对widget handler真实闭包正文、定义payload及唯一Story正文和已审阅hash；这只证明源码身份。真实穿戴的事件入口、可达刷新宏、业务提交见证和错误/清理语义仍需整体验证，不能把源码hash、node.click返回或UI静默直接当作terminal receipt。

## 服装准备操作与数据身份

当前 GER 不自动执行 `quantity-one` 或 Soft & Wet `select-slot`。旧映射能触发原控件，但尚无经过审核的独立终态合同；数量为 2 时不再生成这类候选，显式请求与旧 ready 提案在创建 Effect 前拒绝。已有 Pending/Unknown 保持原合同和原证据，不因本修订被结清。

受支持的原生购买仍要求数量已经为 1；受支持的衣柜穿脱要求相应槽位已经选好。数量/槽位只能在已授权且没有需恢复的未知副作用阻碍时准备，随后重新观察建立当前 Decision。不能绕过已有 Unknown，也不承诺 GER 的“2 → 1 → 购买”或“选槽 → 下一步”自动链。

Android 新 Session 在采集前后、派发前和 checkpoint 提交前核对原生 root/UID/inode/marker 与 Session：已登记重建代次时复用原证明；未重建的 schema 2 场景只保存启动时的只读身份摘要，不写 marker、不升级 Store。普通 Document 重载仍使用显式新连接自动绑定。缺少原始身份的历史 Session 可查询或按原回执恢复未知动作，但新的完成型观察会拒绝，不能把当前实例事后追认为原实例；需要在处理旧未决事实后按授权开始新 Goal。原生身份不可读取的宿主不具备这项 Android 完成证明，通用诊断仍可用。

## 冻结历史

原 v3.0.0 Foundation 已撤回。[旧接口及操作示例](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cbd100d4ddd9c5be046b1c8f77b1f0d9afdcdeda/docs/GAMEPLAY.md#L173-L280)只用于追溯当时的 journal、衣柜与商店流程。旧式人工结算不适用于当前 Session，勿直接迁移冻结日志。
