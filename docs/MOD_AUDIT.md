# Mod 冲突调查

先确定正在调查的版本、制品、页面和触发条件。实时查询使用[独立的 Chrome](PC_RUNTIME.md) 或指定测试 WebView。Android 传 `--target android:SERIAL/PACKAGE --target-id PAGE_ID`，必要时加 `--webview-socket`。以下命令使用已有父目录和全新输出目录。退出 2 表示部分可查，1 表示输入、绑定或执行失败。退出 0 表示完成所选观察，仍需判断业务效果。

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
- `rules` 对同一输入分别查找，显示从 0 起的序号、查询摘要和不重叠出现次数。`zeroOnSelectedText` 可快速定位该文本里的零命中。最多 32 条，单条 256 字符，可选正则标志 `gimsu`，总是查全部。每条正则有 35 ms 预算。超过 4,096 次、超时或读不到输入时返回 `null`。不执行替换、回调或第三方脚本。成功替换后的正文也可能已经搜不到旧字串。只有实际执行时计数才能填 `executionMatches`，这里保持未知。
- `--widget` 分别给出当前所选正文中带引号的 Widget 声明线索和运行时 `Macro.has` 注册结果。注释、动态生成、重名以及其他宏实现需要另查。不能仅凭这两项认定当前 handler 来自哪一份声明。

若目标早已装有经过审查的[启动探针](../examples/patch-provenance/README.md)，实时查询同时读取同一文档的记录。命令不会安装、重启、停止或重放它。检查 `chain.events` 的方法入口序号、Mod 名称摘要、完成阶段和所选资源前后字节摘要。`lastPublicationMatches` 只比较最后一次观察到的同步发布所携带的资源和此刻 Story 的文本。摘要差异还可能来自后续处理或换行转换。

记录上限 16 项。无探针时当前正文仍可查，旧文档、方法身份不符时不关联。筛选、丢失、未结算、摘要缺口和恢复冲突会写入 `gaps`。进入顺序不保证异步完成顺序。即使每项都读到，也不能排除窗口外写入。详见[采集边界](knowledge/patch-capture-boundary.md)。

## 样式覆盖

```sh
node scripts/dol-dev.cjs audit --mode cascade --target chrome:HOST_JSON --scope "#add" --property color --out artifacts/color
```

选择主文档中的唯一元素和普通 CSS 属性，优先使用长属性。`cascade.json` 分开列出浏览器计算值和匹配的作者声明。按样式表序号和规则索引定位，`sheet=-1` 表示内联。`ownerHash` 是样式节点自述的 `data-mod` 摘要，`sheetIdHash` 是节点 ID 摘要，仍需用实际加载的制品验证。工具不把自述当作责任归属。

在普通复合选择器、优先级和顺序都可比较时，`likelyDeclaration` 给出候选数组下标。层、跨域不可读规则、动画、复杂选择器、间接取值或无直接声明时，先查 `gaps` 和浏览器计算值。最多遍历 256 张样式表、5,000 条规则、64 条匹配声明。会略去 URL 和复杂值。用户样式、浏览器默认样式、继承、字体替代和合成效果仍需在目标上检查。所有输出仅供本机调查，分享前检查。
