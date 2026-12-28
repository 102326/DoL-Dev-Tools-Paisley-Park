# 监看偶发异常

在自有、可丢弃且不接触正式存档或云同步的测试副本上使用。先建好 `artifacts` 输出父目录。按 [PC Chrome](PC_RUNTIME.md) 启动独立实例，记下输出的 `hostFile`。Android 要另外核对测试包、用户、进程、WebView 和页面，使用 `--target android:SERIAL/PACKAGE --target-id PAGE_ID --test-environment yes`。只给调试端口不能运行这些命令。

## 等待偶发故障

```sh
node scripts/dol-dev.cjs star watch --target chrome:HOST_JSON --seconds 120 --out artifacts/incident-01
```

输出父目录须存在。看到 `watching` 后手动操作，或在另一个终端使用绑定同一页面的 [`play action`](ACTIONS.md)。默认等待 60 秒，可选 1 到 3600 秒。结束后需要再次监看时用新目录。

**还没操作就捕获了错误？** 先保留这次结果，核对页面是否仍是原文档。待启动过程结束后，换一个输出目录重新监看，看到 `watching` 再操作。比较触发时点和调用位置。若原有报错再次抢先触发，本次没有覆盖后续操作，不能据此判断改动是否引入新错误。

- 正常到期或收到可处理的中止信号，未捕获异常时退出 0，输出 `quiet`，不创建事故目录。浏览器自身的 Profile 和单独执行的命令仍有自己的写入。
- 首个事件和截图都已保存时退出 2。无需游戏引擎或存档。查看 `manifest.json`、`incident.json` 和 `screenshot.png`。脚本错误、未处理的 Promise 拒绝和 `console.error` 分别记录。先看类型、脚本 ID、从 1 开始的行列和来源摘要。没有堆栈时不推断出错位置。
- 捕获不完整、输出被占用或绑定变旧时退出 1。截图失败时仍保存事件和标有 `partial` 的清单。不能把另一个页面补拍的图当作原始现场。

**网页弹窗阻塞了采集时**，如果收到绑定主框架的弹窗事件，监看会停止等待页面响应并以退出码 1 保存部分记录。先看 `incident.json` 中的 `trigger`。首个事件是弹窗时，`kind` 为 `page-dialog-opened`，`dialogType` 给出类型，`clock: node` 表示收到事件的本机时间。已有更早事件时，保留原触发原因，另列 `dialog`。若弹窗是在保存首个事件、等待截图时才出现，`dialog` 位于 `manifest.json` 中。清单以 `WATCH_DIALOG_OPENED` 说明缺失原因。此时没有事故截图。监看不记弹窗正文，不会回答或重放操作。页面被阻塞时，已安装的页面监听器要等脚本恢复运行并到期后才会清理。

缺少主框架标识、监看开始前已弹出或连接已断开时，工具可能收不到事件。先检查原页面，再看[动作记录](PC_RUNTIME.md#动作与结果)。超时不能证明操作没有生效。

只监看绑定的主文档。启动前已有的报错、其他框架及 Worker 不在覆盖范围。页面里最多保存 15 个交互事件，工具进程里最多保留 15 条控制台摘要。默认不记输入值、按键内容、原始日志、选择器或完整 URL。结构路径按兄弟序号计，不能作为可执行脚本。快速连续事件、浏览器断线和阻塞都可能丢失线索。

工具约每 420 毫秒抽查一次可见主页面。就绪后连续至少 800 毫秒无可见文本和常见控件，或横向宽度同时超出视口 40% 和 128 CSS 像素，会触发截图。横向画廊、纯背景画面或加载动画可能需要人工排除。截图和后续采集与触发时间有间隔。命中只能说明观察到了症状，不能单独证明原因、业务失败或复现成功。

## 看触发前后的线索

先看终端的 `trigger` 和 `clues`，再按 `evidence` 打开 `incident.json`。内容留在本机。`before` 和 `after` 是触发附近实际拿到的两次观察。缺失的一侧为 `null`。两次观察之间的短暂变化可能漏掉。

- `focus.id` 只在这次监看内标识同一节点。`passage` 是当前正文节点或其 `data-passage` 变化的序号，0 表示没有找到唯一正文。重绘也能换序号。`navigation` 记录当前文档的导航类型，不能说明谁触发了后续刷新。
- `steps` 里的点击会检查事件目标的中心。`other` 表示中心落在别的元素上。子节点算命中，命中与否都不能代替实际点击结果。程序触发的事件另标 `trusted: false`。
- `mutation-burst` 记录短时间内的大量变化。最近至多保留 12 个非空的 250 毫秒窗口，`slot` 从监看启动起编号。连续三个窗口各有至少 128 条子节点或 class/style 修改，且每窗涉及至少两个节点时提示。每窗至多计 1024 条，取前四个不同节点编号。没有 MutationObserver 时 `mutations` 为 false。批量渲染也可能触发，不能凭次数追责某个 Mod。
- 若 `clues.repeatedCallSite` 为 true，打开 `reentry`。只有同一同步调用栈中三个连续帧出现 A → B → A 的脚本 ID、行列位置，才记录这一线索。来源限已收到的异常和警告、断言、跟踪或错误。密集日志可能挤掉事发前的记录，工具额外保留上次取样的一份重复位置。两个交替出现的日志不能建立这条关系。普通递归也可能命中，异步回调则可能没有完整栈。结合[冲突调查](MOD_AUDIT.md#怎样看待两项修改互相覆盖)做单侧对照。
- `probe-lag` 表示 Node 端等了至少 1250 毫秒才收到答复或失去联系。`elapsedMs` 含身份核对、连接和页面响应，不代表帧耗时。`clock: node` 的时间不要和设备时钟直接比较。失联时 `manifest.json` 的 `screenshotReason` 说明为何没有截图。先核对原目标，显式绑定新文档后才能重新观察。

截图可能含私人内容，整个目录留本机。正常退出移除临时监听器，进程中断时页面有超时清理。页面被暂停时计时器也可能延迟，已失去绑定的监看不会自动接管新文档。

Android 若提示 `ANDROID_DOCUMENT_CHANGED`，即使应用进程和页面 ID 还在，也要重新绑定并等待游戏内容就绪。`ANDROID_TARGET_CHANGED` 则需要先核对进程和调试连接。不要用新页面补写旧记录或重放结果未确认的操作。

## 试一次中性页面

先建好 `artifacts`，把 `CHROME` 设为 Chrome 可执行文件的绝对路径。打开自带的 [Coast survey](../examples/workshop/panel.html)，保留启动终端。

```sh
node scripts/dol-dev.cjs host start --file "$PWD/examples/workshop/panel.html" --chrome "$CHROME" --port 18762 --mode visible --out artifacts/owned-panel
```

在第二个终端运行上面的监看命令，用 `hostFile` 的实际路径替换 `HOST_JSON`。等到 `watching` 后点 **Simulate alert**，或在另一终端执行下列命令。`incident.json` 应记录 `console.error` 和此前的点击。结束后在启动终端按 Ctrl+C。

```sh
node scripts/dol-dev.cjs play action --target chrome:HOST_JSON --test-environment yes --file examples/workshop/signal.json --out artifacts/signal
```

## 借用原任务的目标

任务正等候决策、原租约仍有效、允许调试且同一目标没有未决操作时，可以将 `--target chrome:HOST_JSON` 换成 `--goal DIR --test-environment yes`。两者不能混用。监看不续租、不消耗动作预算、不提交决策。若任务或目标已经改变，先用 [`play status`](GAMEPLAY.md#接手时先看什么) 核对。
