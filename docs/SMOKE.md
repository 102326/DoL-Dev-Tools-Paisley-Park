# 一组隔离试玩检查

先用 [Coast survey](../examples/workshop/panel.html) 中性夹具和[两条示例](../examples/workshop/smoke.json)熟悉结果。准备新的输出目录名，确保父目录已存在。真实执行只允许使用没有正式存档或云同步、可以丢弃的独占测试副本。核对[场景限制](STAR.md)，不要在玩家页面上关闭保护或清除数据。

## 先检查计划

```sh
node scripts/dol-dev.cjs play smoke --plan --file examples/workshop/smoke.json --out artifacts/plan
```

此命令只查本地文件。先看 `manifest.json` 的条目、操作类型和 `requiresMetrics`。校验计划时不连接页面，无法确认字段、目标、胶囊签名或实际结果。

## 再跑现场

依照[独立 Chrome 说明](PC_RUNTIME.md)使用 `host start` 打开 `panel.html`，让该进程继续运行。另开终端，将 `HOST_JSON` 换为该实例的绑定文件。使用示例中的九宫格前，给 `DOL_PYTHON` 指定装有 Pillow 的 Python，确保没有其他视口覆盖。

```sh
node scripts/dol-dev.cjs play smoke --file examples/workshop/smoke.json --target chrome:HOST_JSON --test-environment yes --exclusive-metrics yes --out artifacts/first-run
```

先看根目录的 `manifest.json`。第一条点击 Next point，等 North 显示，读数须保持不变。第二条复用 [station.json](../examples/workshop/station.json)，点击 Log reading，读数应从 41 变为 42。打开 `case-2/sheet/contact-sheet.png` 看布局，再看 `sheet-state-diff.json` 确认采样结束后变量符合要求。视口恢复和自动检查通过都不能替代对图片的人工判断。

## 写自己的用例

```json
{
  "cases": [{
    "name": "log-reading",
    "stage": { "passage": "North", "set": { "$readings": 41 }, "expect": { "$readings": 41 } },
    "paths": ["$readings"],
    "action": { "type": "web-click", "selector": "#add" },
    "expect": { "$readings": 42 }
  }]
}
```

1. 一次 1 至 12 条，用不同的简短英文名、数字、连字符或下划线标识。每条选 `stage` 或 `capsule` 其中一项。`stage` 可内嵌[场景配方](STAR.md)或引用 JSON 文件，`capsule` 只能引用同一活文档内的原始独立胶囊。用计划文件所在目录及其子目录下的相对路径，分隔符用 `/`。不会读写 GER Store 或接管 GER 回执。随 `stage` 需要保留的受支持 UI 偏好可用 `--prefs theme` 指定，胶囊用自身的键。
2. `stage.expect` 检查进入后的值。每条在进入或回场前启动 [watch](STAR.md)，确认落地后才建立[变量基线](STATE_DIFF.md)。各条共享同一文档。仅预置指定字段，不会初始化所有数据。需要相同起点的用例应指定同一已验证的胶囊或写明全部相关前提。
3. `paths` 为保护范围，省略时按默认限制读取整个变量树。`ignore` 可显式指定计时等噪音路径的数组，默认不忽略。无法完整覆盖保护范围时停止。过滤只影响变量对比，实际派发前仍要求刚刚核对过的回合和可见状态没有漂移。`expect` 列出操作完成后要满足的标量值，只有这些确切路径可以改变。其他被观察到的净变化均需调查。无操作时同样可以检查结果、等待条件或采样。
4. `action` 最多一项，支持 [web-click 和 web-input](ACTIONS.md)。必须指定 `expect` 或 `waitFor`，如果操作前所有条件就已满足，会停在 `SMOKE_ALREADY`。异步业务用 `"waitFor": {"selector":"#done","condition":"visible","timeoutMs":2500}` 一类条件，沿用 Journey 的 `exists`、`visible`、`hidden`、`absent` 和 1 至 10,000 ms 超时。信号首次成立后继续观察约 950 ms，再读变量和条件。短暂出现后消失的信号不能通过。计时从开始等待算起，信号返回时已经过期也算超时。时间窗外的回调和先改后还原的写入仍可能漏掉。
5. 需要[九宫格](VIEWPORT.md)时加 `"sheet": true` 和命令行 `--exclusive-metrics yes`。没有九宫格时省略该选项，无需 Pillow。记录每格的横向溢出量。先确认视口恢复，再核对状态和完成条件。

## 中断后看哪里

- `plan.json` 是脱敏的执行摘要。`case-N/entry` 保留该项进场或回场的独立证据。`action-intent.json` 表示可能派发，`action-readback.json` 表示收到响应并独立读回，`state-diff.json` 给出净变化和从零开始的未满足断言序号。`incident` 保存首个症状。输入胶囊单独保留，不要用事故诊断文件替代。
- 首个问题会阻止后续用例。退出 0 对应离线 `planned` 或所选检查 `passed`，2 对应发现异常、覆盖不足或断言未成立，1 对应输入、环境、取证或结果未确认。`unsettled-state-diff.json` 仅在原文档仍可读时尽力补采，不能结清 `unknown`。无最终记录时也不要假定未执行。核对原目标和实际业务结果，工具不自动重试、跳回或回滚。
- 输出和计划可能含有私有变量值、场景胶囊、截图、来源摘要或用户输入，仅留在授权环境。计划文件本身必须逐项审阅。设备实测时换用 `--target android:SERIAL/PACKAGE --target-id PAGE_ID`，另外核对独立用户、进程、Socket 和 WebView。中性 Chrome 结果只覆盖对应合同。
