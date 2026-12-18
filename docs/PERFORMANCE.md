# DoL Dev Tools — Gold Experience — 性能重复采样

开发入口复用 gfxinfo/meminfo 解析器，增加热状态、电池与可选 CDP 数值指标。单次 2..20 组、间隔 0..5000ms，计划等待总量 ≤50 秒、采样截止 60 秒。顺序与每组实际耗时分别记录，间隔不是保证的固定周期。

```powershell
node scripts/dol-dev.cjs evidence --profile series --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/perf-series --samples 3 --interval-ms 1000 --webview yes
```

采样页面标题与游戏默认标题不同时，把 `--target-id ID` 加到上面的命令。若同一进程有多个调试 socket，还要用 `--webview-socket VERIFIED_PID_SOCKET` 明确指定已核对的名称。先看[如何确认目标](DIAGNOSTICS.md#webview-target)。这些参数配合 `--webview yes` 使用。`evidence --web-performance yes` 只适用于 PC Chrome。

每组核对当前唯一 PID 与最初 PID；变化则停止、保留前组。采集 PSS/RSS、累计帧/采样帧统计，以及支持时的 thermal severity、电池 level/scale/温度/电压/充电枚举。权限或格式未知如实 unsupported；请求能力不完整时 Evidence partial。

`--webview yes` 才连接已核对的 App socket/target。采样当前 CDP 页面的 Performance 数值白名单：heap used/total、Nodes/Documents/JSEventListeners、layout/style/script/task 时间与次数，支持时追加 Memory.getDOMCounters。每组启用自有连接的 Performance domain，在 finally 禁用；截止关闭自有客户端，无后台重试。未选择时原生采样无需 CDP。

gfxinfo 是累计 App 统计，重复组可能包含同一批帧；不是全部游戏速度、独立 FPS 或 Chromium-only timing。Heap/DOM/listener/PSS 上升不证明泄漏；普通series不强制GC、不取heap正文、不测detached nodes/Observer存活，不猜WebView原生renderer子进程所有权。

## 基线 / 打开关闭 / 复采

Journey checkpoint中`performance`采原生gfxinfo/meminfo，`web-performance`采heap/DOM/listener数值；在已审阅的页面打开关闭动作前后分别选择，保留同一Journey内的动作和采样时间。heap used、DOM节点和listener计数必须全部可用才标available；只有Timestamp或部分数字不冒充完整采样。

用 `audit --mode leak` 可以直接查看当前堆内存、DOM 节点和监听器数量。单次计数无法证明泄漏。独立命令可省略 `--out`，请求额外的 `--detached yes` 计数时须保留文件。多步操作中的泄漏检查点会采集这项额外计数。

```powershell
node scripts/dol-dev.cjs audit --mode leak --endpoint http://127.0.0.1:PORT --target-id ID --out artifacts/leak-baseline.json
node scripts/dol-dev.cjs audit --mode leak --endpoint http://127.0.0.1:PORT --target-id ID --out artifacts/leak-detached.json --detached yes
```

协议`DOM.getDetachedDomNodes`返回detached树及retainedNodeIds。工具只投影树数量和最多200树/每树1000个retainedNodeIds的计数，不保存/访问treeNode正文；原始协议响应在本地运输层收到。普通响应/事件上限4MiB；只有该显式请求可用64MiB上限，Journey也传递该选项。超限断链，如实记录response-too-large与清理是否确认；协议拒绝/超时/断链使用固定安全原因，不保存原始错误或响应。retainedNodeIds数量不是JS wrapper对象数量，截断计数可能只是下界。方法实验性及provider差异明确unsupported，不能用0替代缺失。[CDP DOM协议](https://chromedevtools.github.io/devtools-protocol/tot/DOM/)

派发enable前登记尝试，finally在原连接独立尝试disable；丢失enable响应也尝试清理。清理失败保留warning，Journey保存制品后停止，不报成功。工具不发送collectGarbage或取heap snapshot；内部协议/v8行为和采样扰动未保证。匹配Chromium分支使用heap profiler的detached wrapper观察并构造树，不能以协议观察证明泄漏根因。[Chromium 8037 InspectorDOMAgent](https://chromium.googlesource.com/chromium/src/+/refs/branch-heads/8037/third_party/blink/renderer/core/inspector/inspector_dom_agent.cc)

Timeline显式observerInstrumentation窗口可报告新建且成功instrument的Observer数量与末端WeakRef存活数量，不枚举已有Observer。保存原始bound/arrow方法可能间接保留实例，报告明确instrumentationMayRetainInstances；未强制GC，aliveAtEnd不是无扰动存活或泄漏判断。完整renderer所有权、heap保留链和callback闭包由目标项目公开Integration或Chrome/Perfetto调查，不把generic数字猜成某个Mod的所有权。

早期真机detached响应超过4MiB，DOM.disable未确认，partial保留。修复后当前Android独立detached采样available、DOM.disable确认；真实Journey基线→三次设置打开关闭→复采及短Observer窗口全部complete，运输和临时节点清理分别记录。计数截断保留下界标记，不据此判定泄漏。详情见[最终验收](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/cf405fdf132468a8ca9dbb8a3a2c7efbf8e874b1/docs/FINAL_ACCEPTANCE.md)。

休眠时 CDP 可能暂停，黑屏截图也不能当作 App 黑屏；核对设备 power 与焦点。`wake` 是显式 Action，采集器不偷偷唤醒设备或重启 App。

独立 `evidence --profile memory` 或 `evidence --processes yes` 使用Android公开packageList/user/UID采集逐PID内存，见 [PROCESS_MEMORY](PROCESS_MEMORY.md)。它支持准确关联的isolated进程，但不推断当前CDP page的renderer角色，采样也不是同时发生。


## Agent task notes

从 5.0 主 Skill 迁入的任务专属执行提示；从对应任务路由按需阅读，不是普通 Debug 的额外前置流程。

- gfxinfo is an Android statistic, not whole-game speed; meminfo growth does not prove a leak. Golden Diff reports pixels, not quality or release acceptance.

- Use bounded `evidence --profile series` when repeated native/heap/DOM/listener measurements resolve the question; see [PERFORMANCE](PERFORMANCE.md). Check power state before treating a paused CDP connection or black screenshot as an App failure. Use explicit wake only on the identified test target. `lock` requests screen-off, not a guaranteed credential lock; `unlock` never enters credentials and rejects a displayed secure/unknown keyguard. Manual authentication remains with the device owner; see [ACTIONS](ACTIONS.md).

- Use `audit --mode leak --detached yes` only when detached counts help the investigation; unsupported is not zero. Observer wrappers may retain instrumented objects. `evidence timeline` preserves missing anchors, source omissions and unknown envelopes; its ordering does not prove causation or reconstruct native frame intervals.
