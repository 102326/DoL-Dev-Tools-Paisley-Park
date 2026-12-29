# DoL Dev Tools — Gold Experience

**让模型自由选择解决问题的方法，让开发包负责提供可以被验证的事实。**

9.0 研发分支 · [English](README.en.md) · [稳定版 8.5.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.5.0) · [升级与验证范围](docs/CURRENT_STATUS.md)

给 Agent 一个创意，让它把玩法做出来，交给你能安装的包和还可以继续改的源码。遇到问题，再查这一轮实际装了什么、玩家点到了哪里、页面发生了什么。

## 快速开始

用 Node.js 26 或更新版，在工具目录运行。使用 CLI 无需安装 npm 运行时依赖。Windows 也可用 `DoL-Dev.cmd`。

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
```

要让 Codex 发现工具，参见 [Skill 安装与更新](docs/SKILL_INSTALL.md)。讨论创意、搜一段文字、看一个样式可以直接用已有工具。

## 按任务选入口

| 想做什么 | 从哪里开始 |
| --- | --- |
| 把创意做成作品 | [创作指南](docs/CREATOR.md) → [按需查源码](docs/GAME_SOURCE.md) → [构建和装载](docs/WORKSHOP.md) |
| 给下一位开发者留源码和包 | [工程交付](docs/DEV_RECEIPT.md)的 `project pack` / `verify`。项目已有构建器就用它，分别核对输入、制品、实载与行为 |
| 操作测试副本 | [独立 Chrome](docs/PC_RUNTIME.md) 或 [专用测试 APK](docs/GAMEPLAY.md)。灵活探索用 [play session](docs/ACTIONS.md#连续探索)，已知路线用 [Action 和 Journey](docs/ACTIONS.md) |
| 模拟两种选择，复验修复 | [同起点试玩](docs/REPLAY.md)、[变量差分](docs/STATE_DIFF.md)、[捕捉迟到异常](docs/STAR.md) |
| 修界面 | [控件与遮挡](docs/INSPECTORS.md)、[样式预览与撤销](docs/PREVIEW.md)、[九种布局](docs/VIEWPORT.md) |
| 定位故障 | [调试](docs/DIAGNOSTICS.md)、[补丁与画布](docs/MOD_AUDIT.md)、[性能](docs/PERFORMANCE.md)、[本地证据](docs/EVIDENCE_TOOLS.md) |

### 从这里再玩一次

在同一份授权的隔离测试环境里保存起点，每轮单独恢复、操作、观察。按[复验示例](docs/REPLAY.md)比较影响结论的条件。测试副本允许连点、改进度和制造故障。一次输入没有回执时，先检查原页面，保留空白时段，别自动补发。个人存档、日常 Profile、外部账号和网络服务不在测试范围内。

### 验证修改和接手项目

```sh
node scripts/dol-dev.cjs project pack --file path/to/ge.json --out v1
node scripts/dol-dev.cjs project verify --from v1
```

还没有可复跑的页面检查时，复制[验证示例](examples/workshop/check-session.cjs)，替换顶部的操作与预期。[启动和交接方法](docs/DEV_RECEIPT.md#把可复跑的检查交给接手者)

在 `ge.json` 的 `checks` 里列出可复跑的检查脚本，随源码交付，留在安装包外。下一版打包和核对时加 `--previous v1` 可确认回退副本。命令需要 Python 3，见[工程交付](docs/DEV_RECEIPT.md)。拿到工程回执时，可用 `project resume --receipt DIR --format text` 先查状态。实载和玩法需要分别验证。

## 从旧版升级

保留旧工具、原有数据库和证据目录。9.0 取消独立的持久试玩系统，不读取、迁移或清理旧记录。新建测试 Profile，Android 输入前核对专用 APK。真实游戏、Android 真机、Windows 和作者现场盲测仍待验证。

## 让 Agent 使用

[安装 Skill](docs/SKILL_INSTALL.md) · [开发流程](docs/DEVELOPMENT_FLOW.md) · [工具链](docs/TOOLCHAIN.md) · [可选集成](docs/INTEGRATIONS.md) · [发布包核验](docs/RELEASE_PACKAGE.md) · [历史记录](docs/HISTORY.md)
