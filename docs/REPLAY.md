# 从这里再玩一次

想比较改前和改后，或想走完一个选项再试另一个？在授权的隔离测试副本里保存一次起点，每轮从同一份起点开始。可以使用[独立 Chrome 测试窗口](PC_RUNTIME.md)或已授权的 Android WebView。在工具包根目录运行 `node scripts/dol-dev.cjs --help json`，核对 `version` 和 `play`。下方平台记录保留其历史版本。

## 保存与回到原处

在同一个工作目录运行。示例用 PowerShell，`$A` 和 `$B` 是各自的 `host.json` 绝对路径。同一页面试两条路时，两者可以相同。换构建时先[核对实际加载的版本](DEV_RECEIPT.md)，页面重载后重新绑定。

```powershell
node scripts/dol-dev.cjs play fixture save --name morning --target "chrome:$A" --paths '$wardrobe.upper[0].name'
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$A" --test-environment yes
```

- 保存前关掉弹窗，选一个游戏允许保存的场景。Thalia 0.5.13.8 的 `Start` 和 `Start2` 都标了 `nosave`，可进入卧室后再试。工具核对 Passage 和当前已有的地点、余额、游戏时间。若三个字段都还没创建，用 `--paths` 至少指定一个已存在、能证明起点的字段。
- 示例跟踪衣柜里第一件上装的名字，需要先有这件衣服。普通试玩可省略 `--paths`。0.5.13.8 的 `$worn` 是 getter，通用差分不调用它。若报 `FIXTURE_STATE`，请选能直接读取的数据字段。衣柜顺序变化本身不能证明角色已穿上某件衣服。
- 工具自启的 Chrome 在核对浏览器、独立配置和文档后，保存可以省略 `--test-environment yes`。恢复仍要提供。即使只导出，游戏也可能更新导出次数。
- 起点在当前目录的 `artifacts/fixtures/morning/`。目录中有完整原生存档内容，请留在本机，只读自己信任的输入。同名拒绝覆盖。不要手改文件或把起点加入 Git。
- 恢复会替换当前游戏进度。工具核对原生返回标记，等旧场景退出、新场景与引擎一致、布局和内容稳定至少 400 毫秒，再复查所选状态。`ignoredTicks` 记录了跳过的重复显示更新，例如同一文本节点位置刷新的时钟。控件、错误提示、节点结构和布局持续变化仍可能超时。读档结果未知时先看现场，不自动重试。
- 使用 SugarCube 的 `Save.serialize` 和 `Save.deserialize`，不指定玩家槽位。原生钩子仍会运行。读档不撤回 IndexedDB、localStorage、文件、云端或网络操作。只在能承担这些影响的副本上使用。结果不清楚时先看[原始记录](GAMEPLAY.md#接手时先看什么)。

### 读档后选择还在，提示也在吗

如果要验证 Mod 能否恢复显示，保存前和加载后各开一次 [play session](ACTIONS.md#连续探索)。对同一个结果区域发 `{"op":"read","scope":"#result"}`，换成被测页面的实际选择器。核对本次绑定、`ok`、`complete` 和预期文字，再发送 `{"op":"close"}`。显示有延迟时等待后重读，别重新加载或点击。

分别记下字段与界面的结果。比如所选线路编号仍为 1，但重建后的已选线路提示为空，应该报告提示丢失。读数缺失或截断时保留未知。需要判断文字是否被遮住或截断时再看截图。

## 对照两轮试玩

给每次恢复指定新目录。自行试玩或运行已核对的[操作](ACTIONS.md)。等实际结果出现，再用 `play observe --run` 记录终点。下例中的 `A` 和 `B` 是本地结果目录，和变量 `$A`、`$B` 无关。

```powershell
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$A" --test-environment yes --out A
# 在第一个页面完成试玩
node scripts/dol-dev.cjs play observe --target "chrome:$A" --run A --screenshot yes

node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$B" --test-environment yes --out B
# 在第二个页面完成试玩
node scripts/dol-dev.cjs play observe --target "chrome:$B" --run B --screenshot yes

node scripts/dol-dev.cjs play compare --before A --after B --out comparison
```

需要追查中途哪一步丢了焦点，把下面的命令放到相应的试玩位置。用自己的操作文件替换 `click.json`。每个动作或 Journey 分别指定 `A/step-01`、`A/step-02` 等新目录，第二轮放到 `B` 下。

```powershell
node scripts/dol-dev.cjs play observe --target "chrome:$A" --gameplay yes --format text --out A/controls
node scripts/dol-dev.cjs play action --target "chrome:$A" --file click.json --test-environment yes --out A/step-01 --state-diff yes --paths '$money'
```

- **终点变化**来自每轮自己的[变量差分](STATE_DIFF.md)。对照时核对起点摘要、引擎与初始值，允许两轮使用不同文档。每轮内须保持原绑定。若游戏提供读档时间，也核对是否中途重新读档。未提供时会注明这项限制。手动试玩也能看净变化。
- **中途变化**只覆盖 `step-*` 里实际采到的 Web 动作窗口。焦点退回页面、宏错误、控制台错误和异常分开统计。已有错误可能持续出现。若任一窗口的宏错误采样被截断，该窗口和整轮的新增宏错误数都显示为未知（JSON 为 `null`）。控制台错误和异常仍按收到的事件计数。手动点击或两步之间没有采集的时段，无法据此判定有无报错。
- **未观测时段**见 `a.steps.gaps` 和 `b.steps.gaps`。工具将已观测的动作窗口按时间合并，列出起点至终点之间剩余时段的 `from`、`to` 和毫秒数 `ms`。手动试玩可能整轮都没有动作窗口。终端显示段数与合计时长。空白时段内的错误数未知，不能用它估算游戏延迟。
- **逐步定位**：终端按开始时间列出前 12 个已观测窗口，显示焦点标签、原节点是否移除、变量变化数量和报错。完整列表见 `comparison.json` 中的 `a.steps.windows` 和 `b.steps.windows`。终端中的 `#3` 对应列表第 3 项。`step-03-upper` 等自定义目录只显示 `step-03-*`，用 `directory` 和 `file` 查回本地差分原件。变量计数来自窗口内可读取的顶层标量，不等于整轮所选字段的净变化。时间接近不能证明因果。
- **延迟复查**：独立 Chrome 的单次 `play action` 可加 [`--observe-ms 650`](PC_RUNTIME.md#动作与结果)。对照会校验首次和最终差分，同一动作只计一次。`windows[].control` 对比[操作控件](ACTIONS.md#使用)，`windows[].followUp` 列出等待设置、首次焦点标签、首次控件状态和复查期间收到的错误数。汇总使用最终窗口，勿再累加首次计数。
- **对照结果**在终端和 `comparison.json`。两张同尺寸截图可生成本地 `compare.html`，直接拖动分界线。省略 `--screenshot yes` 仍可比较状态。字段或已记录的动作证据不完整时检查退出码 2。输出目录保留原件，不重复使用。

## 在平板上使用

提前用 [host test-app](GAMEPLAY.md) 从专用构建生成声明 `$TestApp`。选择前台测试副本及准确的设备 `$Serial`、包名 `$Package` 和 WebView 页面 `$PageId`。保存和恢复均需明确测试环境。

```powershell
$page = @('--target', "android:$Serial/$Package", '--target-id', $PageId)
$test = @('--test-environment', 'yes', '--test-app', $TestApp)
node scripts/dol-dev.cjs play fixture save --name morning-android @page @test --paths '$wardrobe.upper[0].name'
node scripts/dol-dev.cjs play fixture load --name morning-android @page @test --out tablet-A
# 完成第一轮操作，再记录终点
node scripts/dol-dev.cjs play observe @page --run tablet-A --screenshot yes
```

再次恢复时用 `--out tablet-B`，完成操作后用 `--run tablet-B` 记录终点。两轮都结束后运行 `play compare --before tablet-A --after tablet-B --out tablet-comparison`。同一页面重新读档后，旧轮次可能已失效，先核对读档时间。

## 适用范围

### 8.5.0

使用带图的 Thalia 中文 0.5.13.8 和 ModLoader 2.102.0。以下结论限于对应的测试副本。

- 在 Windows 独立 Chrome 159 上，原界面和 UI-next 2.1.0 从同一份卧室起点走到衣柜，两边都穿上校服衬衫。上装分类重绘时，旧控件都被移除。原界面的焦点回到 `body`，UI-next 则落在新链接上。终点的所选字段相同，差异出现在动作窗口里。
- 764×429 展开侧栏后，原界面和 UI-next 2.1.0 各监看约 9 秒，未收到新报错。用旧起点和 UI-next 0.0.27 单独复查时出现 ResizeObserver 弹窗。动作保留首次差分，报告 `PC_DIALOG_PENDING`。[监看](STAR.md)保留了弹窗类型和不完整的现场。弹窗内容在测试副本中另行核对。不同构建的观察结果不足以确定原因。
- Android 17 独立 QA 包使用 WebView 159 和 UI-next 0.0.27。旧起点恢复成功。用 8.5 新保存的起点分别查看上装和穿上校服衬衫，选定字段的净变化分别为 0 项和 1 项。重新读档后旧轮次被拒绝。最后恢复卧室状态，玩家存档槽数量仍为 0。这轮使用 CDP 鼠标，未验证手指触控。

### 8.2 开发阶段

旧记录保留当时的测试环境与失败。8.5.0 离线复查了 5 组对照，原有字段的结果一致。

- Windows 独立 Chrome 已用带图的 Thalia 0.5.13.8、SugarCube 2.36.1+2、ModLoader 2.102.0 对照原界面和 UI-next 0.0.27。两边都穿上校服衬衫，原界面在上装分类重绘后失焦，UI-next 把焦点移到新链接。宽屏和窄屏均完成对照。
- 对照结束后，在 764×429 的 UI-next 页面展开侧栏，观察到 ResizeObserver 错误弹窗，随后 CDP 超时。有一次弹窗出现在点击命令退出后，直到下一次观察才报超时。见[弹窗排查](PC_RUNTIME.md#动作与结果)。恢复视口也遇到过超时，是否同因尚未确认。
- Android 17 的独立 Thalia 测试包、WebView 158 和 UI-next 0.0.27 已验证同起点查看与换装、截图对照及重复读档后的旧轮次拒绝。输入来自 CDP 鼠标，未测手指操作。
- 早期 Windows 0.5.12.13 与 UI-next 0.0.26 对照只提供 HTML，缺少配套图片。0.5.14 尚未实测。请按各自版本分别保存起点，不提供跨版本存档迁移。
