# 在隔离副本里自由试玩

## 先试一条路

确定创作目标或故障现象。用 [host start](PC_RUNTIME.md) 建独立 Chrome，或按下节核对专用 APK。可自主消费测试货币、覆盖测试档、连点、改变测试状态和触发异常。保留构造条件与自然玩法的区别。不触及日常副本、外部账户、个人档案或真实资源。

```sh
node scripts/dol-dev.cjs play observe --target chrome:HOST_JSON --format text
node scripts/dol-dev.cjs play action --target chrome:HOST_JSON --file click.json --test-environment yes --out attempt-1 --format text
```

`click.json` 示例为 `{"type":"web-click","selector":"#open"}`。普通观察只显示摘要。无 SugarCube 和场景容器的页面会给 `scope=document` 的按钮与链接计数。它不包含文本，也不证明游戏已初始化。需要本地文案和选择项时加 `--gameplay yes --out NEW_DIR`。用 [Journey](ACTIONS.md) 走已知片段，按需要选取[净变化](STATE_DIFF.md)、[迟到异常](STAR.md)和[同起点对照](REPLAY.md)。如果预期试穿后余额不变，允许点击发生，再对比对应字段。一次请求和主动连点十次分别记录。

## 专用测试 APK

使用已经确认用途、隔离数据、关闭外部同步的**独立测试包**。由测试构建流程提供本地单 APK 作为可信参考，不从当前设备反向生成参考。下面的 PowerShell 示例仅演示参数，需在授权设备上另验。先替换设备、包名、用户、APK 文件和目标页面 ID。

```powershell
$Target = "android:$Serial/$Package"
node scripts/dol-dev.cjs host test-app --target $Target --user $UserId --apk $ReviewedApk --dedicated-test-app yes --out test-build.json
if ($LASTEXITCODE -ne 0) { throw "Check the test APK declaration" }
$env:GE_TEST_APP = (Resolve-Path test-build.json).Path
node scripts/dol-dev.cjs play action --target $Target --target-id $PageId --file click.json --test-environment yes --out attempt-1
```

- 声明只对本地文件计算 SHA-256。必须由作者或可信构建流程确认这是专用 APK。命令不能判断任意 APK 是否安全，也不安装应用。保护声明，里面有设备信息。
- 可以改用 `--test-app test-build.json`。在执行前核对序列号、包名、当前用户、`pm path` 和设备上 `base.apk` 的 SHA-256。分包、无法读取和任何不一致都会拒绝操作。更新 APK 后重新核对并另存声明。不能为通过检查将日常包声明为测试包。
- Web 输入还要求明确的 `--target-id`。核对唯一进程、用户下的包 UID、WebView socket 和文档。页面变化后重新选择。系统手势和 Web 输入分别验收，详见[接线](DIAGNOSTICS.md)和[动作](ACTIONS.md)。
- 操作矩阵共享当前进程的 `GE_TEST_APP`。不同测试环境分开执行。工具无法隔离云端服务或撤销实际网络请求。

## 接手时先看什么

先看作者要求、交付工程和[实际加载](DEV_RECEIPT.md)。核对最近一次操作的原 manifest、页面当前状态和未观察的时段。输入通路确认、页面接收和业务结果要分别判断。断连后新的当前状态不会倒填旧记录。存在未知结果时不补发旧动作，可以记录缺口后继续探索，另开一轮验证具体结论。

### 只有一个任务目录时

```sh
node scripts/dol-dev.cjs play history --task DIR --format text
node scripts/dol-dev.cjs play history --task DIR --segment 1
node scripts/dol-dev.cjs play history --task DIR --summary yes --format text
node scripts/dol-dev.cjs play history --task DIR --summary yes --also OTHER_DIR
```

默认离线查询不连接设备。先读 `author.md`（作者原话）和 `notes.md`（Agent 判断，仅在存在时）。按片段找原始 manifest。`confirmed` 是最近完成步骤，不代表玩法通过。`lastInput` 区分操作尝试、通路确认及页面点击见证。`pointer=released` 只表示鼠标释放收到回应。页面见证另看 `page=click`。离线查询的 `documentNow` 始终未知。片段未结束、部分失败或证据校验失败时返回 2，仍可读取历史。

要一次核对多段记录，加 `--summary yes`。可用 `--also` 并列两个任务，例如窄屏与宽屏。只读离线执行，不能与 `--segment`、`--current` 或目标参数混用。每段重验最终清单及引用文件的摘要，只计一次。`received` 需要目标点击见证和指针释放回执，`stepMs` 是有计时的步骤之和，不含建链、人工决策等整轮耗时。`loadCheckedSegments` 只计核对过交付物代表脚本的段。`launchViewport` 是指定的启动尺寸，实际尺寸看当次 `read`。

缺损段不计入操作数，失败段仍保留已确认的步骤。记录有缺口时退出码为 2，`issues` 列前八个问题段。`sameProfile`、`sameDocument`、`sameDelivery` 只比较双方完整且各自唯一的已知值。资料不足、跨代或旧记录没记相应字段时为 `null`。同 ZIP 不能说明两次加载的所有资源和行为相同。

在原主机上，可用 `play history --task DIR --current yes` 核对原文档。需要简单数值时加 `--paths '$readings,$opens'`，最多选 12 个准确字段，省略字符串内容。Android 同时给出原设备目标、页面 ID 和专用测试声明（`--test-app` 或 `GE_TEST_APP`）。在线核对会复查原用户、APK 摘要、进程和文档。缺少原绑定的旧片段只能离线查阅，可另绑新片段。`current` 描述调用当时，不写入过去的事实。若 `chromeBinding` 存在，其他命令也可从任务目录解析该相对路径，以 `--target chrome:绑定文件` 检查原页面。不要从同名标签或截图猜目标。文件存在不保证浏览器还在线。只有确认是原文档，才可以把新的观察放入原轮次。开新轮不能倒填前面缺失的事实。Android 步骤里的 `document` 对应当时实际核对的页面。执行启动或重启后旧文档不再适用，后续首次访问 WebView 时重新绑定。没有新证据时文档未知。固定 Fixture 仍限原文档。

```sh
node scripts/dol-dev.cjs play journey --task DIR --file steps.json --target chrome:HOST_JSON --test-environment yes --round a
node scripts/dol-dev.cjs play action --task DIR --file step.json --target chrome:HOST_JSON --test-environment yes
```

续做使用 `--task` 替代 `--out`，工具自动编号并追加。显式 `--round` 指定轮次标签，省略时同一未结束 Fixture 起点沿用上一段的标签，其余用片段编号。`--segment` 选择的片段完整性与早先缺口分列，`recentGaps` 只列最近八段，取证按需查看原片段。有原 Chrome 绑定的现有任务可以省略 `--target`，只在精确匹配原文档时执行。用 `--out` 单独留下的 `step-*` 目录会计入 `outsideHistory` 并提示复核，不能自动补入历史。任务目录可以新建，也可以直接用 `play fixture load --out DIR` 的未结束轮次，最后用 `play observe --run DIR --target chrome:HOST_JSON` 记录终点。若有本轮交付包，加 `--delivery DIR_TO_PACKAGE` 重新核对代表脚本。不要把旧轮次的命中当作当前已实载。计划、额外探针和延迟采样仍走 `--out` 单次入口。整个任务目录（含 host.json、SQLite 与起点数据）都按私有证据保管。不要修改数据库、移植主机绑定或自动重放。

## 版本与语义边界

9.0 取消独立的持久试玩系统。没有交易审批、金额预留或剧情决策引擎。旧任务、未决结果和数据库保留在原版本，由对应的[固定版文档](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/ce22083fa382947ffc675b858ea46affeb77f255/docs/GAMEPLAY.md)解释。9.0 不打开旧库、不结算、更不会重放。
