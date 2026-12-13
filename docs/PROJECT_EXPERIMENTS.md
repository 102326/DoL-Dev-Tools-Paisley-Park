# GER 项目实验 Recipe

4.0 开发线在现有 `game-goal-start` / `game-session` 中提供 `project-experiment`。复用同一个 Runtime、预算、事务预留、Action、Document 绑定和 Effect Ledger，不启动第二套执行器或长期服务。当前通用 Goal 完成判据复用原生 `reach-passage` / `native-state` / `native-knowledge`；项目准备动作和原生导航可共同参与，但只能选择本轮范围授权的 intent。

## 范围与真实目标

Scope 是宿主把已经获得的用户授权落实为工作区、设备、App、user、签名摘要、数据域和操作类别。它不替用户产生授权，也不能由页面、Recipe 返回值或模型叙事自行扩大。修改 Scope 要对应真实任务授权；不要让用户为范围内每个脚本迭代再次审批。Recipe 是审查过的本地 CJS 代码，拥有 Node 权限；工作区路径检查限制入口，**不是文件/网络权限沙箱**。

执行前核对 device/package/user，以及当前 Android PackageSignatures 的签名 hash。`signingHash` 是系统报告的身份摘要，不是证书 SHA256；Case 应另保留实际 APK 和证书 SHA256，并在部署更换制品后重新核对。不要将摘要匹配宣称为密码学身份认证。PID/Document 重建要求显式新绑定，同一授权范围继续使用；Scope 不取消旧 Pending/Unknown，也不构成新数据代次。

## Recipe 与请求

模块只导出 `schemaVersion: 1` 和最多 16 个 `operations`。每项提供 `id`、`label`、`intent` 和四个自包含页面函数。结构校验覆盖全部导出；观察前按已有 Scope 过滤操作，选择与执行再次核对具体 intent。只授予 `save` 时可直接使用原保存/读取/删除 Recipe，不需要同时授权其它功能或复制单功能模块：

| 函数 | 合同 |
| --- | --- |
| `read(inputs)` | 读取真实前/后态；返回有界 JSON 对象，覆盖副作用、价格及必要身份条件，不读取无关私人数据、不写入游戏。 |
| `quote(before, inputs)` | 返回真实非负整数报价。状态准备本身可以为零；购物不能把原价改成零，真实免费交易仍是购物。报价在派发前重查。 |
| `execute(inputs)` | 执行获准动作；需要等待的工作必须包含在返回 Promise 中。同步返回或 Promise resolve 只是执行确认，不是业务成功。 |
| `outcome(before, after, inputs)` | 独立读取后态后返回 `{occurred: true, spent: 实际花费}` 才生成 terminal；不根据 execute 的返回值下结论。无法证明时保留 started/Unknown。 |

函数在当前绑定页面执行，不支持 Node 闭包或模块外页面函数的未验证假设。异步执行要明确等待业务结束；未等待的后台工作不能宣称 remoteClosed。源码身份包含文件 SHA256 和实际函数内容摘要；既有未决动作继续使用原 binding/receipt，不能用修改后的 Recipe 追认旧动作。只读恢复不调用 execute，不用新源码修复缺失回执。

[项目状态准备示例](recipes/project-state.cjs) 只改获准测试进度中的虚拟货币。它记录为 preparation、花费为零，不伪造购买、库存或既有 Outcome。示例尚未在本轮真实游戏中执行。

```json
{
  "name": "case-prepare-currency",
  "mode": "development",
  "goal": {
    "kind": "project-experiment",
    "recipe": "ABSOLUTE_REVIEWED_WORKSPACE/docs/recipes/project-state.cjs",
    "inputs": { "amount": 10000 },
    "scope": {
      "workspace": "ABSOLUTE_REVIEWED_WORKSPACE",
      "serial": "SELECTED_DEVICE",
      "package": "SELECTED.APP.PACKAGE",
      "userId": "0",
      "signingHash": "OBSERVED_PACKAGE_SIGNING_HASH",
      "intents": ["experiment"],
      "dataDomain": "app-user-data"
    },
    "predicate": {
      "kind": "native-state",
      "conditions": [{ "field": "money", "op": "eq", "value": 10000 }]
    }
  },
  "budget": { "timeoutMs": 60000, "maxActions": 8, "maxObservations": 20 }
}
```

这些是待替换的明确占位符，不能直接运行；先落实真实授权、当前目标和审查后的 Recipe。省略 maxSpend 表示不设消费上限；显式零只允许真实零成本候选。实际花费仍持久记录。已有同目标 Unknown 必须按原合同处理，不换库或改 TargetKey 解锁。

按[运行前提](SKILL_INSTALL.md#运行前提)安装锁定依赖；直接 Node 入口显式启用 SQLite，Windows launcher 已包含该参数。

```powershell
node --experimental-sqlite scripts/dol-dev.cjs game-goal-start --file reviewed-request.json --serial SELECTED_DEVICE --package SELECTED.APP.PACKAGE --out NEW_GOAL_DIR --test-environment yes
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal NEW_GOAL_DIR --operation request --test-environment yes
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal NEW_GOAL_DIR --operation propose --file current-decision.json --test-environment yes
node --experimental-sqlite scripts/dol-dev.cjs game-session --goal NEW_GOAL_DIR --operation dispatch --test-environment yes
```

使用当前 Request 的完整 Decision envelope 和 actionRef。改动源码后先重新观察，不用旧 ref 执行新函数。传输 acknowledgement、已观察副作用、当前 Goal predicate 分开显示；Goal 为真而 effect 未知仍不能完成。正常脚本结清但 Goal 尚未满足，可继续重规划。

## 当前验证边界

Windows Node/替身 Android-CDP 的 CLI request → propose → dispatch → receipt → 原生 Predicate 已验证；源码迭代、错目标/签名、未证明结果、显式零预算与有花费的结清均有回归。真实 Android DoL 0.5.12.13 IDB 保存/覆盖/加载/删除及独立货币准备已通过代表性 GER CLI 验证，使用原 Store 和可核验的原生数据代次；失败的旧保存仍 Unknown。宣告某项 intent 不等于所有对应游戏 API 已有可靠合同；加载/重建导致 Document 丢失时，缺失旧 terminal 保持 Unknown。详见 [4.0 进度](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/BITES_THE_DUST_4_0.md)。


## Native save experiment Recipe

`docs/recipes/dol-save-state.cjs` is a reviewed DoL 0.5.12.13 IndexedDB Recipe, not a generic browser storage API. Inputs record the observed game version, native API/callback source digest, native slot index (0 is autosave, 1..8 are numbered slots), distinct trial metadata and `operation: save|load|delete`. Use the existing scoped GER request/propose/dispatch flow. Do not use Save.autosave.save's boolean return as transaction proof: its IDB branch launches an asynchronous write and returns immediately. The Recipe captures the actual native method/receiver, checks source and callback identity at the asynchronous digest boundary, awaits the native Promise and independently rereads original slot data/metadata and current player state. It does not disable autosave or infer backup recoverability.

A Recipe quote may return `null` to omit a currently unavailable operation; numeric 0 still means a reviewed zero-cost operation. This does not change the meaning of an unset spending budget. An operation that intentionally replaces the native passage root may declare `sceneTransition: "passage"`; it uses `project-recipe-v2` and must prove a fresh connected original root agreeing with SugarCube after the operation. Ordinary Recipes remain v1 and reject root replacement. Namespace/Document replacement never silently qualifies: an old client still refuses a new document and a missing old terminal stays Unknown. Stored v1 receipts keep v1 validation.

Save Outcome requires a real changed record or new stored trial metadata, native saved money/time/passage matching the separately observed original marshal-for-save projection, and unchanged current state projection. Native archive history and current display variables are separate facts; their time fields can differ in transitional scenes. The Recipe decodes native delta records with the pinned original decoder, and pins marshal-for-save separately; it does not pretend an archive time equals the displayed time. Delete requires observed presence followed by native absence. Load requires unchanged stored data and current native money/time/passage matching that stored snapshot. These are representative projections, not assertions that every migration/Mod hook/player field was verified. A script ack without stored data never closes the Effect. The numeric native Goal predicate remains separate from this operation Outcome; a development checkpoint or continued Goal can assert additional original-state conditions. Do not call a save Goal complete merely because a numeric invariant already held.

Unsupported backends, mismatched API/hook digests or unexpected stored shapes are unavailable capabilities; do not install another backend or rewrite old receipts to make them pass. Scope comes from the actual user/host grant, including overwrite/delete/load and any indirect save effects. Native API metadata reads may update its in-memory metadata cache; they are not game actions or proof of purely immutable JavaScript.

A completed execution phase is retained when a subsequent state read fails, but it remains a started/Unknown receipt until an original independent Outcome is available. Neither a new reader version nor a source fix rewrites the old attempt. Replaced namespace/owned receipt records refuse terminal publication.

## 状态满足与本次执行的证明

`project-experiment` 是状态 Goal：初始谓词已经成立时，零动作完成是有效结果。它不证明本 Session 执行过保存。要求“这次保存已完成”的工作流应采用 development Goal 与既有 required checkpoint，在写入该 checkpoint 前核对本 Session 的 settled Effect：action.kind 为 save，原 Recipe 操作为 save-slot，独立 Outcome 为 occurred，executionCompleted 为 true，slot/metadata/原状态读回与本次输入一致。

正式 7.2 中，核对来源是 `Runtime.outcomeContext(session)` 的持久 Effect 与对应动作证据。`goal-satisfied` 和 `scene-passage` 都只检查状态。不要为状态已经满足的普通 Goal 强制重复动作。

### 本次操作证明

Wonder of U 研究分支增加 `operation-occurred`。仅用于 `mode: "development"` 的 `project-experiment`。例如，要验收一次指定保存，在启动时声明 `requiredCheckpoints: ["save-witness"]`，让初始状态已经满足的目标仍能等待验证。沿用当前授权的保存流程，无需为检查再次保存。

1. 在原会话的 `decision.outcomes` 中找到这次尝试。核对 `kind`、`evidence.operation` 和本次审查过的 Recipe 文件摘要。多个结果同名时按实际动作和准确的 `attemptId` 区分。不能确定对应关系就保留未知。
2. 将下面两处占位符替换为真实值，保存为本地检查文件。授权范围和输入来自原会话，不能在检查文件里改槽位、传入 `passed` 或补造结果。

```json
{
  "name": "save-witness",
  "predicate": "operation-occurred",
  "attemptId": "ATTEMPT_UUID",
  "intent": "save",
  "operation": "save-slot",
  "recipeSha256": "REVIEWED_RECIPE_SHA256"
}
```

3. 用 `node scripts/dol-dev.cjs game-session --goal GOAL_DIR --operation checkpoint --file CHECK_JSON --test-environment yes` 提交。成功后核对 `checkpoints` 中的名称、`attemptId`、`source` 和 `passed`。仅有检查点名称或进程退出成功不足以证明指定操作。

检查使用原账本里的结算结果。它核对同一会话、目标、资源代次、操作、原绑定与独立终态。符合条件才进行新观察、复核目标并按当前修订写入检查点。若返回 `CHECKPOINT_WITNESS_UNAVAILABLE`，此次请求没有补记成功，也没有触发动作或恢复读取。先核对原尝试和未决状态，不能据此重放。

该证明只覆盖这一次操作及原 Recipe 的判定。操作发生不等于当前状态仍然满足、首次获得某物或下一天已经显示。要验证两次执行，需要两个不同的尝试。首次获得还要检查前后状态，后续展示需到对应场景另验。


## 从同一起点试玩两条路线

Wonder of U 研究分支支持在同一个 development Session 里比较项目分支。例如咖啡店打烊前，先接外带单，回到同一晚，再坐下听阿梨说话。作者只需告诉 Agent 想比较什么。

项目 Recipe 可以给操作加一段可选的 `playtest` 说明。地点、角色和预期由作品定义。沿用原来的 `id`、`label`、`intent` 和报价。旧 Recipe 无需修改。

```js
playtest: {
  role: 'choice', location: '雨夜咖啡店', actor: '阿梨',
  expectedConsequence: '少接两单，和阿梨找到老照片'
}
```

1. 让同一情境的选择共用一个自包含的 `read`，按稳定顺序读出会影响比较的状态，包括场景、时点、资源、已有进度和可用控件。缺失的事实不能靠标签补齐。Agent 从 `decision.scene.choices[].playtest` 读取说明和操作名。预期后果只供选路，实际结果要查原状态与界面。
2. 第一条路线结算后保留 `attemptId`。如果要恢复，让项目单独实现已授权的 `role: 'restore'` 操作，用独立 Outcome 核实恢复范围。该标记不会授权读档、写档或回滚外部服务。遇到未决操作先核对原回执，恢复场景不会清除账本。
3. 重新观察。沿用当前 Decision 的全套字段，在第二条路线的 `propose` 文件中额外填写 `"sameStartAs": "第一条路线的 attemptId"`。只能引用本 Session、同目标和资源代次中已结算且确实发生的选择。两次要用同一份 Recipe、同一读取函数、相同地点与角色，且读取的起点数据逐项一致。恢复动作本身不能充当基线。
4. 提案接受时核对 `matchedStartAttemptId`，保留这次输出。它只证明所选候选的起点对得上。派发前和页面执行前还会重新读现场。若返回 `PLAYTEST_START_MISMATCH`，先查起点差异，不要去掉字段重发。每个操作仍按[本次操作证明](#本次操作证明)单独验收。检查点后若进入 `observing`，用 `request` 获取新选择。

比较只覆盖 Recipe 显式读到的事实。不同版本、随机源、云端状态或未列出的游戏字段不会自动获得等价证明。没有指定 `sameStartAs` 时保持普通操作语义。

### 按作者关心的问题选路

创作者可以说“先看能不能听到阿梨的故事，再算少赚了多少”。Agent 把这两个问题排好顺序，核实哪些分支受本次改动影响，再用当前场景提供的操作试玩。无需让作者提供按钮名或编写测试。

研究分支的 `role: 'choice'` 可以带公开的 `forecast`，例如 `{net: 3, backstory: 1}`。作品自行定义这些指标。本例的 `backstory` 用 1 表示预计能听到故事，0 表示预计听不到。最多 8 项，键用小写英文字母开头，限 32 位小写字母、数字或连字符，值用安全整数。别把私有状态写进预测。没有此字段的操作仍可按原合同使用。

在研究源码中，`experiments/wonder-of-u/playtest.cjs` 的 `suggest(brief, opening, current)` 接收初次和最新的 CLI 结果。它只建议下一步。优先检查每个目标的预期最高项，再补查受影响的其他选项。改动涉及哪些指标由 Agent 根据源码差异和作者问题指定。预测不能代替实际回读，也不能给故事趣味打分。

只要优先问题已经有证据，就可以停止。剩余预算如果只够恢复起点、无法再试另一条路线，保留当前结果并列出未试分支。遇到未决结果先查原回执。给作者说明亲眼看到的变化、可能影响、可选调整和未体验部分，不替作者选定下一版。

## 比较多日玩法

先把作者关心的问题缩到可观察的结果。例如，重复接单的收益差多少，下一封信有没有变？对两条路线使用相同版本、起始条件、天数、操作上限和观察时刻。先列出读档能恢复的具体字段。用原游戏读回同一份获准的测试进度后逐项核对。跨 Session 的读档对照需单独举证，不要套用同 Session 的 `sameStartAs` 结论。

- 每次选择都从新观察和当前授权出发。记录真实操作回执、耗时、资源差额与另一项独立结果，必要时到下一天再看。区分当前交易的收入、累计账本和角色余额。
- 遇到事件挡路，先判断问题是在问“能否走到”还是“进去以后怎样”。保留失败和已完成的操作。改为直接布置地点后只能回答后者。出现未决时先按原身份核对，不重放。
- 只比较同一范围内有证据的结果。少一天、重复回执、错过回访或起点不同，不能用乘法补齐。重复文本的次数可以数，故事是否值得由作者决定。

[咖啡店的七晚对照与复验](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/2029d4cded5615978f8f4a08bee4f3087de3b4a9/experiments/wonder-of-u/cafe/mod/README.md#七晚经营对照)使用项目自己的场景准备和正式 GER 操作入口。研究脚本仅在源码分支中，下载工具包不含游戏、存档或通用的自动跑周功能。

## Agent task notes

从 5.0 主 Skill 迁入的任务专属执行提示；从对应任务路由按需阅读，不是普通 Debug 的额外前置流程。

For a project experiment that belongs in a long-lived GER Session, use the existing `project-experiment` capability and a reviewed local Recipe; see [Recipe contract](PROJECT_EXPERIMENTS.md). Persist the host's actual granted scope, pin the real target, read fresh candidates after source edits and keep execute acknowledgement, independently observed Outcome and native Goal predicate separate. Recipe modules have local Node permissions, not a sandbox. Missing terminal proof stays Unknown; a new Recipe version never settles an old attempt. Ordinary Debug still uses its cheaper existing route.

## Chrome scope（7.0 开发分支）

owned Chrome 的受审 Recipe 复用既有读取、报价、执行、独立 Outcome 和原回执流程。scope 使用 `host: "chrome"`、绝对 `workspace`、host.json 中的 `target.profileId` 与 `target.origin`、明确 `intents`、`dataDomain: "chrome-origin-storage"`。不要填写 Android serial/package/userId/signingHash；不支持 Chrome data-reset。字段仅记录已授权范围，不授予读取私人存档或操作真实数据的权限。

同 Store 的整个 Profile 共享 pending 围栏；原 browser/document 失效后不能用新 Recipe 或新绑定结清旧 attempt。Profile/资源摘要不证明存储世代，真实游戏存取及跨实例连续性需在获准环境验证。启动及命令例子见 [PC_RUNTIME](PC_RUNTIME.md)。现有 Android scope 仍按原合同适用。
