# DoL Dev Tools — Gold Experience — Viewport Matrix

`audit --mode viewport` 在调用者选定的本地 CDP page 上执行 1..6 个视口配置，逐例保存 scoped DOM、CSS 和私有 PNG。它检查浏览器布局，不模拟完整实体设备、系统字体、触摸、GPU 或 Android 生命周期。

```json
{"schemaVersion":1,"baseline":"none","scope":"#passages","profiles":[{"name":"phone","width":360,"height":640,"deviceScaleFactor":1,"mobile":false},{"name":"tablet","width":800,"height":1000,"deviceScaleFactor":1,"mobile":false}]}
```

```powershell
node scripts/dol-dev.cjs audit --mode viewport --file viewport.json --out artifacts/viewport-plan --plan
node scripts/dol-dev.cjs audit --mode viewport --file viewport.json --target chrome:HOST_JSON --out artifacts/viewport-run --test-environment yes --exclusive-metrics yes
```

执行前，调用者必须确认目标是测试环境、没有已有 device metrics override，也没有其它客户端同时修改 metrics。`baseline:none` 是声明，工具不能读取并恢复任意已有 override；观测 innerWidth 也不能证明原设置为空。计划检查不连接设备或改 metrics。

范围必须唯一；宽高 240..2560、scale 0.5..3、物理像素乘积 ≤800万。每例失败即停止；已成功资料保留，禁止覆盖输出。JSON 经过共享脱敏，PNG 仍需人工检查。完整采集不自动判布局或兼容通过；mobile=true 时实际布局宽度也可能与请求不同，记录观察结果供复核。

正常结束/失败的 finally 在原 CDP session 上调用 clearDeviceMetricsOverride，并读取恢复后的视口与开始观测比较。命令确认、观测匹配和真实原设置恢复是不同证据。连接丢失、进程终止或竞争设置可能留下未知状态；不新建 session 重试恢复。初始 manifest 在改变前保存 cleanup unknown，恢复不明或观测不匹配最终为 partial。

已在受控桌面浏览器完成三种宽度采集和恢复观测；这不是 DoL 实体设备矩阵验收。物理设备/版本矩阵使用 [ACTIONS](ACTIONS.md) 中的显式目标 matrix，每台设备单独核对。

## 一张图检查九种布局

`audit --mode contact-sheet` 固定三列布局和三行字号。手机竖屏为 390×844，平板横屏为 1180×820，桌面为 1440×900。每列从该视口实际根字号起算，依次采集 100%、120%、150%。观察某张截图能否同时看到关键操作，检查变窄时的遮挡和横向溢出。可以用 [中性面板](../examples/workshop/panel.html) 按[独立 Chrome 步骤](PC_RUNTIME.md)试跑。

```sh
node scripts/dol-dev.cjs audit --mode contact-sheet --plan --out sheet-plan
node scripts/dol-dev.cjs audit --mode contact-sheet --target "chrome:$HOST_JSON" --out layout-check
```

独立 Chrome 的九宫格可以省略两个确认参数。请独占页面并关闭其他视口模拟，运行结束会清除本次模拟，无法恢复其他工具的覆盖值。Android 采样时需要 `--target-id ID --test-environment yes --exclusive-metrics yes`，并使用 `--renderer chrome:HOST_JSON` 指定电脑上由 [host start](PC_RUNTIME.md#启动与资源) 启动、仍在运行的独立 Chrome。可用中性面板启动该浏览器。它只负责拼图，不参与 WebView 测量。自定义 `--mode viewport` 的参数不变。

计划模式离线可用。实际运行先保存九张原图与 `manifest.json`，清除模拟并核对原视口。拼图前逐张检查名称、尺寸和 SHA-256。工具在独立 Chrome 的临时隔离页面内排版，确认图片全部解码且布局完整后，生成 `contact-sheet.png`。原图不会交给被测页面，输出仍须保密。若拼图或清理失败，查看原目录的清单和原图。

此分支的九宫格不需要 Python 或 Pillow。[两张 PNG 的像素差异比较](DIAGNOSTICS.md#dom-与视觉比较)仍可选用 Python 和 Pillow。

终端的 `review` 按截图文件名列出值得先看的格子。`scrolledOrOutside` 表示有首屏外或可滚动区控件的格子数，这类布局本身可以很正常。`limited` 标出采样有缺口或截图前后线索发生变化的格子数。`complete` 指图片和清理完成。

| 图上标记 | 复核方法 |
| --- | --- |
| CLIP 橙框 | 祖先的 hidden 或 clip 边界可能切掉控件，查看父容器尺寸和溢出规则。 |
| MISS 红框 | 控件中心命中了其他元素，核对遮挡、指针事件及实际可点区域。 |
| OFF / SCROLL | 控件没有完整进入视口或被可滚动祖先裁切，先核对能否正常滚到。 |
| +px | 根布局有横向超宽。超宽为零时仍要看其余标记。 |

`manifest.json` 的 `profiles[].samples[].controls` 记录各项计数和最多 8 条优先复核位置。`address` 从 body 的 0 开始按子元素序号定位，`rect` 依次为左、上、宽、高。沿用命中检查器的 200 节点和 8 层上限。未进入 iframe 或 Shadow DOM，不滚动、不试点。遇到变换、固定定位和动画时，矩形与一次中心命中只能提供线索。前后记录变化的格子不画框。原始 PNG 不加标注。

这里使用 CSS 布局视口和根字号，像素比固定为 1。固定像素字、不继承根字号的组件、真实系统字体缩放、移动端输入与设备性能都需独立核对。标注的横向多出像素来自根元素布局宽度。动态内容按先后采集，不会暂停动画或应用。

只有实际尺寸和字号符合请求、九格采集成功、逐次样式清理及原始视口和页面滚动位置复核成功，才生成总图。网页锁定字号、导航、重建文档、清理冲突或采集中断时保留部分证据。检查最后一格、`cleanup` 和 `observedScrollRestored`。滚动复核只覆盖原文档窗口，不能证明内层滚动区也已恢复。进程意外中断后，若原文档仍在且有本次残留样式，可用 [`inject --revert`](PREVIEW.md) 指定该格的 `*-style` 目录。不要用新页面替旧操作声明已恢复。Android 测试还需要准确的 `--target-id` 与设备端对 metrics 的实际支持。
