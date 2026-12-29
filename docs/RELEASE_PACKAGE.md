# 候选包内容与验货

发布 ZIP 使用固定提交的 `git archive`，由根目录 `.gitattributes` 的 `export-ignore` 控制文件清单。退役实验可从原 Git 提交追溯。排除清单只影响当前归档。

Windows 的系统 Git 可能配置 `core.autocrlf=true`，导致归档文本与 Git blob 字节不同。为保持固定提交的字节，不修改全局配置，归档命令显式使用 `git -c core.autocrlf=false -c core.eol=lf archive --format=zip --prefix=DoL-Dev-Tools-VERSION/ --output=NEW_ZIP FULL_COMMIT`，替换占位符并使用尚不存在的输出。仍须逐文件核对，不能把“仅换行不同”当作字节验货通过。

包内保留 CLI、生产模块、可选 Integration、Probe、Schema、一个项目 Skill、当前指南、许可证与使用示例。完整测试、实验夹具、过往版本的验收流水和内部计划留在 Git。历史链接指向当时的固定源码，离线使用所需的兼容条件仍在包内。

正式 Release 只附工具 ZIP、SHA256SUMS.txt 和 artifact-manifest.json。manifest 记录固定提交、ZIP 摘要和逐文件清单。GitHub 自动生成的源代码压缩包不能代替命名的工具包。游戏、APK、第三方资源、SDK、node_modules、私人 Profile、存档、账本、截图和原始日志均不打包。

## 本地验货

使用新目录，保留以前的 ZIP 和验证记录。先在 Git 工作区运行 `npm test`。解压后用 `npm run check` 查看 CLI 版本和 Skill 解析位置，核对路径确实指向本包。完整测试需要 Git 工作区中的 `tests`，在工具包中执行会给出提示并退出。

1. 固定源码与导出属性：实际 ZIP 文件集合等于该提交允许导出的集合，文件字节能对应 Git blob。
2. ZIP 路径、敏感文件、许可证、锁文件、摘要及包内文档链接。
3. 在独立于源码依赖的目录解压，验证 help/version、npm run check 和生产依赖清单。
4. 运行受影响入口测试、隔离 Skill 安装/resolver 与独立环境实际操作，保留重要失败证据。

只整理文档和导出清单时，复用未失效的业务与设备证据；不把此前实机结果计为本轮新通过数。manifest 描述来源和字节，验货结果单独记录，公网发布另按实际授权执行。

## 发布执行必须失败即停止

PowerShell 的 `$ErrorActionPreference` 不能单独替代原生命令退出码检查。Python 断言、Node 测试或 Git/GitHub CLI 退出非零后，未显式检查的组合脚本仍可能执行下一条命令。每次原生命令返回后，立即保存并核对 `$LASTEXITCODE`；不能等另一个原生命令覆盖它。

```powershell
# 示意：替换为已经审查的检查入口与固定输入。
& python -X utf8 REVIEWED_AUDIT.py FULL_COMMIT NEW_CANDIDATE
$checkExit = $LASTEXITCODE
if ($checkExit -ne 0) { throw "Candidate audit failed: $checkExit" }
# 此处还须验证实际结果中的状态、源码提交及 ZIP 摘要。
# 退出 0、结果文件存在或旧的 passed 标记都不能单独授权发布。
```

验货和远端写操作分开执行，不能在未经核实的检查后顺序拼上发布命令：

1. 固定最终候选，核对实际 ZIP、隐私、清单、来源和安装；失败就保留候选及原错误，不推送后续发布阶段。
2. 验证所需 CI 已完成且 success，head SHA 与该候选来源完全一致；未知、排队中或失败都不进入发布写操作。
3. 只执行已授权的 main 合并、Tag、Release 和明确资产上传。逐项检查退出码及真实状态；前一步失败不执行依赖步骤。
4. 发布后读回 Release/Tag/main 和资产字节。若一部分已完成，先核实实际状态，只补缺失部分，不重复创建、覆盖旧版或重写公开历史。

更改源码或候选输入后，旧成功结果不能冒充新候选结果。文档之外的运行逻辑未变时可明确复用有效测试，但最终包内容、摘要及所需 CI 必须对应最终来源。后续规范补丁也不能悄悄移动已发布 Tag 或替换已验货资产。

## 9.0 研发分支的本地复核

在 Git checkout 中，使用包含 `git check-attr --source` 的 Git 和 Python 3.9 以上。用实际完整提交和新目录替换占位符，先在工作区完成测试。第一条命令只写本地目录，第二条只读复查。两条均核对标准 Git 归档、文件集合、成员 CRC、Git blob、版本和锁、项目 Skill、常见私密路径与凭据标记、当前文档内联链接及锚点。每次检查退出码和返回的提交身份。

```sh
python3 -B experiments/ge9/archive.py FULL_COMMIT NEW_DIR
python3 -B experiments/ge9/archive.py FULL_COMMIT NEW_DIR --verify
```

脚本留在开发仓库。内容扫描仍需要配合人工审阅，不能判断每个样例的来源。研发包不构成正式发布许可。
