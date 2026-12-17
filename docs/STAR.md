# 隔离试玩现场

在自有、可丢弃且不接触正式存档或云同步的测试副本上使用。先建好 `artifacts` 输出父目录。按 [PC Chrome](PC_RUNTIME.md) 启动独立实例，记下输出的 `hostFile`。Android 要另外核对测试包、用户、进程、WebView 和页面，使用 `--target android:SERIAL/PACKAGE --target-id PAGE_ID`。只给调试端口不能运行这些命令。

## 等待偶发故障

```sh
node scripts/dol-dev.cjs star watch --target chrome:HOST_JSON --test-environment yes --seconds 120 --out artifacts/incident-01
```

输出父目录须存在。看到 `watching` 后手动操作，或在另一个终端使用绑定同一页面的 [`play action`](ACTIONS.md)。默认等待 60 秒，可选 1 到 3600 秒。结束后需要再次监看时用新目录。

- 正常到期或收到可处理的中止信号，未捕获异常时退出 0，输出 `quiet`，不创建事故目录。浏览器自身的 Profile 和单独执行的命令仍有自己的写入。
- 捕获首个事件后退出 2。最后一行的 `capsule.status` 表示能否尝试回场。`ready` 仍需原文档和完整核对。`diagnostic` 仅能用于诊断，查看 `capsule.reason`，不要执行 `jump`。查看 `manifest.json`、`incident.json` 和 `screenshot.png`。脚本错误、未处理的 Promise 拒绝和 `console.error` 分别记录。先看类型、脚本 ID、从 1 开始的行列和来源摘要。没有堆栈时不推断出错位置。
- 捕获不完整、输出被占用或绑定变旧时退出 1。保留已有文件。不能把另一个页面补拍的图当作原始现场。

只监看绑定的主文档。启动前已有的报错、其他框架及 Worker 不在覆盖范围。页面里最多保存 15 个交互事件，工具进程里最多保留 15 条控制台摘要。默认不记输入值、按键内容、原始日志、选择器或完整 URL。结构路径按兄弟序号计，不能作为可执行脚本。快速连续事件、浏览器断线和阻塞都可能丢失线索。

工具约每 420 毫秒抽查一次可见主页面。就绪后连续至少 800 毫秒无可见文本和常见控件，或横向宽度同时超出视口 40% 和 128 CSS 像素，会触发截图。横向画廊、纯背景画面或加载动画可能需要人工排除。截图和后续采集与触发时间有间隔。命中只能说明观察到了症状，不能单独证明原因、业务失败或复现成功。

截图可能含私人内容，整个目录留本机。正常退出移除临时监听器，进程中断时页面有超时清理。页面被暂停时计时器也可能延迟，已失去绑定的监看不会自动接管新文档。

## 回到刚才的页面

只在已审阅页面副作用的独占测试副本中使用。先打开工具包的 [Coast survey](../examples/workshop/panel.html) 试一遍。这个示例只模拟状态接口。它不包含游戏或上游引擎。

```sh
node scripts/dol-dev.cjs host start --file "$PWD/examples/workshop/panel.html" --chrome "$CHROME" --port 18762 --mode visible --out artifacts/owned-panel
```

保留启动终端。点一次 **Log reading**，确认读数为 1。第二个终端将 `HOST_JSON` 指向启动结果的 `hostFile`，运行第一条命令。再点 **Next point** 和 **Log reading**，确认地点和读数变了，执行第二条。

```sh
node scripts/dol-dev.cjs star freeze --target "chrome:$HOST_JSON" --test-environment yes --out artifacts/station.json
node scripts/dol-dev.cjs star jump --target "chrome:$HOST_JSON" --test-environment yes --capsule artifacts/station.json --out artifacts/return-01
```

应重新看到 **Beacon Bay** 和 **1**。`artifacts/return-01/manifest.json` 的 `status` 为 `restored`，`expectedHash` 和 `observedHash` 相同。进一步的业务判断仍需核对业务状态。不要把回场成功当成已经复现了报错。

在上面的示例页试黑匣子时，先启动 `star watch`，等到 `watching` 后点 **Simulate alert**。也可以由另一个终端发出同一点击。

```sh
node scripts/dol-dev.cjs play action --target "chrome:$HOST_JSON" --test-environment yes --file examples/workshop/signal.json --out artifacts/signal
```

`incident.json` 应包含点击和 `console.error`，不会抄录消息原文。监看命中时也自动尝试一次 `freeze`。如果 `manifest.json` 的 `capsule.status` 为 `ready`，可直接在原测试页面上使用 `--capsule artifacts/incident-01/capsule.json`。这是发生异常**之后**采到的状态。要重走前置步骤，先在正常的稳定节点主动冻结，再核对差异。两种胶囊都不重放交互轨迹。

### 哪些现场可以恢复

`freeze` 保存的是可再次显示的回合起点、当时的活动变量、Passage、页面环境、视口和可见文本摘要。原始 URL 的查询串和片段不在环境摘要中，完整文档身份独立校验。文件包含私有状态，禁止传给不受信任的对象。默认不读取任何偏好值。确需恢复时，冻结和监看可用 `--prefs theme,fontScale` 明确选择。支持 `theme`、`fontScale`、`fontSize`、`uiTheme`、`uiScale`、`colorScheme`、`highContrast` 和 `reducedMotion`，仅限短小的普通值。恢复时只动所选键，原来不存在的所选键会被移除。

`ready` 只表示拿到了候选现场。跳转还要满足以下条件。

- 仍在原来的独立浏览器或测试 WebView、同一主文档、同一套引擎函数、故事和视口环境。文档内的临时密钥核对文件完整性。换页、重载、换进程、移动到另一台电脑或编辑文件后不要尝试导入。密钥只防误用和文件改动，同页脚本具有相同权限。
- 引擎已空闲，`#passages .passage` 唯一、可见且与当前状态一致。支持暴露 `State.marshalForSave`、`State.unmarshalForSave` 和 `Engine.show` 的可核对接口。序列化结果与活动变量需为有界普通 JSON。启用引擎 PRNG、循环引用、别名、特殊对象、丢失精度、超限历史等无法可靠往返的情况不做恢复。状态与渲染检查约限 1 MiB，整个文件限 2 MiB。
- 需要能核对自动存档和槽位写入均禁用，且没有活动的外部存档后端。检查隔离源内有无 IndexedDB 数据库，不打开库。localStorage 只允许明确选定的 UI 项，sessionStorage 只允许引擎当前故事的回合状态。不能确定时保留 `diagnostic`，不清空数据，不要求在真实环境修改保护设置。
- [上游 State](https://github.com/tmedwards/sugarcube-2/blob/v2.37.3/src/state.js) 中的历史帧与当前变量可能不同。[Engine.show](https://github.com/tmedwards/sugarcube-2/blob/v2.37.3/src/engine.js) 会重新执行 Passage 代码，并可能触发自动存档。工具用回合起点重新显示，独立核对恢复后的历史、当前变量、Passage、可见文本、偏好与环境。只为页面过渡短暂重读。引擎会更新会话状态，第三方脚本仍可能写入或发送请求，不能把工具当作隔离沙箱。

**故障处理**　冻结得到 `diagnostic` 时退出 1，查看 `reason`。`engine-unavailable` 表示缺少接口，`saves-enabled` 或 `persistence` 表示存储条件不符，`render-unavailable` 表示无法确认可见页面。用另一个真正隔离的中性样例继续检查工具。`jump` 在可能写入前独占创建新目录并保存 `intent.json`，成功读回后写 `readback.json`。仅有意图、途中断线、回读不一致或 `status: unknown` 时，保留原现场，先查 `stage` 和当前状态。**禁止盲重放。** 不会自动修复、再渲染或穿越文档。`restored` 也没有还原定时器、网络、外部资源和持久业务副作用。

## 与 GER 接续

普通独占试玩用 `--target`。同一目标已经有 GER 任务时改用 `--goal DIR`，不能混用。举例使用已有的临时测试目标，保留原 Store，在下一次确实需要决策时请求检查点。

```sh
node scripts/dol-dev.cjs play status --goal DIR --format text
node scripts/dol-dev.cjs play request --goal DIR --test-environment yes --freeze artifacts/decision-01.json
node scripts/dol-dev.cjs star jump --goal DIR --test-environment yes --capsule artifacts/decision-01.json --out artifacts/return-02
node scripts/dol-dev.cjs play status --goal DIR --format text
```

- `play start`、`request`、`resume` 可选 `--freeze NEW_JSON`，仅在获得安全的待决策状态时产生可恢复文件。输出父目录要先存在。附带的冻结失败时检查原结果中的 `capsule` 和 `goalId`，不要重建任务。已有决策可直接 `star freeze --goal DIR --test-environment yes --out NEW_JSON`，无需再请求。`star watch` 也接受 `--goal DIR`。
- 复用原目标、原资源代次、Store、会话、决策、租约和预算。若原任务限定了授权范围，还需包含 `debug`。Android 要在创建原任务时明确给出页面 ID 和已核对的 WebView Socket。待决策以外的阶段、同目标任一未决动作、决策或代次变化都拒绝回场。没有跨 Store 全局锁，普通 Debug 也无法发现所有并行任务，不能换 Store、另开页面或省略 `--goal` 绕过 Unknown。检测到页面已有 GER 回执空间时，独立目标模式拒绝回场。未结束的页面回执也会挡住联动回场，工具不会清除它。
- 联动回场先持久暂停会话，使旧决策作废、记忆待复核，并预留一次动作预算。它不退还已用预算、不重写支出或截止时间、不结算业务副作用、不恢复旧的决策。状态确认后仍暂停。先检查回执与现场，再显式 `play resume --goal DIR --test-environment yes` 重新观察。新决策需要新胶囊。
- `play status --goal DIR --format text` 会区分回场已核对、未派发和结果未知。发生 `star-jump-unknown-inspect` 时，原租约内不能抢占或重复回场。进程中断后待原租约届满，检查原状态再决定是否显式接管并获取新观察。超时和新观察都不能证明旧操作未发生。未确认的文档内标记会阻止再次跳转。不要为重试而删数据。
## 用 JSON 造景

需要连续验证多组配方或胶囊时，用[隔离冒烟](SMOKE.md)。它在进入场景前就开始监看，并分开记录进场、派发、净变化和事故。

`star stage` 在已审、关闭存档的独占副本上进入一个已知 Passage。只用于独立研发副本。不要接管已有 GER 任务，不要传入正式存档。需要测试真实业务操作时仍走原 Action 或 GER。手工准备的数值不证明曾完成对应业务。

[中性配方](../examples/workshop/station.json)只有三个字段。

```json
{
  "set": { "$readings": 41 },
  "passage": "North",
  "expect": { "$readings": 41 }
}
```

先打开 [Coast survey](#回到刚才的页面)。以下计划命令只读 JSON，执行命令需要同一浏览器的原绑定，两个输出均为新目录。

```sh
node scripts/dol-dev.cjs star stage --file examples/workshop/station.json --plan --out artifacts/plan
node scripts/dol-dev.cjs star stage --file examples/workshop/station.json --target "chrome:$HOST_JSON" --test-environment yes --verify-return yes --out artifacts/north
```

- `passage` 必填。`set` 可省略，表示不预写变量。`expect` 可省略，仍须目标 Passage、引擎、存档保护和可见渲染通过。字段采用[变量路径](STATE_DIFF.md)。每组最多 32 项，只支持有限数字、布尔和短字符串。不执行配方代码，不新增字段、不写访问器、不接受任意对象。不支持修改存档通道或正式账号数据。
- `set` 是进入场景前的条件，`expect` 是进入后的精确值。引擎执行一次 `Engine.play`。新 Passage 自己加 1 时，输入 99 就要断言 100。场景代码可能改变其他状态，须提前审查。工具不会按期望值再写一次变量。
- 调用前完整检查目标和全部赋值，复核文档、引擎、存储与状态，再写入。查看 `manifest.json` 的 `fieldIndex` 或 `failedExpectations`，序号按 JSON 中的顺序从零起算。先在本机核对 `intent.json`、`readback.json`。断言失败不提供胶囊。失联或进入后异常会保留未知状态，禁止自动重发。字段写入和引擎执行没有事务回滚保证。
- 成功时保存同一观察得到的 `capsule.json`，默认 `roundTrip` 为 `not-run`。显式 `--verify-return yes` 还会执行一次普通 `jump` 并独立核对整个回合和显示内容。会重新执行 Passage 代码，只在已审副本使用。`roundTrip: restored` 只证明该次同文档回场。若失败，先看 `return/manifest.json`。换浏览器或文档后复用配方重新验收，不能搬用旧胶囊。
