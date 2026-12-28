# DoL Dev Tools — Skill 安装与升级

Tools保存采集器、CLI和格式；Skill选择诊断/复现/开发路径，调用同一份Tools与目标项目自己的构建部署命令。仓库内Skill可直接使用，也可装入本机Codex Skill目录，不复制Runtime或第三方项目。

**8.5.0 正式版**　[讨论创意或给出试玩意见](CREATOR.md)无需安装 Skill。使用独立检出或解压目录。在工具根目录执行 `node scripts/dol-dev.cjs --version`，应显示 `8.5.0`。保留旧工具包与原任务记录，以便查阅旧证据。

**想先保留现有安装？** 在新解压目录中直接运行 CLI，或让 Agent 读取该目录的 `.agents/skills/dol-dev-tools-paisley-park/SKILL.md` 并运行 `node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs`。核对 `version` 和 `root`。无需替换全局 Skill。

**首次安装全局 Skill** 时，确认宿主的 `skills` 目录已存在。若已有同名目录，先看[升级说明](#从旧版升级)。

```powershell
$skill = Join-Path $HOME '.codex/skills/dol-dev-tools-paisley-park'
node scripts/dol-dev.cjs install --out $skill
if ($LASTEXITCODE) { throw '请检查安装目标，已有安装不会被覆盖' }
node "$skill/scripts/resolve.cjs"
```

安装目标必须是尚不存在的`dol-dev-tools-paisley-park`目录。已有安装会拒绝覆盖；本命令不下载、删除或自动更新。安装内容为SKILL.md、位置解析器、显示名元数据agents/openai.yaml和本地位置记录、校验清单 `install-manifest.json`；说明链接指向同一份Tools文档。工具包本体需要留在原位置；源码包不包含机器专属位置记录。

在选定的工具包根目录运行 `node scripts/dol-dev.cjs --help json`，能离线查看版本和[同起点试玩](REPLAY.md)等功能。`play.action.observeMs` 列出延迟复查支持的宿主和等待范围。`scope: cli-only` 只描述命令入口，设备、依赖、授权和游戏状态还需单独检查。

如果实际调用的仍是 8.1.2，请用相应命令的 `--help`。该版没有 `--help json`、同起点对照和延迟复查。

## 从旧版升级

从 8.1.2、8.1.1、8.1.0、8.1 测试版或 8.0 升级时，保留旧 Tools、原有 SQLite 任务库和执行记录。将旧 Skill 目录移到宿主不会扫描的备份位置，确认原安装路径已空出，再从新包运行上方安装命令。解压新包不会自动更新全局 Skill。

请用新包的安装器同时更新 Skill、解析器和位置记录。单改 `tool-location.json` 会使安装清单失效。核对解析结果的 `version` 为 `8.5.0`、`root` 为新包目录，`cli` 和 `docs` 都在该目录下。Windows 启动脚本为 `DoL-Dev.cmd`，跨平台入口为 `node scripts/dol-dev.cjs`。

如果路径不符，先检查当前进程的 `DOL_DEV_TOOLS_HOME`。它优先于安装记录。临时切换工具时，按解析结果中的 `docs` 找对应指南。已安装 Skill 正文里的链接仍指向安装时的目录。解析失败可按下方步骤运行 `--diagnose`。

macOS、Linux 和 Windows 的 Node 入口相同。请在实际使用的宿主中检查安装与发现结果。保留旧 Tools 和 Skill，便于按需回退。升级前核对本页末尾的执行记录说明，不能用降级写入试探兼容性。

解析器核对绝对路径、包名、版本、真实CLI位置和基础文档；这是位置检查，不证明代码可信。先检查来源，再执行。安装成功只证明文件已写入；宿主何时重新扫描取决于实际 Agent 环境。按宿主支持的方法刷新或开启新会话，确认其可发现 Skill 并调用正确版本。当前回合显式读取或 resolver 成功不能冒充宿主自动发现验收。

<a id="resolver-maintenance"></a>

## 当前 resolver 诊断与维护

**检查旧安装**。在已核对的新版工具根目录运行。第一条检查项目自带入口，第二条把指定安装当作文件读取，不执行旧安装的代码。

```powershell
node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs --diagnose
node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs --diagnose --skill "$HOME/.codex/skills/dol-dev-tools-paisley-park"
```

查看 `source` 确认选择的是环境变量、位置记录还是项目入口。成功时 `version` 来自工具包，识别正式版本号和带 `-alpha.1`、`-beta.1`、`-rc.1` 这类数字后缀的预览版本号。其他自定义文本显示为 `null`。失败时查看 `code` 和 `hint`。例如 `SKILL.md` 出现 `checksum-mismatch` 表示正文与清单不符，原因仍需核对。保留原目录，按上方升级步骤向空位置重新安装。位置不可用时先核对目录是否移动。

指定 `--skill` 时需要安装清单。诊断不扫描其他安装、不执行工具包命令，也无法证明宿主已加载该 Skill。正式 7.2 及更早的解析器可能忽略此参数并输出本机路径，分享前请核对。

7.0 的 resolver 成功 JSON 字段保持不变。失败退出1，stderr提供固定代码、阶段及处理建议，不回显输入路径或原始异常：

| 代码 | 阶段 | 处理方向 |
| --- | --- | --- |
| RESOLVER_INSTALLATION_INVALID | resolve.installation | 核对四个安装文件和清单；保留原目录，向新的未使用目标完整安装。 |
| RESOLVER_LOCATION_INVALID | resolve.location | 核对位置记录，或显式指定已检查的绝对Tools根；不会扫描其它目录。 |
| RESOLVER_ROOT_INVALID | resolve.root | 改用明确的绝对路径。 |
| RESOLVER_ROOT_UNAVAILABLE | resolve.root | 核对所选目录、基础文档与读取权限；未自动回退或下载。 |
| RESOLVER_METADATA_INVALID | resolve.metadata | 核对package.json身份、显示名和非空版本。 |
| RESOLVER_ENTRY_INVALID | resolve.entry | 核对根内真实CLI普通文件，不能重定向到其它位置。 |

无法准确识别的异常仍报告原因未知，不猜测根因。显式环境覆盖优先于位置记录，但不会绕过其它安装文件的完整性检查；成功路径按原合同返回工具根目录。

维护者在源码仓库编辑 `scripts/resolve.cts`（Skill目录下），使用隔离开发包生成 `resolve.cjs`；权威TS与开发工具不随运行包分发；使用者和已安装Skill只运行预生成CJS，不需要TS编译器或loader。源码工作区的检查命令：

```sh
npm ci --prefix tools/typescript --ignore-scripts --no-audit --no-fund
node tools/typescript/build.cjs --check
# 修改权威TS后才生成，并审查对应CJS差异
node tools/typescript/build.cjs --write-production
```

开发检查使用锁定的 TypeScript 6.0.2。`--check` 分别核对 Node 和浏览器模块以及生成文件，不改写 resolver。以当前构建输出为准。源码生成使用协作锁、权限保留和多文件失败回滚。生成时不要同时编辑产物，外部编辑不受锁保护。生成失败应先保留现场，检查差异。

## 运行前提

8.1 工具包与维护源码要求 Node.js 26.0.0 或更新版本。一般诊断、帮助、Skill 安装、resolver 和独立 Chrome 观察无需 XState。持久任务（GER）还需要在实际工具根目录运行 `npm ci --ignore-scripts --no-audit --no-fund` 安装锁定的 XState 5.33.2，并使用 Node 内置的 SQLite。Windows 唯一启动器 `DoL-Dev.cmd` 仍向 Node 传递 `--experimental-sqlite`。安装不会迁移执行记录。

缺依赖拒绝不表示设备故障。只使用自有临时库做环境 smoke，不打开旧 Store 来测试是否加载成功。

当前源码的[九宫格](VIEWPORT.md#一张图检查九种布局)直接用独立 Chrome 拼图。两张 PNG 的像素比较需要带 Pillow 的 Python 3。`diff` 的 PNG 模式与 CE 定向验证默认在 Windows 调用 `python`，其他平台调用 `python3`。`doctor` 和 Perfetto 辅助调用默认使用 `python`。以上入口均优先使用当前进程设置的 `DOL_PYTHON`。建议设为已有解释器的绝对路径。终端和 Agent 宿主的 PATH 可能不同，请在实际调用进程确认。显式配置失效时请修正配置，工具不会安装依赖或切换到其他版本。

## 安装失败与重试

5.1 采用隔离暂存而非直接逐文件暴露入口。先完整读取必要源文件，再在目标同一父目录的本轮独占 `.dol-dev-tools-install-*` 中写入并核对字节；暂存文件不叫 SKILL.md，不供宿主发现。最终目标用 exclusive mkdir 创建（已有空目录、文件、坏链接或并发创建都拒绝），逐文件使用同文件系统的 exclusive hard link 发布，**SKILL.md 最后出现**。不用可替换 POSIX 空目录的 rename 来冒充“不覆盖”保证。

新安装包含 install-manifest.json。resolver 验证四个必要文件的存在与摘要，拒绝不完整安装；显式 Tools 环境覆盖只允许绕过过期 tool-location 内容摘要，不跳过其它完整性检查。旧安装/源码目录没有该清单时仍按原位置合同解析，不自动迁移。清单证明本地完整性，不是来源签名。需要实际支持文件 hard link 的本地文件系统；不支持时安全失败，不降级为可见的半写入口。

| 固定错误 | 可执行的处理 |
|---|---|
| SKILL_TARGET_EXISTS | 原目标保持不变。完整、残缺及来历不明目录都不能直接覆盖；保留它，选择另一个父目录下尚不存在的同名目标。 |
| SKILL_SOURCE_INCOMPLETE | 必要源文件缺失/不可读/超限，尚未发布安装；重新核对完整的可信 Tools 包，不能只补一份猜测的 YAML/脚本。 |
| SKILL_INSTALL_FAILED | 本轮可确认归属的临时文件已撤销；检查父目录权限及文件系统 hard link 支持后，可重试同一个未使用路径。 |
| SKILL_INSTALL_INCOMPLETE | 部分路径无法安全清理，保留现场，使用不同父目录的未使用目标重试。不能根据目录前缀自动删除残留。 |

撤销依据已记录的 inode 与预期字节，只处理检查时仍符合记录的本轮文件及空目录；检查发现身份或内容变化、资源归属不明确时保留残留，不递归删除未知目录。这些检查与 unlink/rmdir 不是同一原子操作，不能保证对其它进程在检查后持续替换或修改路径的原子保护。暂存目录创建成功但首次身份记录失败时，目录保留并返回 SKILL_INSTALL_INCOMPLETE，不在缺少归属依据时补做删除。父目录可能保留。安装完成但暂存清理无法确认时报告明确警告，不谎称临时资源已全部撤销。

这不是整个目录事务或断电保证。进程在入口发布前退出时，可能留下隐藏暂存及没有 SKILL.md 的最终目录，下一次安装会拒绝覆盖；resolver 拒绝其不完整清单。入口发布后退出时，安装可能已经完整但命令没有返回成功，先独立核验，不盲目重装。5.1 在 Mac 已测写入、权限、竞争及实际子进程中断。同版的 [Windows 补验](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/WINDOWS_5_1.md)已覆盖 NTFS 中文/空格路径、hard link、真实文件占用、竞争、失败及实际子进程中断，不外推其它文件系统。

<a id="gold-experience-install"></a>

## 历史安装参考

旧版安装实测保留在 [7.0 固定源码](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/8c5628fc2bd93cf6116e5cef3fe597315a2525f1/docs/SKILL_INSTALL.md)；需要旧包时使用对应 Release。Windows 的 NTFS/hard link、失败回滚及文件占用依据见 [5.1 平台参考](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/WINDOWS_5_1.md)，6.1 的边界见 [平台参考](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/WINDOWS_6_1.md)。这些旧版本命令和次数不是当前安装步骤。

## 解压包的依赖隔离检查

只在验证独立安装或缺依赖拒绝时使用。Node 会向祖先目录寻找依赖；解压包自身没有 `node_modules`，仍可能借到源码工作树的 XState。先用解压包 `package.json` 建立 `createRequire` 并检查实际 `resolve('xstate')`，记录执行进程的环境和解析位置；GUI/CLI 版本可运行不能替代这一检查。

缺依赖试验应在确认没有祖先 XState 的独立目录执行，保留原失败和解析结果。正常安装按原锁文件进行，再核对依赖解析到候选包自己的目录。使用自有 smoke Store，成功或失败都先关闭句柄，再删除本轮拥有的文件；不改全局依赖、旧 Store 或原安装。

5.0 RC.1 验货实际遇到这一问题：初次解压借到源码树依赖，改用独立目录后真正缺依赖的拒绝成立，安装后自有 Runtime smoke 通过。这是验货条件修正，不要求每个诊断任务额外测缺依赖，也未改 Runtime。关联与限制见 [C 后续记录](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/PAISLEY_PARK_5_0_C_FOLLOWUP.md)。

## 升级前的执行记录

保留原有 SQLite 库。首次使用原生重建前，按[数据重建与旧记录](RESOURCE_GENERATIONS.md#数据重建与旧记录)做一致备份。升级安装不会清除未决，也不能据此判定过去的操作成功。

移动 Tools 时核对新根目录，再在当前进程设置 `DOL_DEV_TOOLS_HOME`。它优先于安装记录和仓库相对位置。搬迁后机器专属链接可能过期，以解析结果为准。需要[历史安装步骤](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/blob/381cc56392f4d66b42a196be858a37a518f94edc/docs/SKILL_INSTALL.md)时请配合对应版本阅读。
