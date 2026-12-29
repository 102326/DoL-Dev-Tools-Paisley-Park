# 在隔离副本里自由试玩

## 先试一条路

确定创作目标或故障现象。用 [host start](PC_RUNTIME.md) 建独立 Chrome，或按下节核对专用 APK。可自主消费测试货币、覆盖测试档、连点、改变测试状态和触发异常。保留构造条件与自然玩法的区别。不触及日常副本、外部账户、个人档案或真实资源。

```sh
node scripts/dol-dev.cjs play observe --target chrome:HOST_JSON --format text
node scripts/dol-dev.cjs play action --target chrome:HOST_JSON --file click.json --test-environment yes --out attempt-1 --format text
```

`click.json` 示例为 `{"type":"web-click","selector":"#open"}`。普通观察只显示摘要。需要本地文案和选择项时加 `--gameplay yes --out NEW_DIR`。用 [Journey](ACTIONS.md) 走已知片段，按需要选取[净变化](STATE_DIFF.md)、[迟到异常](STAR.md)和[同起点对照](REPLAY.md)。如果预期试穿后余额不变，允许点击发生，再对比对应字段。一次请求和主动连点十次分别记录。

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

## 版本与语义边界

9.0 取消独立的持久试玩系统。没有交易审批、金额预留或剧情决策引擎。旧任务、未决结果和数据库保留在原版本，由对应的[固定版文档](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/ce22083fa382947ffc675b858ea46affeb77f255/docs/GAMEPLAY.md)解释。9.0 不打开旧库、不结算、更不会重放。
