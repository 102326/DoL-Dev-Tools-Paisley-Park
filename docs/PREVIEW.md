# 在隔离页面预览样式

用 `inject` 比较同一份已绑定文档。工具保存页面的两张 CDP 截图，在本机生成可离线拖动的 `compare.html`。页面上的 Token 或布局会暂时改变。要把修改交给玩家，还需编辑实际源码、构建并按[原工程流程](DEVELOPMENT_FLOW.md)验证加载。

## 第一次预览

先建好 `artifacts` 输出父目录。使用 Node 26 和一个自有的[独立 Chrome](PC_RUNTIME.md)。例如在工具根目录执行以下命令，`CHROME` 换成已安装的可执行文件绝对路径。保留第一个终端，第二个终端在同一目录使用启动结果中的 `hostFile`。工具会核对独立 Chrome 的实例、页面和文档。旧写法附带的 `--test-environment yes` 仍可用。

```sh
node scripts/dol-dev.cjs host start --file "$PWD/examples/workshop/index.html" --chrome "$CHROME" --port 18767 --mode visible --out artifacts/owned-demo
```

新建 `preview.css`，内容如下。

```css
#fixture button {
  width: 48px;
  height: 48px;
  background: #289576;
  border-radius: 12px;
}
```

```sh
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --css preview.css --out artifacts/preview
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --revert artifacts/preview --out artifacts/reverted
```

在第一条命令后先确认按钮大小与命中范围。打开 `artifacts/preview/compare.html`，可拖动、用方向键移动或点两侧按钮切换整幅图。第二条命令核对原始节点与样式规则，移除这一次的样式，并单独保存撤销前后的对比。浏览器与服务器由启动终端按 Ctrl+C 结束。输出和独立 Profile 留在本地。

也可以用[隔离试玩样例](STAR.md#试一次中性页面)中的 `panel.html`。在该页面的目标上将 `--css preview.css` 换成 `--css examples/workshop/night.css`，拖动拉帘查看日间和夜间两套配色。

## 边改边看

在独立 Chrome 的第二个终端加 `--watch 300`，保持当前页面，修改并保存 `preview.css`。已绑定的页面会就地换样式。需要预览动态 WebP 时，也可同时指定 `--asset`、`--token`，见下方示例。

```sh
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --css preview.css --watch 300 --out artifacts/continuous
```

- `--watch` 接受 1 到 3600 秒。只在自己控制的测试页上使用，监听期间写入这几个文件的内容也会进入页面。不要让未审查的下载或构建覆盖它们。Android 继续用单次预览。
- 如果在第一轮样式生效前就停止监听，`PATCH_WATCH_STOPPED` 表示这次还没有注入样式。要继续预览，请换一个新的输出目录启动。
- 看到 `watching` 后开始编辑。程序合并保存通知，短暂等候，复读样式和图片。内容一致才替换，未变的内容不会重复注入。分段写入间隔过长时，中间版本也可能生效。浏览器会忽略不认识的声明，`updated` 仅说明样式已换入。
- 文件未写完、无法读取或浏览器拒绝图片时，`rejected` 表示保留上次预览。修好后再保存即可。最后一次输入无效或来不及应用，命令以非零退出。查看 `manifest.json` 的 `lastTicket` 和 `lastInput`，`compare.html` 只比较开始前和最后一次已应用的画面。
- 到时或收到 Ctrl+C 后，程序检查并撤下仍归本次所有的样式。换页、样式节点或规则被别人修改时会停下。若强制中断，先看每个 `revision-NNNN` 目录的意图和回执。确认原文档中仍有对应样式时，可用 `--revert artifacts/continuous/revision-NNNN` 配合新的 `--out` 单独撤销。不要把重载后的新页面当作旧预览的清理证明。

## 使用本地图片

```sh
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --asset layer.webp --token wallpaper --css layer.css --out artifacts/layer-preview
```

`layer.css` 可写 `body { background-image: var(--wallpaper); }`。如果现有主题使用同名根变量，可省略 `--css`。省略 `--token` 时提供 `--ge-asset`。仅接收本地 PNG/WebP，最大 2 MiB。图片会以内联数据提供，动态图片截到的是当时的一帧。样式采用浏览器实际级联，注入成功不保证声明命中。

- CSS 仅限已审阅的本地 UTF-8 文件，最大 128 KiB。支持转义选择器、`content: "\2022"`、`url(#mask)` 和内联图片，例如 `url("data:image/svg+xml,%3Csvg/%3E")`。拒绝空字节、`@import`、相对或外部地址及 `image-set()` 等可间接加载资源的函数。样式可能触发布局、动画或项目自己的脚本，不能把检查当作沙箱。
- 在授权的 Android 测试 WebView 上，换用 `--target android:SERIAL/PACKAGE --target-id ID --test-environment yes`。不支持无绑定的 `--endpoint`。截图是 Web 内容，系统栏与原生浮窗需另取设备证据。
- 操作前独占创建新目录并保留意图。`patch.json` 绑定当前文档和本次样式，`manifest.json` 记录结果与图片摘要。进程中断只有意图时先看现场。出现文档变化、节点替换或规则变化时，不强制移除。已确认注入后若截图失败，会尝试撤销自己的未变样式并记录清理状态。
- `--revert` 只移除原来的样式，不倒退脚本、网络、游戏或持久状态。图像、HTML 和本机记录需人工检查后才可分享。
