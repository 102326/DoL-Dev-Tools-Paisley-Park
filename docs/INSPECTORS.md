# DoL Dev Tools — Gold Experience — 通用检查器与短时观察

只查一次时，先看终端里的 JSON 摘要。以下六项检查均可省略 `--out`，也可用它把详细结果写到一个新文件。只给出 CDP 地址时，请自行核对归属。需要确认应用和进程时使用 [Evidence](EVIDENCE_TOOLS.md)。

```sh
node scripts/dol-dev.cjs audit --mode hitboxes --target chrome:HOST_JSON --scope "#confirm"
```

查一排按钮时，给 `--scope` 传一个共同的容器，例如 `#panel`。`#panel button` 同时选中多个控件时会报 `AUDIT_SCOPE_AMBIGUOUS`。找不到元素时为 `AUDIT_SCOPE_MISSING`，选择器语法无效或超过 256 个字符时为 `AUDIT_SCOPE_INVALID`。需要先数匹配项可用 `--mode selector-health`。加 `--out` 不改变匹配规则。

`centerHit` 表示所选节点的中心是否命中它或其子节点，`null` 表示无法判断。`controls` 为检查范围内的控件数，`centerMiss` 和 `unknown` 分别统计中心未命中及无法判断的控件。`firstMisses` 给出前五个未命中控件的结构地址。`truncated` 为真时，只能对已查看的部分作判断。要看完整节点或生成标记图，再加 `--out hits.json`。

下面的 PowerShell 示例展示怎样保留明细。短时观察只覆盖实际采集窗口。

```powershell
node scripts/dol-dev.cjs audit --mode selector-health --endpoint http://127.0.0.1:PORT --target-id ID --scope '#passages' --out artifacts/selector.json
node scripts/dol-dev.cjs audit --mode accessibility --endpoint http://127.0.0.1:PORT --target-id ID --scope '#passages' --out artifacts/accessibility.json
node scripts/dol-dev.cjs snapshot --only storage --endpoint http://127.0.0.1:PORT --target-id ID --out artifacts/storage
node scripts/dol-dev.cjs diff artifacts/storage/storage.json artifacts/storage-after/storage.json --out artifacts/storage-diff
node scripts/dol-dev.cjs audit --mode timeline --endpoint http://127.0.0.1:PORT --target-id ID --scope '#passages' --milliseconds 1000 --out artifacts/timeline.json
node scripts/dol-dev.cjs evidence --target android:DEVICE_SERIAL/YOUR.APP.PACKAGE --out artifacts/inspectors --scope '#passages' --inspectors selector-health,accessibility,overlays,scroll,ownership,hitboxes --storage yes --timeline-ms 1000
```

| mode | 观察与限制 |
| --- | --- |
| selector-health | 匹配数量、唯一性，以及 nth-child/兄弟关系/长 class 链等脆弱性提示；零个或多个匹配仍返回数量。不是稳定性判决。 |
| accessibility | role、标签存在、hidden、tabIndex、可聚焦性、目标尺寸；仅简单不透明颜色属性计算对比估计，不读取标签正文，不验证图片/渐变/合成后对比或完整无障碍规范。 |
| overlays | position/z-index/opacity/transform/filter 的 stacking 提示与矩形；不推断全局绘制先后。 |
| scroll | overflow、scroll/client 尺寸和偏移、嵌套可滚动祖先。 |
| ownership | 缺少明确 Integration 时始终 unknown；不从类名猜作者。 |
| hitboxes | 矩形和最多 500 组相交关系；祖先与后代也可相交，不等于发生遮挡或点击失败。 |

除 selector-health 外，scope 必须唯一。最多 200 个节点、8 层，使用结构地址；不读 text/value/HTML。到达限额时标 truncated，不能把遗漏视作不存在。

Hitboxes 还记录语义控件提示、pointer-events、disabled/hidden，以及可观察时 `elementFromPoint` 中心点是否命中节点/后代。中心在视口外、无公开能力或无法确定时为 null；一次中心命中不能证明全部区域或 handler 有效。离线 `audit --mode overlay --input HITBOX_JSON --out NEW_SVG [--minimum-css-px 44]` 绘制数值矩形与结构地址，不含截图/标签原文；橙色仅表示语义控件低于所选 CSS 像素阈值，红色表示中心命中其它节点。新图不修改现场 DOM，输出独占。旧 JSON 没有 semanticControl 字段时重新按需采集，不猜测它的含义。

Storage 只读 local/session 键集合与数量，名称使用 SHA-256；不调用 getItem。每区最多 200 个键、名称最多 128 字符。哈希是可关联标识，不能当作匿名化证明。IndexedDB 只枚举最多 10 个数据库、每库最多 50 个 store，记录名称哈希/版本/只读 count；不读取记录、游标或包体。枚举能力不可用时不猜库名。打开后发生升级竞态会 abort，结束或 8 秒截止时中止自有事务、关闭自有句柄。局部快照不完整时 Diff 标为 unobserved，不推断删除；不同时间的 count 变化也不能解释记录内容。

Timeline 为 1..10000ms 窗口，最多 500 条结构记录：click/pointer/input/change/focus/blur/submit，Mutation 种类/数量/属性名，Error 类别/行列，以及支持时的 Long Task。默认不保存事件正文、输入、文本、URL、错误消息或 rejection 正文。顺序是该页面窗口内的观察顺序，不证明因果。

`--observer-instrumentation yes` 才临时观察窗口内新建 Mutation/Resize/IntersectionObserver 的构造和方法调用。已有实例、callback 执行次数不追踪；不替换 callback、不 disconnect 项目 Observer。只在可安全覆盖数据描述符时包装，最多弱引用 128 个实例；结束后按完整描述符复原。第三方修改或 freeze 导致冲突时不覆盖，残留包装停用并记录 cleanupConflicts，采集失败/CLI 返回 1。初始化异常也清理已经登记的资源。CDP 断开不保证立刻撤销页面内观察；页面窗口的定时 finally 仍负责清理，页面导航/销毁则结束该上下文。

Evidence 可组合以上显式选项；缺失 CDP 保留其它资料。Journey checkpoint 的 capture 也可选择这些 mode、storage 和 timeline；timeline 需额外给 `timelineMs`，可给布尔 `observerInstrumentation`。观察窗口单独运行，不假设其涵盖此前或之后的动作。


## Agent task notes

从 5.0 主 Skill 迁入的任务专属执行提示；从对应任务路由按需阅读，不是普通 Debug 的额外前置流程。

- DOM/layout question: begin with the affected unique root, not an assumed Runtime role or whole page. Use scoped DOM/CSS or `evidence --profile capture`; add `snapshot --only env` only when viewport/provider/context is relevant. If truncated, read the DOM limits/truncationReasons and manifest step coverage, name the missing evidence, then narrow scope if that answers it. Missing data is not an absent node; do not automatically increase depth or collect Full Evidence. Observe original structure before optional Integration interpretation.

- Define DOM contracts by native-owned, third-party-owned and UI-owned nodes, with explicit allowed exceptions. The target project specifies which identities, handlers or relationships must remain stable; UI-owned rebuilds and agreed moves are not automatically compatibility failures. A scoped DOM Diff uses structural addresses, not proven node identity; insertions can shift them. It does not freeze third-party DOM or decide compatibility by itself.
