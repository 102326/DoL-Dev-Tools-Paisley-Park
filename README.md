# DoL Dev Tools — Gold Experience

**[8.1.0 正式版](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.1.0)**　[English](README.en.md) · [旧版 8.0.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) · [安装与升级](docs/SKILL_INSTALL.md) · [反馈](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

这套本地工具帮助 DoL Mod 作者和 Agent 复现问题、查看源码、验证修改并接手已有工程。想把试玩反馈变成一处可玩的变化，可以从[创作指南](docs/CREATOR.md)开始。工具和 Mod 分开使用，游戏的 ModLoader 只导入作品包。

## 快速开始

下载 `DoL-Dev-Tools-8.1.0.zip`，解压到新目录。从 8.0 或 8.1 测试版升级时，先保留原工具、Skill 和任务记录。已有脚本请先看[命令迁移表](docs/CURRENT_STATUS.md#从-80-迁移)。

使用 Node.js 26 或更新版本，在工具根目录运行。Windows 可把 `node scripts/dol-dev.cjs` 换成 `.\DoL-Dev.cmd`。版本应显示 `8.1.0`。

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
node scripts/dol-dev.cjs snapshot --help
```

**只在电脑上开发？** 可以跳过 Android 环境检查。PC Chrome 和下面的示例都不需要 ADB。没有 ADB 或可用设备时，`doctor` 会报告 `partial`。

**先试一个不需要游戏的例子。** 在 Windows PowerShell 运行以下命令。示例默认使用已安装的 Edge。在 Mac 上可将 `DOL_WORKSHOP_BROWSER` 设为本机 Chrome 可执行文件的绝对路径。

```powershell
New-Item -ItemType Directory -Path artifacts -Force
node examples/workshop/verify.cjs artifacts/workshop-001
```

[Workshop](docs/WORKSHOP.md) 在独立浏览器里构建并验证一个小页面。打开输出目录里的 `workshop.json`，核对按钮从 20×20 变成 48×48。`comparison/compare.json` 里的 `css-contract` 列出具体变化。它只验证这个示例页面，自己的 Mod 还要在游戏里检查实际点击效果。每次使用新的输出路径，保留失败现场。

## 按任务选入口

| 现在要做什么 | 从哪里开始 |
| --- | --- |
| 连接测试页面 | PC 用 [`host start / pages / bind`](docs/PC_RUNTIME.md)。Android 从 [`doctor` 与 WebView 检查](docs/DIAGNOSTICS.md)开始 |
| 查看控件、样式和遮挡 | `snapshot --only dom,css`、[`audit --mode hitboxes`](docs/INSPECTORS.md) |
| 复查现场、对比两次采集 | `evidence --profile standard`、[`diff BEFORE AFTER --out NEW_DIR`](docs/EVIDENCE_TOOLS.md)。截图、日志和回执留本机，分享前逐项检查 |
| 检查多种宽度和字号 | [`audit --mode contact-sheet`](docs/VIEWPORT.md#一张图检查九种布局) 把三种视口和三档字号排进一张 PNG，需 Python 3 和 Pillow |
| 查按钮是否意外改变游戏变量 | [`play action --state-diff yes`](docs/STATE_DIFF.md) 查看嵌套字段的净变化。可用 `--ignore '$clock'` 排除指定噪音 |
| 排查 Mod 相互覆盖或缺图 | [`audit --mode patch`、`cascade`、`canvas`](docs/MOD_AUDIT.md) 分别检查补丁、样式和画布 |
| 捕捉偶发异常 | [`star watch`](docs/STAR.md) 只在首个异常时写出私有现场和最近操作 |
| 预览样式或图片 | [`inject`](docs/PREVIEW.md) 保存前后截图和离线拉帘页。Chrome 可加 [`--watch 300`](docs/PREVIEW.md#边改边看) 边改边看，到时恢复原样式 |
| 按界面线索查找代码 | [`source`](docs/GAME_SOURCE.md) 使用你选定的本地源码或已有的 Git 版本 |
| 保存后重建并查看运行结果 | [`project live`](docs/DEV_RECEIPT.md#保存后自动重建) 需要项目提供构建驱动、资源清单和验证条件，在独立 Chrome 验证本轮脚本和行为 |
| 接手构建、部署与验证 | 在原回执目录用 [`project resume --receipt . --format text`](docs/DEV_RECEIPT.md)。核对当前源码、制品、实载和行为 |
| 自由试玩或复现一组操作 | `play observe`、[`play action / journey`](docs/ACTIONS.md)。点击后重新检查业务状态 |
| 恢复持久目标 | [`play status --goal DIR --format text`](docs/GAMEPLAY.md)。保留原 Store、预算、目标身份和未决操作 |

完整语法见 `--help all`，研发回执各步骤见 `project --help`。选择自有 Chrome 时用 `--target chrome:HOST_JSON`，选择 Android 时用 `--target android:SERIAL/PACKAGE`。在多页面环境核对页面 ID。刷新后显式重绑，不能按标题接管别的页面。

## 让 Agent 使用

普通诊断、源码查找和安装 Skill 可直接执行。按[安装指南](docs/SKILL_INSTALL.md)用 `install --out NEW_SKILL_DIRECTORY` 安装到新的 `dol-dev-tools-paisley-park` 目录，运行 resolver 核对位置，再确认宿主实际发现了本版 Skill。持久 Gameplay 需要在工具根目录执行 `npm ci --ignore-scripts --no-audit --no-fund`。

**从 8.0 升级**　命令已按任务合并，旧命令名不能直接调用。保留原工具，读[迁移与验证范围](docs/CURRENT_STATUS.md)后再更新自动化脚本。旧合同下结果未知的操作不要重放或用新的成功记录结清。

[开发流程](docs/DEVELOPMENT_FLOW.md) · [工具链](docs/TOOLCHAIN.md) · [集成](docs/INTEGRATIONS.md) · [发布包核验](docs/RELEASE_PACKAGE.md) · [历史记录](docs/HISTORY.md)
