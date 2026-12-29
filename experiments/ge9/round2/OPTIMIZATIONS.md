# Mac 第二轮 · 交付、操作与计时

2026-12-29，macOS 27.2.1 arm64，Node 26.13.0，Python 3.9.6，Chrome 159.0.8154.113 无头。使用隔离的新 Profile、回环 HTTP 和中性作品。产品起点为 [edcbdcd](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/edcbdcd1e0e896891721bb64b6c770d864ff93a0)，对照固定在 [570483b](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/tree/570483bdacfbdbd30c564e35dcde452ed7aa0199)。未发布。首轮任务耗时保持原样，见[原记录](../COMPARISON.md)。

## 改了哪些高频操作

| 原来的卡点 | 目前怎么做 | 反例或限制 |
| --- | --- | --- |
| 接手只拿到包和源码，验证脚本留在旧工作区 | [交付检查脚本](../../../docs/DEV_RECEIPT.md#把可复跑的检查交给接手者)，`project verify --from v2 --previous v1` 从同一份结果找源码、入口、检查和回退关系 | `checks` 不进安装 ZIP，核对不执行脚本。成员不变而源码副本变动仍能发现 |
| 点击后还要另接 CDP 读结果 | 同一个 [play session](../../../docs/ACTIONS.md#连续探索) 用 `read` 或 `click` 的 `read` 读一个结果区域。关闭时给计数 | 遮盖、旧引用、文档变化、选择不唯一、含编辑区、文字被截断分别处理。读不到不会补发输入。需要特殊观察仍可单独用 CDP |
| 首屏布局互相影响，猜端口、抄绑定、交接时重写接线 | [全新视口](../../../docs/PC_RUNTIME.md)用 `--port auto --viewport 390x844`，读取首行 `hostFile`。[可复制检查](../../../examples/workshop/check-session.cjs)用独立管道管理生命周期，只改顶部的页面检查 | 窄宽实例各自的第一行脚本看到指定尺寸，各自加载一次。换标签再回原标签仍保护原视口。故意把 +1 改成 +2，目标点击成立而断言失败。错装包先于输入被拒 |
| 逐段手工加总，难发现缺损 | [play history](../../../docs/GAMEPLAY.md#接手时先看什么)用 `--summary yes --also OTHER_DIR` 复核两个目录 | 清单被改后，不计这段的步骤，退出 2。部分失败仍显示已收到的操作。历史不推断当前文档、实际游戏结果或整题用时 |
| 反复核对同一个小包 | 在同一 `play session --task DIR --delivery DELIVERY` 内复用一次成功的解析结果。每次先核对文件并比对实载脚本，再次盘点磁盘 | 限当前会话最后一份 ≤1 MiB 的相同 ZIP，解析结果 ≤2 MiB。成员、转换、解释器或字节不一致时重读。实载时改同尺寸、同时间戳的源码，第三次点击未发出 |

没有给普通探索追加打包或落盘前置。无须交付物核验时直接用 `play session`。重复的已知路线也可用 `play journey`。

## 小包解析的独立计时

先测范围最清楚的一处。只换 CLI，从 [4c15536 到 a54221e](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/compare/4c15536a2fdee10076087b7cb4eb5b9a8f147b86...a54221ef0a279be802002f3f19197fb20977a006)。两个固定源码归档分别核对了 103 个 scripts、probes 运行文件的 Git blob。取同一份首轮修订版照相馆 ZIP，SHA-256 为 `fb5fe6c56beeb15f177e2129f0570b1d8f0bb3614226a50b1336a100ced26fc1`。每次新开独立实例，装载实测 ZIP 成员，固定 1100×880，在六晚中连续接单三次、陪聊三次。每步重新看控件和点击，均开启任务记录及逐次交付核对。独立观察者采集实际页面点击和文字，不改变操作。

| 8 组配对，交替先后次序 | 中位数 | 最小到最大 |
| --- | ---: | ---: |
| 改前整条路线 | 5.176 秒 | 3.502–6.884 秒 |
| 改后整条路线 | 2.710 秒 | 2.168–5.645 秒 |
| 每组相减 | 2.033 秒 | 0.915–3.942 秒 |
| 每组节省比例 | 45.1% | 13.9%–57.3% |

16 轮共 288 次可信点击，标签与状态轨迹摘要一致。中位数按各配对的差值计算。见[原始计时列](routes.csv)，按试验次序排列，`round` 从 0 开始。`routeMs` 从启动操作会话计到最后一次操作响应，含 `sessionStartMs`，不含 `startHostMs`。`routeEndMs` 另含会话关闭。`span` 是页面内首末点击间隔，`bytes` 是会话收发中计量的响应字节。`proof` 为可信性、标签、渲染文字组成的序列摘要。

另跑一对，仅记录调用不替换返回值。ZIP 解释器启动 36 → 1 次，代表脚本实载核对 18 → 18 次。该对 Node 进程各自的峰值常驻集为 102208 与 105520 KiB，单对无法估计长期内存开销。此结果只计这一条小包路径，不能用来解释整题几十秒或几分钟的差距，也不支持推算 Token。

## 运行包和自动检查

固定工具提交的 GitHub [检查](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/actions/runs/52484130594)成功。下列为本机记录。独立归档、复核、宿主发现的命令与[首轮方法](../MAC.md#独立-zip-与安装)相同，使用本轮提交和全新目录。可复跑命令和测试文件列表见[跨机接续](../WINDOWS.md)。

| 入口 | 通过 | 失败 | 跳过 |
| --- | ---: | ---: | ---: |
| `node --test --test-concurrency=1 tests/*.test.cjs`，配置隔离 Chrome、SugarCube 2.37.3 通用引擎和独立 Python | 472 | 0 | 1 |
| `node --test tools/typescript/test/*.test.cjs` | 5 | 0 | 1 |
| `python -B -m unittest discover -s tests -p 'test_*.py'` | 10 | 0 | 0 |
| 指定 `GE_ARCHIVE_CLI` 后重跑重点 CLI、交付、视口、会话、中断等 | 41 | 0 | 0 |

两处跳过都需要 Windows 文件占用语义。复测数不与原套件相加。Android 项是合同替身。`node tools/typescript/build.cjs --check` 核对 78 个 Node 模块、21 个 DOM 模块与 121 个生成物。`node tools/typescript/check-types.cjs` 含 68 个负例。

- `archive.py` 构建和 `--verify` 均成功，203 个文件、316 处本地链接检查。ZIP SHA-256 为 `cefe01d49d02b07cafcfaee98392f82df18da7afa23faad192dfb4222bdcd99c`。外部全新目录无 node_modules，`npm run check` 成功，包含新示例，不含试验和回归目录。
- `discovery.cjs` 用独立 HOME 与 Codex CLI 0.180.0-alpha.5.1 实际枚举。安装前 0，安装后 1 个已开启的用户 Skill，15 处文档链接检查通过。重复安装被拒、5 个文件和既有配置保留，未启动模型或修改日常环境。
- 调整中遇到的失败包括测试里变量重名、过早读取异步事件、示例把错包诊断简化为笼统提示。分别修正了测试、改为限时只读轮询、透传固定诊断。独立标签重绑的反例在原实现拿到空尺寸，修正后保留原标签的固定保护。没有重试输入来填补缺失回执。

## 独立核对

见[冻结判据](PROTOCOL.md)。[复查脚本](recheck.cjs)从原 ZIP 读取唯一成员，核对可编辑源码和当前文档脚本文本。所有组用相同的工具启动隔离环境，随后直接用 CDP 和事件目标检查，不依赖原作者的验证脚本、GE 的点击结果或摘要。运行前审阅作品和输入，输出目录包含浏览器资料及页面文字，只留本机。脚本要求本组的中性 DOM 结构。自创内容是否符合创意还要阅读六晚结果。

```sh
node experiments/ge9/round2/recheck.cjs station FIXED_ZIP ENTRY_JS 390x844 NEW_DIR
node experiments/ge9/round2/recheck.cjs create V1_ZIP ENTRY_JS 1100x820 ANOTHER_NEW_DIR
```

设置 `GE_TEST_CHROME` 和 `DOL_PYTHON`，从固定独立包取 `GE_ARCHIVE_CLI`。首个参数也可选 `update`、`station-old`、`station-partial`、`photo-old` 或 `photo-new`。校准用原版抽屉、只修焦点的版本和同时修复外部按钮的版本。第二个版本两个视口都能关上抽屉，但只命中 6/7 个目标。第三个版本各命中 7/7。首轮照相馆原版的未选对白两路各一种，修订版各三种。

## 从创作题发现的启动问题

[对照固定后的一次修正](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/commit/84c9a88b6d3cf9a6f6c74e55190e943b2667d44d)来自这轮首作。三个会话都遇过回环监听限制。两个工具组都先看了没有扩展的原始页面。9.0 组把脚本放到 HTML 旁边，没给资源清单，服务器只开放了 HTML。它核对实载时发现 404，改写了 HTTP 服务，随后又遇到导航前读空 URL。它还猜了不存在的 `host stop`。这些时间留在原成绩中。

- [隔离宿主](../../../docs/PC_RUNTIME.md#资源清单)新增 `--asset ABS_FILE`，用一个明确选择的文件名映射根路径。只给 HTML 时仍不提供相邻文件。相同映射下与多文件清单的 `resourceDigest` 一致。首行返回 `resourceFiles`，就绪前发现脚本、样式 GET 404 时给出数量和处理建议。不会列出请求路径，也无法覆盖延迟加载。
- 回环拒绝与端口占用分别报 `PC_LOOPBACK_DENIED`、`PC_LOOPBACK_BUSY`。错误限定在开启本地服务阶段。本机真实拒绝、获准启动、已占用端口上的原服务继续可用都已核对。额外注入两类权限码、端口占用与意外错误，后者不猜原因。猜错 `host stop` 会说明如何关闭自己的实例。
- 另取 9.0 首作的原始 ZIP，用 `--asset` 启动，再用浏览器核对文档和执行脚本。Chrome 未必能返回 `no-store` 页面的缓存正文。把 HTML 快照核对与代表脚本实载分开后，原始作品六晚通过。保留首次失败。
- 随后用 [check-session.cjs](../../../examples/workshop/check-session.cjs)替换手写的服务和协议接线。只改顶部业务函数，把脚本列入 `checks`，从新交付目录安装。ZIP 与原工具构建的不同，唯一成员逐字节相等。390×844 六晚 18 次点击、18 次完整读取、18 段交付核对，次晨回信与两项累计值通过。没有另开观察连接。该复验由熟悉工具的人完成，不计入会话用时。仍需观察陌生接手者会不会主动选用。


### 让新包运行原作和维护版

使用修正后的独立 ZIP，再从两位作者交付的 `entry.js` 制作 `v1`、`v2`。它们与创作、换人维护两份原始 ZIP 的脚本成员分别一致。保持两个版本的作品代码原样，不把作者第一次试跑或新会话计时替换掉。

1. 只把第一份交付移到新目录，先跑原检查。修改可编辑副本，保留原检查里的夜次、回信、收入和故事数断言，增加未选对白和“昨晚未选”的断言。`project pack --previous v1` 后再用 `project verify --from v2 --previous v1`，回退副本核对通过。
2. 让新检查跑原版，正确声明原版交付。实载吻合，但第一晚次晨的新增断言失败。再把原版作为新版运行，`PLAY_DELIVERY_MISMATCH` 在点击前阻断，未建操作历史。两次都没有写出通过记录。
3. 新版用两个独立 Profile，分别以 390×844、1100×820 启动。两次各 18 次输入、18 次完整读数、18 段实载核对。`play history --summary yes --also` 对照得出不同 Profile、不同文档、同一交付。再换首版和维护版比较，`sameDelivery` 为 `false`。
4. **实际失败**。第一次新开窄屏时 `Page.getFrameTree` 超时。启动记录中项目首页 GET 为 0，无就绪绑定、操作目录或成功证据。确认该实例进程已退出，保留失败目录，另启新实例才完成上面的窄屏检查。没有自动重放输入。单次超时不足以断言设备故障或推导全局延时设置。

`84c9a88` 的[分支检查](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/actions/runs/52489754653)通过。Mac 重点回归使用 `node --test --test-concurrency=1` 跑 `pc-http`、`pc-session`、`pc-startup-diagnostics`、`host-viewport`、`cli-errors`、`workshop-check` 六个 `tests/*.test.cjs` 文件，58 通过。独立归档和逐项复核通过，203 个文件、316 处本地链接，SHA-256 为 `75c90c3baaffeda8d77f855f5ba01ecc9b3058b55337ced4fd06692810550f9a`。含空格的独立解压目录中 CLI 正常，没有 `node_modules`。用隔离配置重跑 Codex 宿主发现，0 → 1 个启用的用户 Skill，15 个链接有效，拒绝覆盖，5 个文件及原配置保留。
