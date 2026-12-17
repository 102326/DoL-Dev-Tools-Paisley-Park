# DoL Dev Tools — Gold Experience — 离线比较、参考基线与报告

开发入口，无网络调用、自动上传或 Issue 发布。读取 manifest ≤1MiB、≤100 steps；制品必须为同一真实目录内普通文件、≤8MiB，单次验证总量 ≤32MiB、≤200 个引用。先校验 SHA 与 JSON incidentId；异常、缺失或不完整来源形成 partial，不导出原始异常。重型文件超限时只能标为未验证，不能报告完整比较。

下例的三项基线要求原采集同时包含 DOM、CSS 和环境信息。使用 `evidence` 时在目标和输出参数后加 `--scope '#passages' --css yes --environment yes`，按页面替换选择器。如果已有记录只有 DOM，将 `--snapshots` 改成 `dom-contract`。

```powershell
node scripts/dol-dev.cjs diff artifacts/before artifacts/after --out artifacts/compare
node scripts/dol-dev.cjs evidence report --from artifacts/after --out artifacts/issue
node scripts/dol-dev.cjs evidence report --from artifacts/support-001 --out artifacts/support-issue
node scripts/dol-dev.cjs evidence reference --from artifacts/after --out artifacts/reference --label checked-control --snapshots dom-contract,css-contract,environment
node scripts/dol-dev.cjs diff artifacts/reference artifacts/later --out artifacts/reference-diff
```

比较 JSON 文件时选择两个同类的快照文件，输出目录含 `diff.json`。比较两个 PNG 时使用可选的 Python 和 Pillow。比较目录中的结构化结果是`compare.json`；Issue Report目录保存`report.json`与`report.md`。

8.1 的 `diff` 会列出实际可比项。基线要求的快照缺失或无法比较时，该项为 `unknown`，整体为 `partial`，退出码 1。例如 `css-contract (missing-after)` 表示后一次没有该快照。选定基线以外的额外采集不要求补齐。仅比较文件时仍可 `complete`，但 `Comparable checks: 0` 表示没有完成任何内容检查，不能据此判断样式没变。正式 7.2 用户请直接核对 `comparisons` 是否含所需项目及其状态。

Evidence的顶层manifest由采集核心维护。版本观察只投影`gameVersion`、`gameVersionSources`与`loaderVersion`，不能替换incidentId、schemaVersion、steps或privacy等字段。完整脱敏版本观察仍保留在原`versions.json`制品中；自定义collector的其它版本元数据应从该制品读取，不能依赖旧的任意顶层合并。版本观察和采集状态都不代表游戏功能验收。Optional Integration描述仅投影标准`name`、`version`、`supportedApiVersion`与`capabilities`；索引和状态由核心维护，自定义解释内容应放入经脱敏的data制品。

Compare 输出步骤状态、制品 SHA 变化，以及有效完整 DOM/CSS/Environment/Storage 的描述性变化；不完整来源为 unknown。Android 性能只比较已知非负数值。时间/incidentId变化也改变 JSON 文件 SHA，不能把文件变化当作业务变化。Journey 比较步骤结构和制品哈希；Integration 只比较状态，不解释私有正文。conditionsVerified=false、automaticTestVerdict=not-inferred，不自动判断兼容回归、性能提升或根因。

`app-lifecycle` 在普通Evidence中另有语义比较，复用[生命周期Diff](APP_LIFECYCLE.md)：输出目标可比性、PID是否变化、新增报告的退出摘要和不再报告的数量，不复制PID/UID、本地时间、原进程名或任意扩展。不同目标/boot、缺失、无效或不完整输入形成unknown/partial。Journey的同序号checkpoint也只对双方显式声明的生命周期类型比较，按固定文件名配对，capture顺序变化不会误配。序号和完整状态不证明两次业务条件相同。生命周期不加入Known Good。

Issue Report 保存 report.json 和 Markdown，包含 incident/time、有限版本、步骤状态和固定失败类别。默认不带截图、输入、Console/Network/Storage 正文、Integration 诊断或复现自由文本。复现说明只记录采集状态；需要正文或图片时由调用者审阅后手动补充。生成报告不表示已提交 Issue。

输入目录有manifest时只读取Evidence；损坏或悬空manifest不回退到Support。无manifest时读取同一真实目录内≤1MiB的support.json，验证schema/身份/状态/有限步骤，固定投影版本和采集状态；不读取旁边的repro或图片。Support报告带supportId、projectedAt和originalEvidenceVerified=false；原采集起止时间为null/unknown，不能拿投影时间补造。新Support保留步骤required三态，必需步骤失败形成partial；旧Support缺此字段时，device/app/app-lifecycle的失败也保守处理，可选DOM跳过和Integration失败不降低Generic完整性。完整Support报告只证明其固定元信息可投影，不证明原始证据真实、完整或业务通过。

Known Good 是调用者选定的本地参考候选，不是工具证明的业务正确性。输入必须完整，所选 DOM/CSS 不截断、Environment 不 incomplete、Storage 不遗漏或 unsupported。`--snapshots` 明确选择最多四类；缺失/不完整的所选类型在创建输出前拒绝，未选择的类别不混入基线。可选 Integration 的 failed/skipped 不阻断通用参考。

基线重新分配 incidentId，保存 originIncidentId、来源采集时间和新 SHA；仅投影所选快照，ID/class/data、style字符串和部分环境身份字段做哈希，不保留任意扩展正文。Compare 对普通输入应用同一投影；须用该命令的 reference-aware 路径比较。哈希可关联，不代表匿名化。新目录独占创建，失败保留制品和 partial manifest；不覆盖旧基线、不自动替换、不重复哈希已有参考。
## 时间对齐

`evidence timeline --from EVIDENCE_OR_JOURNEY_DIR --out NEW_DIR`离线校验现有manifest/制品SHA与incident，投影采集/动作区间、短时Event/Mutation/Error/Observer/Long Task、Console/Network时间和性能采样时刻。最多1000项；不输出正文、selector、私有URL、原始错误或任意业务字段。

hostOrigin使用主机captureStart。Target事件只能在自身时间锚点与Android clockOffsetMs可用时估计映射，保留clockUncertaintyMs；缺锚点进入unmapped、状态partial，不用结束时capturedAt倒推出虚假的精确事件时间。旧Timeline未记录targetStartUnixMs的窗口不能补造锚点；新窗口记录performance.timeOrigin+performance.now，仍是目标时钟估计。原生gfxinfo帧纳秒与系统trace未重建到此轴，累计帧/jank只是采样观察，不当作瞬时事件。

时间顺序与接近不证明因果，秒级Android时钟估计也不能支持毫秒级跨来源断言。不同设备时钟或长期会话的时钟变化须另外核对；这不是Chrome/Perfetto完整Trace Viewer。

源端dropped/truncated/omitted与投影遗漏分别保留；已知时间源的envelope/data不可用或格式无法投影进入unmapped/partial。Long Task使用有效startMs作为区间起点，atMs只记录callback观察时间；起点未知时只保留reportedDuration，不构造错误区间。关联进程内存只投影采样观察时刻，不伪造逐时变化曲线。


## Agent task notes

从 5.0 主 Skill 迁入的任务专属执行提示；从对应任务路由按需阅读，不是普通 Debug 的额外前置流程。

For an ordinary user's issue, project a local Evidence Bundle using `evidence share`; screenshot is excluded unless explicitly selected. Check the resulting files before sharing. Do not upload them or create an Issue without authorization.
`evidence report --from` accepts Evidence or projected Support directories. A Support report does not verify the original artifacts; its projection time is not the original capture time. See [EVIDENCE_TOOLS](EVIDENCE_TOOLS.md).

- A direct probe is the cheaper sufficient path: keep a small local record of the verified target, source/tool, host observation time, stage (before/action/after), relevant result and action dispatch/outcome if applicable. Preserve failures and unknowns, distinguish observation from interpretation, and omit unnecessary text, HTML, input values and game state. Existing project records are sufficient; this is not a new schema or collector, and it does not require copying raw output into Evidence/Support or adding an Integration.

- Read manifest first: incident ID, requested profile, capture times, completion status, source, failed/skipped/unsupported steps and privacy limits. A `complete` package is collection completeness, not a test verdict.

- Check content coverage separately: DOM truncated/limits/reasons and Console omitted/projection counts. CDP Runtime.enable may deliver cached events; captureStart/End describe reception, while event timestamps use the target clock. Do not infer live versus replay or a new-error rate without aligned timing evidence. Keep unknown gameVersion separate from an ADB wrapper App version; never substitute one for the other. The versions collector keeps gameVersion from the GameVersion Mod; gameVersionSources separately records StartConfig.version and GameVersion Mod values, and Environment retains its existing StartConfig-first reading. A missing value from one source does not erase an observed value from another or establish the cause; absent source metadata in an older record is unknown, not proof of a version change. Read the actual source and CDP step before attributing a mismatch.

- Android/CDP/DOM are observations from those sources; Runtime/Adapter are interpretations; repro notes are user context. Separate observation, source, interpretation and cause: retain unknown cause without causal evidence. Different sample times or truncated data can explain disagreement. Do not invent past events or infer hidden state from a screenshot.

- Console/Logcat omit message content by default; Network omits private bodies/paths. Say when these summaries cannot establish a root cause. Screenshots, recordings and reproduction notes need manual privacy review.

- Keep successful evidence when another collector fails. No infinite retries, replacing baselines automatically, or upgrading to full/heavy capture without a concrete unresolved question.

## Chrome 标准 Evidence

Chrome 的标准 Evidence 复用同一 manifest、制品摘要和 complete/partial/failed 规则，要求 `--target chrome:HOST_JSON` 和已绑定的文档，不接受 Android 目标参数。默认 `evidence` 采集截图、Console、Network 和有 scope 时的 DOM；`evidence --profile capture` 采集截图，`snapshot --only env` 采集 Chrome 环境，`evidence --profile performance` 采集 Web 性能。`--css yes` 需要 scope，`--storage yes`、`--environment yes`、`--web-performance yes` 可明确加入对应采集。Console/Network 使用同一接收窗口，可能包含 CDP 缓存事件。Chrome 支持的八类为截图、DOM、CSS、Console、Network、Storage、Environment 和 Web 性能。

显式请求当前 Chrome host 不支持的采集项会记录 unsupported；有成功的非 Integration 制品时为 partial，没有成功采集时为 failed。已审查的可选 Integration 可在 worker 中复用原 Chrome 文档绑定；主连接前后检查与worker探针都拒绝失效身份，失败不降低通用采集完整性。具体模块仍须实际 detect，不能由入口支持推导某个Mod已支持。目标或文档身份变化后不自动重连，保留已采集制品并关闭本次连接。详见 [Integration 文档绑定](INTEGRATIONS.md#chrome-原文档绑定)。截图、复现和本地制品仍需隐私审阅，不自动上传。

离线 Compare、Known Good 和 diff 支持现有 Chrome Environment 格式，复用 runtime 合同，同时保留 Chrome browser 元数据，不构造 Android 字段。只有同 host 环境可比较；跨 Chrome/Android 的 Evidence 比较为 unknown，diff 直接拒绝。Mods 未报告、截断或存在未读取项时，环境比较为 unknown，不能用于 Known Good；完整参考中 Mod 名称仍经过哈希。其他离线消费者对 Chrome 输入的覆盖尚未全面验证。
