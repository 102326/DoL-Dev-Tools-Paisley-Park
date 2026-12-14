# 旧车站失物招领处 · 两把黑伞

从研究分支检出本目录，双击 [index.html](index.html)。女孩赶着上末班车。两把黑伞的手柄上都缠着黄线，柜台上还剩三分钟。你会先问她，先翻看伞面，还是先替她保管？

这是开发侧为测试线索、决定和回访设计的中性试作。题材、对白及取舍都待作者评价。先试一次，记下哪条信息改变了决定。点「从头再试一次」，换个顺序，看看少一条线索会怎样。页面下方可打开[创作手记](../../../examples/creator/cafe.html#idea)另写意见，选择与记录由作者自己决定。

## 隔离试验

- 离线页和候选包共用 [desk.js](desk.js) 与 [desk.css](desk.css)。离线页只使用内存，刷新后重置。末班车是叙事提示，页面没有倒计时。
- 候选入口沿用[咖啡店的商业街接入](../cafe/mod/street.js)。正常出行链接存在且目标 Passage 已注册时才展示。交互只使用 `geLostDesk` 记录已查线索及唯一结局。再次进入的目标是读回记录。异常线索或未知结局应保留原记录、停止操作。候选未提供重置入口。
- Mac 只使用自有样例和合成事件。网页已验证三种结局，替身验证离开再入、模拟恢复旧记录、旧按钮失效和两件作品的入口共存。实际游戏的渲染时序、原生存读档和共存仍待核对。本试作不参与正式工具包导出。

## Windows 接续

使用研究分支 Git 工作树。以下命令只生成候选包，输出已存在时改用新目录。

```powershell
$desk = 'experiments/wonder-of-u/lost-found'
python "$desk/build.py" artifacts/creator/station-desk
if ($LASTEXITCODE) { throw '候选构建失败' }
Get-FileHash artifacts/creator/station-desk/GELostDesk-0.1.0.mod.zip -Algorithm SHA256
```

Mac 构建的 `GELostDesk-0.1.0.mod.zip` SHA-256 为 `418e209bd06bc1041bfba8b7bb357e71d3ead337c8ec58b496618a99786e4b51`。只含 boot.json、desk.js、desk.css 和 desk.twee。对照当前工程文件，变更后另存记录。版本限定来自咖啡店的试验基线。

1. 先查目标版本的原生失物、车站、出行事件和现有 Mod 是否已有相关机制，复核地点、变量和 Passage 命名。若无法核对，保留网页试作。原生接入首先限定在 DoL 0.5.12.13 的独立测试进度。
2. 在获准的独立环境导入并重启。核对实际载入来源、版本、成员摘要和 `GE Lost Desk` 注册。检查正常商业街只有一个入口、事件页没有额外出路。另与咖啡店并用检查两个入口各一次。
3. 询问女孩、查看一把伞，离开再进入。核对线索、原有游戏时间和金额，检查异常。将这一状态保存在专用测试槽。交还 18 号后再入，应只见「补过的翅膀」，不能第二次交还。
4. 读回交还前的同一进度，核对起点。分别检查 17 号「拿错的伞」和暂存「明早再来」。后者是本案的结尾，尚无次日任务。再验证已结束进度重载后仍保留结局。退出作品后在原生地点另存，再做停用测试。
5. 若目标、文档代次、装载或操作结果无法确认，先保留现场再核对，避免重复操作。平板实测另行记录入口、布局、触控和返回。作者的意愿和试玩反馈另记。

## 本地复跑

从仓库根目录设置 `GE_CREATOR_CHROME` 为自有 Chrome 可执行文件的绝对路径，运行以下命令。测试为浏览器创建临时目录，未指定 Chrome 时显式跳过浏览器用例。

```sh
node --test experiments/wonder-of-u/creator-browser.test.cjs tests/creator-feedback.test.cjs experiments/wonder-of-u/playtest.test.cjs experiments/wonder-of-u/cafe/mod/week.test.cjs
```
