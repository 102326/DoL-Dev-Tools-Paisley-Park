# 从这里再玩一次

想比较改前和改后，或想走完一个选项再试另一个？在授权的隔离测试副本里保存一次起点，每轮从同一份起点开始。可以使用[独立 Chrome 测试窗口](PC_RUNTIME.md)或已授权的 Android WebView。下文适用于开发分支 `8.2.0-alpha.2`，正式版 8.1.2 没有这些命令。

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
- 使用 SugarCube 的 `Save.serialize` 和 `Save.deserialize`，不指定玩家槽位。原生钩子仍会运行。读档不撤回 IndexedDB、localStorage、文件、云端或网络操作。只在能承担这些影响的副本上使用。已有未决操作请回[原任务](GAMEPLAY.md#接手时先看什么)核对。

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
- **中途变化**只覆盖 `step-*` 里实际采到的 Web 动作窗口。焦点退回页面、宏错误、控制台错误和异常分开统计。已有错误可能持续出现。手动点击或两步之间没有采集的时段，无法据此判定有无报错。
- **对照结果**在终端和 `comparison.json`。两张同尺寸截图可生成本地 `compare.html`，直接拖动分界线。省略 `--screenshot yes` 仍可比较状态。字段或已记录的动作证据不完整时检查退出码 2。输出目录保留原件，不重复使用。

## 在平板上使用

用现有[授权范围](GAMEPLAY.md)中的测试包、当前用户和签名，明确选定前台 WebView。保存和恢复分别需要 `save`、`load-save`，两步都要提供 `--test-environment yes`。下例中的 `$Serial`、`$Package`、`$PageId` 和 `$Scope` 对应已核对的设备、包、页面 ID 和授权文件路径。

```powershell
$page = @('--target', "android:$Serial/$Package", '--target-id', $PageId)
$test = @('--test-environment', 'yes', '--authorization-file', $Scope)
node scripts/dol-dev.cjs play fixture save --name morning-android @page @test --paths '$wardrobe.upper[0].name'
node scripts/dol-dev.cjs play fixture load --name morning-android @page @test --out tablet-A
# 完成第一轮操作，再记录终点
node scripts/dol-dev.cjs play observe @page --run tablet-A --screenshot yes
```

再次恢复时用 `--out tablet-B`，完成操作后用 `--run tablet-B` 记录终点。两轮都结束后运行 `play compare --before tablet-A --after tablet-B --out tablet-comparison`。同一页面重新读档后，旧轮次可能已失效，先核对读档时间。

## 适用范围

- Windows 独立 Chrome 已用带图的 Thalia 0.5.13.8、SugarCube 2.36.1+2、ModLoader 2.102.0 对照原界面和 UI-next 0.0.27。两边都穿上校服衬衫，原界面在上装分类重绘后失焦，UI-next 把焦点移到新链接。宽屏和窄屏均完成对照。
- 对照结束后，在 764×429 的 UI-next 页面展开侧栏，观察到 ResizeObserver 错误弹窗，随后 CDP 超时。有一次弹窗出现在点击命令退出后，直到下一次观察才报超时。见[弹窗排查](PC_RUNTIME.md#动作与结果)。恢复视口也遇到过超时，是否同因尚未确认。
- Android 17 的独立 Thalia 测试包、WebView 158 和 UI-next 0.0.27 已验证同起点查看与换装、截图对照及重复读档后的旧轮次拒绝。输入来自 CDP 鼠标，未测手指操作。
- 早期 Windows 0.5.12.13 与 UI-next 0.0.26 对照只提供 HTML，缺少配套图片。0.5.14 尚未实测。请按各自版本分别保存起点，不提供跨版本存档迁移。
