# 从这里再玩一次

想比较改前和改后，或想走完一个选项再试另一个？在授权的隔离测试副本里保存一次起点，每轮从同一份起点开始。只需要 [Chrome 测试窗口](PC_RUNTIME.md)和本地 CLI。开发分支用 `8.2.0-alpha.1` 区分本地源码和正式下载包。8.1.2 没有这些命令。

## 保存与回到原处

在同一个工作目录运行。示例用 PowerShell，`$A` 和 `$B` 是各自的 `host.json` 绝对路径。同一页面试两条路时，两者可以相同。换构建时先[核对实际加载的版本](DEV_RECEIPT.md)，页面重载后重新绑定。

```powershell
node scripts/dol-dev.cjs play fixture save --name morning --target "chrome:$A" --test-environment yes
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$A" --test-environment yes
```

- 保存前关掉弹窗，选一个游戏允许保存的场景。默认核对 Passage、地点、余额和游戏时间。按作品需要，在保存时加 `--paths '$worn.upper.name,$wardrobe.upper[0].name'`。挑两三项决定下一步的状态即可。
- 起点在当前目录的 `artifacts/fixtures/morning/`。目录中有完整原生存档内容，请留在本机，只读自己信任的输入。同名拒绝覆盖。不要手改文件或把起点加入 Git。
- 恢复会替换当前游戏进度。工具核对原生返回标记，等旧场景退出、新场景与引擎一致、布局和内容趋稳，再核对所选状态。背景标签页不刷新、持续动画或 Mod 延迟渲染可能使检查超时。读档结果未知时先看现场，不自动重试。
- 调用 SugarCube 的 `Save.serialize` 和 `Save.deserialize`，不指定玩家槽位。原生钩子仍会运行，例如记录导出次数。读档不撤回 IndexedDB、localStorage、文件、云端或网络操作。只在能承担这些影响的副本上使用。已有未决操作请回[原任务](GAMEPLAY.md#接手时先看什么)核对。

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

## 适用范围

Windows 独立 Chrome 已用 DoL 0.5.12.13、SugarCube 2.36.1+34 对照原界面和 UI-next 0.0.26。两边都能穿上校服衬衫，衣柜分类重绘后的焦点落点不同。样本只提供 HTML，缺少配套图像，不能验证立绘完整性。其它版本按实际原生 API 与起点检查结果判断，不提供跨版本存档迁移。

Android 需要已授权的隔离副本，使用 `--target android:SERIAL/PACKAGE --target-id ID`。保存、恢复还要分别有原授权文件中对应的 `save`、`load-save` 范围，随命令提供 `--authorization-file SCOPE_JSON`。本轮未在真机上验证起点恢复。
