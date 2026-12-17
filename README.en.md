# DoL Dev Tools — Gold Experience

[**Download 8.1.1 ZIP**](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/download/v8.1.1/DoL-Dev-Tools-8.1.1.zip) · [中文](README.md) · [Release notes](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.1.1) · [Upgrading](#upgrade-or-connect-codex) · [Feedback](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience is a desktop toolkit for DoL mod authors. If a button stops responding at larger font sizes, you can see what’s covering it, try a CSS fix without replaying the scene and check which game values changed after a click.

Use the command line or [work with an agent](#upgrade-or-connect-codex). Starting with a story idea? The [creator guide](docs/CREATOR.md) shows how to turn a choice at a café into a playable scene. Most linked guides are in Chinese.

## Get started

Install **Node.js 26 or newer**. Extract `DoL-Dev-Tools-8.1.1.zip` into a new folder on your computer, outside ModLoader. Run these commands there. The first should print `8.1.1`.

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
```

On Windows, you can use `.\DoL-Dev.cmd` in place of `node scripts/dol-dev.cjs`.

| What you have | Where to start |
| --- | --- |
| Just the toolkit | [Try the button example](#try-a-fix-without-game-files). No game, phone or agent required. |
| A local game HTML file | [Launch a separate Chrome instance](docs/PC_RUNTIME.md) and select the page to inspect. |
| An Android test app | [Run `doctor`](docs/DIAGNOSTICS.md#快速入口) with an authorized ADB connection. Page inspection requires a debuggable WebView. |

For desktop use, skip `doctor`. A `partial` result due to missing ADB or a device doesn’t block the example.

### Try a fix without game files

Run this in Windows PowerShell. It edits a copy of a sample page and checks it in a separate Edge profile.

```powershell
New-Item -ItemType Directory -Path artifacts -Force
node examples/workshop/verify.cjs artifacts/workshop-001
```

Open `artifacts/workshop-001/` and compare `before/screenshot.png` with `after/screenshot.png`. Look for the blue **+** button near the top left. It should be larger in the second image. Check `workshop.json` for the change from **20×20 to 48×48** and `css-contract` in `comparison/compare.json` for the styles that changed.

Use a fresh name such as `workshop-002` each time. For [another Chromium browser](docs/WORKSHOP.md#可运行的独立夹具), set `DOL_WORKSHOP_BROWSER` to the full executable path, create `artifacts` and run the same `node` command.

## Work on your mod

For options, add `--help` to a command, e.g. `node scripts/dol-dev.cjs host start --help`. Use `--help all` for the full list.

### Fix the interface

| Problem | What to try |
| --- | --- |
| A visible button won’t respond | [`audit --mode hitboxes`](docs/INSPECTORS.md) checks which element is at the button’s center. Inspect styles with `snapshot --only dom,css`. |
| The layout breaks with larger text | [`audit --mode contact-sheet`](docs/VIEWPORT.md#一张图检查九种布局) compares three viewport sizes at three font scales. Requires Python 3 and Pillow. Test touch on a real phone. |
| Replaying a scene takes too long | [`inject`](docs/PREVIEW.md) creates a before-and-after slider. In a dedicated Chrome window, add [`--watch 300`](docs/PREVIEW.md#边改边看) for five minutes of live CSS, PNG or WebP previews. |

### Playtest and troubleshoot

| Question | What to try |
| --- | --- |
| Did the choice change the right values? | [`play action --state-diff yes`](docs/STATE_DIFF.md) compares nested fields and array entries. Changes that revert between observations won’t show up. |
| What led up to an error? | Start [`star watch`](docs/STAR.md) before playing. On the first error it saves recent actions and tries to take a screenshot. |
| Why does it only break with two mods enabled? | [Inspect patches, CSS rules and canvas layers](docs/MOD_AUDIT.md). Search your local code with [`source`](docs/GAME_SOURCE.md) and test each mod separately. |
| How can I repeat a route? | Check the current state with `play observe`. Add `--gameplay yes` if you need the choices. Replay steps with [`play journey`](docs/ACTIONS.md) and check the result in the game. |

### Verify a fix or pick up a project

- [Compare captures](docs/EVIDENCE_TOOLS.md) with `evidence` and `diff`. Review screenshots, logs and page contents before sharing them.
- [Rebuild on save](docs/DEV_RECEIPT.md#保存后自动重建) with `project live`. Provide a build script, resource list and expected results to verify loaded scripts and behavior in a separate Chrome instance.
- [Resume work](docs/DEV_RECEIPT.md) with `project resume --receipt . --format text` in the original receipt directory. Check the source, build and loaded scripts before relying on earlier results.

## Upgrade or connect Codex

Keep your old tools, Skill and task records. **Upgrading from 8.1.0?** Your commands still work. On a dedicated Chrome page started with `host start`, you can now omit `--test-environment yes` for `inject`, `star watch --target` and `audit --mode contact-sheet`. The grid also lets you omit `--exclusive-metrics yes`. Use a page with no other viewport emulation running. If you installed the Skill globally, [update it](docs/SKILL_INSTALL.md#从旧版升级) to use the new folder.

**Moving from [8.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0)?** Update your scripts first. These old commands no longer work.

| 8.0 | 8.1 |
| --- | --- |
| `Paisley-Park.cmd` | `DoL-Dev.cmd` |
| `pc-start` | `host start` |
| `pc-action --host-file FILE` | `play action --target chrome:FILE` |
| `source-find` | `source` |
| `dev-receipt resume` | `project resume` |
| `animation-frames`, `network-scenario` | Removed |

See the [full migration table](docs/CURRENT_STATUS.md#从-80-迁移) for more examples. The 8.1 beta commands still work.

Point your agent at the [bundled Skill](.agents/skills/dol-dev-tools-paisley-park/SKILL.md) or [install it in a new directory](docs/SKILL_INSTALL.md). Verify which copy your agent loaded. You can install the Skill, run diagnostics and search code without `npm ci`.

For goals that span sessions, run `npm ci --ignore-scripts --no-audit --no-fund` in the toolkit folder. Check progress with [`play status --goal DIR --format text`](docs/GAMEPLAY.md). Keep the original database and records. Don’t repeat an action if its outcome is unknown.

[Development workflow](docs/DEVELOPMENT_FLOW.md) · [Toolchain](docs/TOOLCHAIN.md) · [Integrations](docs/INTEGRATIONS.md) · [Verify a package](docs/RELEASE_PACKAGE.md) · [Version and test coverage](docs/CURRENT_STATUS.md) · [History](docs/HISTORY.md)
