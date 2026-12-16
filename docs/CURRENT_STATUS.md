# Gold Experience 8.0.0 · Wonder of U

[English quick start](../README.en.md) · [安装与升级](SKILL_INSTALL.md) · [中英文反馈](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

[上一版 7.2.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.2.0) 仍可单独使用。两者请解压到不同目录。本版 CLI 和 Skill 解析器的版本都应为 `8.0.0`。

## 从哪里开始

- **新想法或试玩反馈**　[直接说出你希望玩家体验什么](CREATOR.md)。开发者或 Agent 接续工程，作者试玩后决定下一版。
- **开发者接手**　用[研发回执](DEV_RECEIPT.md)核对输入变化、制品和现场证据。比较时注意采集缺项。子命令可用 `--help` 查看用法。安装位置不对时见[安装诊断](SKILL_INSTALL.md#resolver-maintenance)。
- **游戏里的咖啡店**　Mod ZIP 与开发工具分开提供。Windows 独立测试验证了 0.1.1 新装、从 0.1.0 读回已结算的测试进度、次日回访和营业提示。平板实际导入 0.1.0 并进入两项选择可用的店内，未验证平板升级。[作品记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/b17a7e64313bd8c3fbf437c2bf75a22d967e85a9/experiments/wonder-of-u/cafe/mod/HANDOFF.md)

8.0 不再提供早期预览里的四页签手记。旧导出文本可以直接阅读。此前的网页测试只适用于[当时的版本](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/CURRENT_STATUS.md)。

[连续七晚的店内对照](PROJECT_EXPERIMENTS.md#比较多日玩法)中，GER 执行接单，研究脚本负责读档和安排到访时刻。后续复查观察到原版压力达到上限时，出行选项和店门一起消失。[现场记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/experiments/wonder-of-u/README.md)保留了原失败与复查条件。

这次用例验证了作品能安装、试玩和修改。还没有验证零编程经验的作者独立完成首版、反馈与改版的全过程。

## 试玩和接手

获准且可恢复的测试副本可以直接用 Debug 观察和走分支。需要持久任务、操作回执或中断恢复再用 GER。[旧命令迁移](GAMEPLAY.md#从旧入口迁移)列出本次移除的入口。工具 ZIP 用 `npm run check` 核对版本和位置，完整回归留在 Git 工作区。

在 Windows 独立 Chrome 的 DoL 0.5.12.13 试玩中，观察到了被画布挡住的衣柜入口和分类重绘后消失的焦点。`game-observe --gameplay yes` 会显示控件所在区域和中心命中情况。`pc-action` 的[单步对比](PC_RUNTIME.md#动作与结果)只记录当时看到的变化。异步结算要看后续实际状态。

Android 诊断会区分[默认标题不匹配与目标缺失](DIAGNOSTICS.md#webview-target)。页面 ID 仍要按现场核对。PC 单步对比没有扩展到 Android。

## 沿用的限制与未覆盖范围

本版面向使用者的安装与试玩以 Windows 为主。macOS/Linux 安装、Windows 最低 Node 26.0、Android CLI 输入/截图/性能采集和全局 Skill 热重载没有新增验收。安装/resolver 通过只说明位置与文件完整，宿主仍需发现正确 Skill。

子 Codex 工具探针仍在启动 resolver 之前受阻：`registered Core launch requires an installed app`。source-find 未执行，也未重试或调整宿主权限；普通父入口和生产 CDP 成功不能替代该接缝的验证。这不是本地 CLI 或源码查询本身失败的证明。

历史 Store 缺失及原目标未决事实未由升级恢复。不要换 Store、数据副本或新合同结清旧 Unknown；独立源码与无冲突只读工作仍可继续。没有“完整自主 Android Mod 修复”或统计意义的智能提升结论。

## 使用历史证据

[7.2 及更早版本的验证范围](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/CURRENT_STATUS.md#正式版基线与历史证据)按原始输入解读。升级旧库先读[数据兼容条件](RESOURCE_GENERATIONS.md#数据重建与旧记录)。
