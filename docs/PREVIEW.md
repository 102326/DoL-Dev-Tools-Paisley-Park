# 在隔离页面预览样式

用 `inject` 比较同一份已绑定文档。工具保存页面的两张 CDP 截图，在本机生成可离线拖动的 `compare.html`。页面上的 Token 或布局会暂时改变。要把修改交给玩家，还需编辑实际源码、构建并按[原工程流程](DEVELOPMENT_FLOW.md)验证加载。

## 第一次预览

先建好 `artifacts` 输出父目录。使用 Node 26 和一个自有的[独立 Chrome](PC_RUNTIME.md)。例如在工具根目录执行以下命令，`CHROME` 换成已安装的可执行文件绝对路径。保留第一个终端，第二个终端在同一目录使用启动结果中的 `hostFile`。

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
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --test-environment yes --css preview.css --out artifacts/preview
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --test-environment yes --revert artifacts/preview --out artifacts/reverted
```

在第一条命令后先确认按钮大小与命中范围。打开 `artifacts/preview/compare.html`，可拖动、用方向键移动或点两侧按钮切换整幅图。第二条命令核对原始节点与样式规则，移除这一次的样式，并单独保存撤销前后的对比。浏览器与服务器由启动终端按 Ctrl+C 结束。输出和独立 Profile 留在本地。

也可以用[隔离试玩样例](STAR.md#回到刚才的页面)中的 `panel.html`。在该页面的目标上将 `--css preview.css` 换成 `--css examples/workshop/night.css`，拖动拉帘查看日间和夜间两套配色。

## 使用本地图片

```sh
node scripts/dol-dev.cjs inject --target "chrome:$HOST_JSON" --test-environment yes --asset layer.webp --token wallpaper --css layer.css --out artifacts/layer-preview
```

`layer.css` 可写 `body { background-image: var(--wallpaper); }`。如果现有主题使用同名根变量，可省略 `--css`。省略 `--token` 时提供 `--ge-asset`。仅接收本地 PNG/WebP，最大 2 MiB。图片会以内联数据提供，动态图片截到的是当时的一帧。样式采用浏览器实际级联，注入成功不保证声明命中。

- CSS 仅限已审阅的本地 UTF-8 文件，最大 128 KiB。拒绝导入、转义、URL 和外部图片函数。样式可能触发布局、动画或项目自己的脚本，不能把检查当作沙箱。
- 在授权的 Android 测试 WebView 上，换用 `--target android:SERIAL/PACKAGE --target-id ID`。不支持无绑定的 `--endpoint`。截图是 Web 内容，系统栏与原生浮窗需另取设备证据。
- 操作前独占创建新目录并保留意图。`patch.json` 绑定当前文档和本次样式，`manifest.json` 记录结果与图片摘要。进程中断只有意图时先看现场。出现文档变化、节点替换或规则变化时，不强制移除。已确认注入后若截图失败，会尝试撤销自己的未变样式并记录清理状态。
- `--revert` 只移除原来的样式，不倒退脚本、网络、游戏或持久状态。图像、HTML 和本机记录需人工检查后才可分享。
