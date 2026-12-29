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
