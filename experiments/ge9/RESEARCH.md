# Gold Experience 9.0 的技术选择

2026-12-29，Mac 研究记录。关键判据是从一句需求到下一次改版，Agent 能否独立交付、识别误判、接续上一次中断。论文和官方资料用于选实验。是否把工具交给用户，取决于实际跑出来的结果。

## 从整件作品衡量收益

[Odysseys](https://arxiv.org/abs/2604.24964) 指出长任务只记通过或失败会丢失中段信息。[Efficient GUI Agents](https://arxiv.org/abs/2609.02309) 将观察、记忆、操作与系统开销一起研究。两者启发我们把首次制作、交付给新会话、维护和故障修复分开记录，并保留整件任务的墙钟耗时。[OpenAI 的 Skill 评估方法](https://developers.openai.com/blog/eval-skills/)也强调实际任务和可核验的结果。

[九次独立尝试](COMPARISON.md)里，无 GE 也能完成创作和后续改动。9.0 没有跑出总耗时优势。换乘站排障中，无 GE 组确实关上了抽屉，但目标按钮没收到点击。它提醒我们在下一次测试开始前写清谁应该收到输入。9.0 保留点击见证与可重建的交付物，把能直接完成的通用工作留给 Agent。样本不足以推断普遍成功率，拿不到的 Token 不估算。

## 怎样拿到足够的现场

[Read More, Think More](https://arxiv.org/abs/2604.01535) 在其测试条件下发现，模型能力和推理预算会影响哪种观察表示更有用。简短输出不能以失去必要信息为代价。我们对照了官方 [Accessibility](https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/Accessibility.pdl) 和 [DOMSnapshot](https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/DOMSnapshot.pdl)，也试了局部查询。

- [同一页面实测](OBSERVATION.md)中，追加 3100 个静态元素后完整 AX 结果约 1.86 MB。受限查询只返回 635 字节，**也漏掉了末尾控件**。因此 `look` 返回上限标记，可以改用指定区域查询。`inspect` 按需从浏览器取单个节点的角色和名称。需要样式、图片、原文或其它上下文时另取对应证据。
- 对通用浏览器调查可直接使用 [Chrome DevTools CLI](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/cli.md) 与[官方 Skills](https://github.com/ChromeDevTools/chrome-devtools-mcp/tree/main/skills)。本机对照的 CLI 为 1.17.0。它能处理这里的开放 Shadow DOM，但悬停期间节点替换的三次尝试都点到了替身。仅对本次版本、页面和点击方式成立。
- 9.0 复用现有 Action 与 Journey，将控件引用、目标核对、异常通知放在前台 `play session`。关闭即释放会话连接，主 Chrome 由启动者管理。会话结束后没有跨进程监听保证。尚无实证需要自建后台守护进程或 MCP 服务。若真实长任务在进程切换时持续漏报，先记录具体丢失窗口，再选常驻方案。

## 记录事实和复现实验

- [第 201 步实验](HANDOFF.md)用追加文件与 Node 内置 SQLite 对照。选择后者用于可选历史和写入互斥，依据是多段检索、并发和终止后的释放。普通观察不用先建任务。去掉独立试玩状态机、消费与审批逻辑，保留旧版本解释历史数据。
- [变更复验](REPRO.md)以旧版、行为仍错的候选和修复版对照。触达同一函数仍可能得到不同结果。用实际输入、焦点和行为作判据。每步重采集改变了输入间隔，因此将正常测量、深入调查和视觉评审分开。普通脚本已能保留各轮失败、超时与缺测，无需为此新增矩阵语言。
- 测试时允许尝试重复消费和主动连点。实际打开的是哪个测试副本、输入几次、页面收到几次、结算几次分别记录。复现路径缩短后若只剩余额不足，丢掉了原有的重复结算，就保留原轨迹。

## 能否直接分发 TypeScript

[Node 官方说明](https://nodejs.org/api/typescript.html)区分可擦除类型语法和依赖转换的语法。内建执行不按 `tsconfig.json` 编译，也不代替类型检查。下面的实验限定在本机 Node 26.13.0。

```sh
node experiments/ge9/native-ts.cjs
```

在合成工程上分别用 `source-find.mts` 和已生成的 `source-find.cjs` 查询 Passage、Widget、中文文本、选择器、事件、符号、路径和不存在的文本。关闭编译缓存，交替顺序，每种各启动 12 个子进程。每次进程执行完整的八项查询。两者返回的数据全部相同。

| 测量 | 原生执行 | 现行生成物 |
| --- | ---: | ---: |
| 一次启动与八次查询的中位时间 | 178.5 ms | 143.4 ms |
| 正式入口 `--version` | 仅保留权威 `.cts` 文件和包信息的副本退出 1，SyntaxError | 退出 0，版本正确 |

单文件试验可行，当前入口没有直接替换条件。保留 Node 和浏览器两套类型环境及产物一致性检查。若未来入口改为能直接运行的模块语法，再用同一试验核对功能和分发成本。这里没有比较全面改写后的性能。

## 安装后宿主能否真正找到工具

采用本机 [Codex App Server](https://developers.openai.com/codex/app-server/) 的标准输入输出接口，参考[上游 Skill 枚举测试](https://github.com/openai/codex/blob/main/codex-rs/app-server/tests/suite/v2/skills_list.rs)。给脚本一个已独立解压的包根目录、Codex 可执行文件和一个尚不存在的私有目录。父目录应位于仓库与个人 Skill 目录之外。

```sh
node experiments/ge9/discovery.cjs "$PACKAGE_ROOT" "$(command -v codex)" "$FRESH_PRIVATE_DIR"
```

在空工作目录和全新 `CODEX_HOME` 中，本机 `codex-cli 0.180.0-alpha.5.1` 两次独立试验均得到以下结果。

1. `initialize` 后调用 `skills/list`，安装前没有本 Skill。解压包自身的 resolver 指向当前包。
2. 通过正式 CLI 执行 `install --out` 后，重开本地宿主。唯一命中的 Skill 已启用，范围为 `user`。安装路径、解析得到的 CLI、版本、`--help json` 和 14 个本地文档目标匹配。
3. 再次安装报 `SKILL_TARGET_EXISTS`。宿主仍识别同一份，五个文件和配置标记的摘要保持一致。加强版检查还要求宿主干净退出。

没有对模型发起推理请求。宿主枚举证明可发现性，自动选用、实际创作效果与 Windows 安装需要各自的证据。

## Android 交给实机裁决

本机没有调用 Android 设备或安装 SDK。以下是查阅过的候选入口，未核验家庭端版本。

- [Android CLI 命令表](https://developer.android.com/tools/agents/android-cli/commands)列出布局调查、手势与按键等能力。[Android Skills](https://developer.android.com/tools/agents/android-skills) 可从 `android skills list` 发现，[知识库](https://developer.android.com/studio/gemini/access-helpful-resources)可用 `android docs` 查阅。实测时先看当地安装版本的帮助。只在目标身份、实际执行反馈和资源清理都满足当前任务时复用。
- [WebView 远程调试](https://developer.chrome.com/docs/devtools/remote-debugging/webviews/)需要应用提供可调试的 WebView。[ADB](https://developer.android.com/tools/adb) 支持转发。现有工具继续核对专用测试 APK、所属用户、进程、页面与文档。官方工具能发现某页本身无法证明它属于我们的测试副本。
- 若同设备记录确实显示连接或输入是瓶颈，再对照官方输入和可选设备端实现。手指、系统手势、CDP 鼠标分别验收。需要帧归因时再对齐应用标记和系统轨迹。未测先不承诺延迟或上屏时间，也不把 APK、JDK 或 Gradle 变成桌面包依赖。

[Windows 接续与验收](WINDOWS.md)保留首次盲测、真实加载和设备条件。研究用脚本与运行材料不随工具包分发。
