# DoL Dev Tools — Gold Experience（黄金体验） — Viewport Matrix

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
node scripts/dol-dev.cjs audit --mode contact-sheet --target "chrome:$HOST_JSON" --test-environment yes --exclusive-metrics yes --out layout-check
```

计划模式离线可用。拼图复用 [PNG 比较](DIAGNOSTICS.md#dom-与视觉比较) 的可选 Python 3 与 Pillow 环境。需要指定解释器时设 `DOL_PYTHON`。先检查依赖，再调整视口。实际运行保存九份原尺寸截图、`manifest.json` 与 `contact-sheet.png`。拼图只读本地文件，逐格校验大小和摘要。截图和总图可能含私人信息。

这里使用 CSS 布局视口和根字号，像素比固定为 1。固定像素字、不继承根字号的组件、真实系统字体缩放、移动端输入与设备性能都需独立核对。标注的横向多出像素来自根元素布局宽度。动态内容按先后采集，不会暂停动画或应用。

只有实际尺寸和字号符合请求、九格采集成功、逐次样式清理及原始视口复核成功，才生成总图。网页锁定字号、导航、重建文档、清理冲突或采集中断时保留部分证据。检查最后一格和 `cleanup`。进程意外中断后，若原文档仍在且有本次残留样式，可用 [`inject --revert`](PREVIEW.md) 指定该格的 `*-style` 目录。不要用新页面替旧操作声明已恢复。Android 测试还需要准确的 `--target-id` 与设备端对 metrics 的实际支持。
