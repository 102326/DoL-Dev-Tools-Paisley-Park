# SugarCube 变量差分

想知道一次操作是否意外改了数值，先看 `play action` 自带的[顶层差分](PC_RUNTIME.md#动作与结果)。对象内部修改、数组变化或特定业务断言，才需要下方的深层对比。使用自有绑定目标和新输出目录，先建立 `artifacts` 父目录。Android 测试 WebView 需要 `--target android:SERIAL/PACKAGE --target-id ID` 和已核对的 Socket。裸 CDP 端点不提供状态导出。

## 一步看结果

在 [中性面板](STAR.md#试一次中性页面)运行下面的命令。将 `HOST_JSON` 换成实际绑定记录。本例的按钮令 `$readings` 从 0 变为 1。路径使用单引号，避免终端展开美元符号。

```sh
node scripts/dol-dev.cjs play action --target "chrome:$HOST_JSON" --test-environment yes --file examples/workshop/reading.json --state-diff yes --out artifacts/reading-01
```

Chrome 单步新增 `state-diff.json`，默认仅写差异和覆盖情况，不保存前后整棵变量树。原有 `diff.json` 和派发结果分别保留。Android 单步与 `play journey` 按网页动作出 `step-N-state-diff.json`。启用此选项的 Journey 仅接受网页动作、等待与检查点；覆盖不全时保留已确认的派发并停止后续步骤。不能根据差异单独推断动作因果关系。

### 先看摘要

- `kinds` 把本次可比较的差异分成新增、删除和更新。`nonFinite` 统计变成 NaN 或无穷大的路径，`becameUndefined` 统计变成 undefined 的路径。它们是需要复核的值，不能单凭计数断定故障。
- `truncated` 表示明细超限，分类计数仍覆盖已比较的路径。`unknown` 记录无法判定的路径数。另看 `omittedBefore/After` 的采集缺口。`ignoredBefore/After` 按采集时主动跳过的子树计数，`ignoredChanges` 按离线对比时实际隐藏的变化计数。
- 按 `evidence` 在输出目录里打开明细。终端默认省略路径和值。一次点击后可能暂时看到 `changed: 0`。若结算稍后到达，等实际完成标志出现再取第二份快照，别为补证重复点击。

已检查过键名、可以在本地终端显示时，给离线 `diff` 加 `--sample-paths yes`。`sample` 只列出最多三条不超过 96 个字符的路径及变化类型。`remaining` 是其余变化的数量，包含过长的路径和被截断的明细。忽略项和无法判断的路径仍单列。即使源快照选择了明文字符串，这个选项也不会打印变量值。分享终端记录前仍要检查路径。

## 自行控制两个观测时刻

异步更新应等实际完成标志出现后再取第二份。示例在两次采集间手动点击一次 **Log reading**。

```sh
node scripts/dol-dev.cjs snapshot --only state --paths '$readings' --target "chrome:$HOST_JSON" --out artifacts/start
node scripts/dol-dev.cjs snapshot --only state --paths '$readings' --target "chrome:$HOST_JSON" --out artifacts/end
node scripts/dol-dev.cjs diff artifacts/start/state.json artifacts/end/state.json --out artifacts/delta
```

- `--paths '$money,$kit.parts[0]'` 选择子树。省略时遍历可枚举的自有数据字段，无默认计时过滤。支持字母、数字、下划线和从零开始的数组下标。没有通配符或可执行表达式。
- 8.5 可点名读取游戏类实例上的自有数据字段。遇到 `$worn` 这类 getter 时，改选能直接读取的字段。不会展开整个类实例、读取原型上的值或执行 getter。比较两次读档请用[同起点试玩](REPLAY.md)，独立 `diff` 仍要求同一文档。
- `--ignore '$clock,$kit.tick'` 排除指定路径本身及其下级。`$clockwise` 不会被 `$clock` 过滤。采集时过滤可减少读取，记录跳过的子树数。独立 `diff` 也可以额外过滤，`ignoredChanges` 仅统计这次比较中实际隐藏的变更。比较要求同一目标文档、引擎标识和采集选项。
- 数字、布尔、空值和字段增删均可比较。默认仅保存字符串摘要。已核对的非敏感短文本可同时指定 `--paths` 和 `--show-strings yes`。不要选取玩家正文或输入。摘要、路径、变量、数值与截图也按私有资料处理。独立状态文件含选定范围的全部可读值，只留本机。
- 访问器不求值。敏感键、特殊对象、环、无法表达的键与达到上限的路径均标明遗漏。只在当前递归路径上检测环，同一对象在两条路径出现时仍分别比较。数组按位置比较，不猜测物品身份。深度 24、最多 30,000 条记录，另有扫描时间、访问量和字节限制。变化明细超过 1,024 条时标记截断。
- 看 `complete`、`compared`、`gaps`、`unknown` 和 `truncated`。未覆盖分支不能凭缺失推断删除。两次都没找到指定字段也无法证明它正常。直接采集、离线对比和 Chrome 单步在覆盖不足时退出 2，Journey 中途失败退出 1。原始动作有可能已发生，先看回执，不为补证重发。零净变化无法排除写后还原、窗口之外的变化或其他持久副作用。
