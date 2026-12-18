# Mod 冲突调查

先确定正在调查的版本、制品、页面和触发条件。实时查询使用[独立的 Chrome](PC_RUNTIME.md) 或指定测试 WebView。Android 传 `--target android:SERIAL/PACKAGE --target-id PAGE_ID`，必要时加 `--webview-socket`。只查一次时，`patch`、`cascade` 和未开启绘制跟踪的 `canvas` 可以省略 `--out`，直接查看终端 JSON。`cascade` 的 `computed` 是计算值，`surface.centerHit` 表示中心点是否命中，`gaps` 列出缺失依据。样式值含链接或无法安全显示时会被省略。下面的例子用 `--out` 把详细记录保存在新目录。开启绘制跟踪必须保存记录。退出 2 表示部分可查，1 表示输入、绑定或执行失败。退出 0 表示完成所选观察，仍需判断业务效果。

## 先在本地试一遍

按 [独立 Chrome](PC_RUNTIME.md) 的 `host start` 打开[信标图层样例](../examples/workshop/layers.html)，使用可见模式。此页自建两个图层，图片由页面本地生成。以下命令里的 `HOST_JSON` 填这个进程输出的绑定文件。

1. 对 `#beacon` 做下方 `cascade` 检查。较早的 `.beacon` 带 `!important`，浏览器显示橙色。选中的样式节点自述 `coast-light`。在本机生成相同的标识摘要可用 `node -e "console.log(require('node:crypto').createHash('sha256').update('coast-light').digest('hex'))"`。比较 `ownerHash` 和下一步的 `modNameHash`。
2. 对 `#chart` 做下方只读 `canvas` 检查。预期两个图层均为 `available`。运行临时跟踪命令，看到 `watching` 后点击一次 **Redraw**。应看到一次清除、两次绘图，图层候选分别为 0 和 1。
3. 点击 **Try missing beacon**。样例向自己的回环主机请求一张故意缺失的图片。等提示变为 1 / 2，再用新目录只读采集。上层图片应不可用，HTTP 状态为 404。下层图片仍在。点击 **Redraw** 恢复。未启动本地服务时不启用缺图按钮。

## 怎样看待两项修改互相覆盖

例如一条替换规则在当前正文里命中 0 次，面板颜色也没变。先区分能观察到的几件事。

1. 打开 `patch.json`。`observations.patchCalls` 是已记录的补丁调用数。无可关联的观察窗口时为 `null`。`changedAtBoundary` 统计所选正文摘要改变的次数，`unknownBoundaries` 是缺少前后摘要的次数。`differentFromStory` 统计方法返回时的摘要与当前正文不同的次数，可逐项查看 `chain.events[].matchesCurrentText`。异步完成顺序可能不同，摘要相同也不能排除写后还原。逐条规则的运行次数和实际命中仍未知。
2. 查 Widget 的声明、注册状态和可读的 `handlerHash`。处理函数源码摘要变化可提示另一次注册。读取时不调用处理函数或它的访问器。共用模板的函数可能同摘要而捕获了不同变量，不能反查成某份 Widget 的身份。
3. `cascade.json` 的 `surface` 分开报告布局面积、浏览器可见性检查、视口相交及中心命中。计算颜色相同，元素仍可能隐藏或被覆盖。中心命中受 `pointer-events` 影响，不单凭它证明实际像素或用户可达性。
4. 如果怀疑两个组件反复触发对方，在受控副本上配合 [`star watch`](STAR.md#看触发前后的线索)，比较同一操作在双开和关闭一侧时的表现。用实际的文档身份区分各次记录，保留当时的输入与上限。只有频率或静态命中时，触发来源仍未知。

## Passage、Widget 和替换规则

只想检查一处看似失效的替换时，准备一个小文件 `checks.json`，按数组顺序列出要查的文本。可从已审的规则里摘出查找字段。

```json
[
  {"findString": "Beacon Bay"},
  {"findRegex": "reading\\s+[0-9]+", "flags": "i"}
]
```

```sh
node scripts/dol-dev.cjs audit --mode patch --passage Station --file passage.txt --rules checks.json --out artifacts/prior
node scripts/dol-dev.cjs audit --mode patch --passage Station --target chrome:HOST_JSON --rules checks.json --out artifacts/live
node scripts/dol-dev.cjs audit --mode patch --passage Widgets --widget meter --target chrome:HOST_JSON --out artifacts/widget
node scripts/dol-dev.cjs audit --mode patch --passage Station --input artifacts/capture/integration-0.json --out artifacts/history
```

- `--file` 只读调用者选定的单篇 UTF-8 纯文本，最多 128 KiB。使用前自己核对文件、阶段和 Passage 的对应关系。`--target` 读当前 Story 的同名正文，也检查 `getWidgets` 或 `getAllWidget` 独立表。只取一篇，最多 131,072 个 UTF-16 代码单元。`patch.json` 只保存正文摘要。`--input` 单独解释原有 Evidence 文件，不能和当前目标、规则或另一份正文拼接。
- `rules` 对同一输入分别查找，显示从 0 起的序号、查询摘要和不重叠出现次数。`zeroOnSelectedText` 可快速定位该文本里的零命中。最多 32 条，单条 256 字符，可选正则标志 `gimsu`，总是查全部。单条正则最多运行 200 ms，整批从扫描开始共享 1 秒正则预算。额度耗尽后，未执行的正则标记为 `budget-exhausted`，字面量仍继续核对。超过 4,096 次、超时、额度耗尽或读不到输入时，次数返回 `null`。不执行替换、回调或第三方脚本。成功替换后的正文也可能已经搜不到旧字串。只有实际执行时计数才能填 `executionMatches`，这里保持未知。
- `--widget` 分别给出当前所选正文中带引号的 Widget 声明线索和运行时 `Macro.has` 注册结果。注释、动态生成、重名以及其他宏实现需要另查。不能仅凭这两项认定当前 handler 来自哪一份声明。

若目标早已装有经过审查的[启动探针](../examples/patch-provenance/README.md)，实时查询同时读取同一文档的记录。命令不会安装、重启、停止或重放它。检查 `chain.events` 的方法入口序号、Mod 名称摘要、完成阶段和所选资源前后字节摘要。`lastPublicationMatches` 只比较最后一次观察到的同步发布所携带的资源和此刻 Story 的文本。摘要差异还可能来自后续处理或换行转换。

记录上限 16 项。无探针时当前正文仍可查，旧文档、方法身份不符时不关联。筛选、丢失、未结算、摘要缺口和恢复冲突会写入 `gaps`。进入顺序不保证异步完成顺序。即使每项都读到，也不能排除窗口外写入。详见[采集边界](knowledge/patch-capture-boundary.md)。

## 样式覆盖

```sh
node scripts/dol-dev.cjs audit --mode cascade --target chrome:HOST_JSON --scope "#add" --property color --out artifacts/color
```

选择主文档中的唯一元素和普通 CSS 属性，优先使用长属性。`cascade.json` 分开列出浏览器计算值和匹配的作者声明。按样式表序号和规则索引定位，`sheet=-1` 表示内联。`ownerHash` 是样式节点自述的 `data-mod` 摘要，`sheetIdHash` 是节点 ID 摘要，仍需用实际加载的制品验证。工具不把自述当作责任归属。

在普通复合选择器、优先级和顺序都可比较时，`likelyDeclaration` 给出候选数组下标。层、跨域不可读规则、动画、复杂选择器、间接取值或无直接声明时，先查 `gaps` 和浏览器计算值。最多遍历 256 张样式表、5,000 条规则、64 条匹配声明。会略去 URL 和复杂值。用户样式、浏览器默认样式、继承、字体替代和合成效果仍需在目标上检查。所有输出仅供本机调查，分享前检查。

## 画布与图层

```sh
node scripts/dol-dev.cjs audit --mode canvas --target chrome:HOST_JSON --scope "#chart" --out artifacts/paint
node scripts/dol-dev.cjs audit --mode canvas --target chrome:HOST_JSON --scope "#chart" --model Renderer.current --observer-instrumentation yes --test-environment yes --milliseconds 5000 --out artifacts/draws
```

先选择主文档中唯一的 Canvas。第一条只查看现有数据，不调用 `getContext`、不取像素、不触发绘制。打开 `canvas.json`，按以下顺序排查。

1. `model` 为 `bound` 时，工具找到了有 `layers` 且画布或 2D 上下文指向所选元素的唯一对象。默认尝试 `Renderer`、`Renderer.current`、`Renderer.lastModel`、`CanvasModel`、`CanvasModel.current` 和元素自己的 `model`。也可以用 `--model` 给出经核对的全局数据路径，最多六段。只取自有数据属性，不调用 JS 访问器或项目方法。项目把对象藏在闭包内、字段不同或多个模型指向同一画布时，保留未知。
2. `layers` 按观察开始时的数据顺序记录最多 128 层。`modelSource` 表示匹配的入口。只有具体数据对象与画布的对应关系成立，才会标为 `bound`。核对 `z`、可见性声明、位移、亮度、混色和透明度。层名、过滤器名、资源地址和自述 Mod 名仅保留摘要。模型声称的资源和浏览器实际选用的资源可能不同。`image.status` 根据图片的 `complete` 和自然尺寸判断。没有可用尺寸不能直接断定解码失败。只有唯一一条同地址的 Resource Timing 能读到 HTTP 状态时才写 `httpStatus`，404 是请求线索，不能直接认定哪一个 Mod 出错。
3. 需要看后续绘制时才使用第二条。在独立可丢弃的测试副本中等 `watching` 后触发操作。100 至 10,000 ms 内临时观察 `drawImage`、`fillRect`、`putImageData`、`clearRect`。已知目标 context 时仅包装该对象。否则临时包装当前文档的 2D 原型，其他画布调用也会经过包装，但只记录选定画布。诊断可能改变方法身份和运行耗时，不能用来测帧率。不能接受触及原型时仅用第一条。
4. `draws` 最多保留前 128 次。`layerCandidates` 按图片对象身份与起始模型对应。一次调用返回不能证明有可见像素。缓存方法、旧调用、离屏合成、WebGL 和其他绘图方法不在覆盖范围。`finalComposition` 保留未知。核对 `gaps`、`dropped` 和 `cleanup`。退出时按原描述符恢复，发现他人替换时保留他人方法且退出 1。连接中断后页面有超时恢复，页面暂停可能延迟它。清理未核实时停用这一测试副本。

如果 `drawImage` 有记录，画面却没变，再用 `audit --mode cascade` 核对同一画布的 `surface`，并对照前后截图。中性 Chrome 对照里，同一图层先反色，再在不透明遮挡下重绘。画布内部已经从白变黑，两次浏览器截图却完全相同。移开遮挡后才重新看到黑色。

自建页面已验证缺图、解码失败、缓存图层、过滤器、遮挡、重绘与恢复冲突。Android 17 的游戏测试包起始页只读确认了模型与隐藏画布的对象关系，未追踪真机绘制或验证像素。

### 模型超过 128 层怎么办

先看终端的 `layerWindow`。`total` 是本次读取时模型的总层数，`offset` 是从零开始的首层序号。`nextOffset` 有值时，把该数字传给 `--layer-offset` 并改用新输出目录。下面的命令从第 129 层开始，需将 `#chart` 换成实际的大模型画布。

```sh
node scripts/dol-dev.cjs audit --mode canvas --target chrome:HOST_JSON --scope "#chart" --layer-offset 128 --out artifacts/paint-128
```

每次最多看 128 层。单次未覆盖全部模型时仍为 `partial`，退出 2。只在同一文档、同一画布和未改变的图层顺序下比较，连续读取并不构成一次原子快照。层序号和绘制候选保留模型中的原始索引。只有本次采集范围内的图层参与绘制匹配，其他层也可能使用同一张图。

- `declaredShown` 只统计本段 `show === true` 的层。`hasArea` 只看目标矩形有没有面积，无法判断遮挡。
- `imagesAvailable` 统计有自然尺寸的图片元素。渲染器也可能直接用画布保存素材。`sourceCanvases` 和 `cachedCanvases` 分开统计原画布和处理后的画布。原始素材能否解码仍可能是 `unknown`。
- 在 `canvas.json` 里，`image.surface` 和 `cachedSurface` 给出画布尺寸。`imageSrcMatches` 比较声明地址与层记录的来源，`cacheMatches` 比较可核对的 Renderer 缓存对象。缺少对应依据时保留 `null`。绘制调用可以与两个画布对象比对，不读取其像素。
