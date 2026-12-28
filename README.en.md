# DoL Dev Tools — Gold Experience

> **Let the model choose how to solve the problem. Let the toolkit provide facts you can verify.**

[**Download 8.5.0 ZIP**](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/download/v8.5.0/DoL-Dev-Tools-8.5.0.zip) · [中文](README.md) · [Release notes](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.5.0) · [Upgrading](#upgrade-or-connect-codex) · [Feedback](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience is a local toolkit for DoL mod authors. For a CSS value, a screenshot or a text search, use your browser or editor directly. Reach for this toolkit when you need to answer one of these questions.

| Question | Start here |
| --- | --- |
| Which page am I testing? How do I clean up? | [Dedicated Chrome](docs/PC_RUNTIME.md) or [Android WebView](docs/DIAGNOSTICS.md#快速入口) |
| Did my build include the change? Did the page load it? | [Check the source, packages and loaded scripts](docs/DEV_RECEIPT.md), then test the behavior |
| What blocked a button or changed a layer or game variable? | [Hit testing](docs/INSPECTORS.md), [mod diagnostics](docs/MOD_AUDIT.md) and [state changes](docs/STATE_DIFF.md) |

Use the CLI or [work with an agent](#upgrade-or-connect-codex). Enable [persistent playtests (GER)](docs/GAMEPLAY.md) when work spans sessions or an action must not be repeated. For a story idea, start with the [creator guide](docs/CREATOR.md). Most linked guides are in Chinese.

**Upgrading from 8.1.1?** A button hidden behind a panel could still pass a click test in earlier versions. `web-click` now checks what the mouse would hit. [Check older scripts](docs/CURRENT_STATUS.md#from-811) before running them.

**New in 8.5**  [Play twice from the same starting point](#play-twice-from-the-same-starting-point) and see which step changed focus, a control or a game value.

## Get started

Install **Node.js 26 or newer**. Extract `DoL-Dev-Tools-8.5.0.zip` into a new folder on your computer, outside ModLoader. Run these commands there. The first should print `8.5.0`.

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

For options, add `--help` to a command, e.g. `node scripts/dol-dev.cjs host start --help`. Use `--help all` for the full list. On a bound Chrome page, replace `HOST_JSON` and the button selector to try a quick query.

```sh
node scripts/dol-dev.cjs audit --mode cascade --target chrome:HOST_JSON --scope "#confirm" --property width
node scripts/dol-dev.cjs audit --mode hitboxes --target chrome:HOST_JSON --scope "#confirm"
```

Read the computed value and `centerHit` in the terminal. To keep details, add `--out style-check` to the first command or `--out hits.json` to the second.

### Fix the interface

| Problem | What to try |
| --- | --- |
| A visible button won’t respond | [`audit --mode hitboxes`](docs/INSPECTORS.md) checks the center. [`web-click`](docs/ACTIONS.md#固定动作) sends mouse input. `web-activate` can trigger a covered control and cannot prove reachability. |
| The layout breaks with larger text | [`audit --mode contact-sheet`](docs/VIEWPORT.md#一张图检查九种布局) compares three viewport sizes at three font scales. Chrome assembles the image. Test touch on a real phone. |
| Replaying a scene takes too long | [`inject`](docs/PREVIEW.md) creates a before-and-after slider. In a dedicated Chrome window, add [`--watch 300`](docs/PREVIEW.md#边改边看) for five minutes of live CSS, PNG or WebP previews. |

### Playtest and troubleshoot

| Question | What to try |
| --- | --- |
| Did the choice change the right values? | [`play action --state-diff yes`](docs/STATE_DIFF.md) compares nested fields and array entries. Changes that revert between observations won’t show up. |
| What led up to an error? | Start [`star watch`](docs/STAR.md) before playing. On the first error it saves recent actions and tries to take a screenshot. |
| Why does it only break with two mods enabled? | [Inspect patches, CSS rules and canvas layers](docs/MOD_AUDIT.md). Search your local code with [`source`](docs/GAME_SOURCE.md) and test each mod separately. |
| How can I repeat a route? | Check the current state with `play observe`. Add `--gameplay yes --out NEW_DIR` if you need the choices. Replay steps with [`play journey`](docs/ACTIONS.md) and check the result in the game. |

### Play twice from the same starting point

In a disposable [Chrome test window](docs/PC_RUNTIME.md), reach a scene that allows saving. Set `$hostFile` in PowerShell to the absolute path of its `host.json`. Use a fresh fixture name and new output directories. Stop if a command fails.

```powershell
node scripts/dol-dev.cjs --help json
node scripts/dol-dev.cjs play fixture save --name morning --target "chrome:$hostFile"
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$hostFile" --test-environment yes --out A
# Take the first path in the game.
node scripts/dol-dev.cjs play observe --target "chrome:$hostFile" --run A
node scripts/dol-dev.cjs play fixture load --name morning --target "chrome:$hostFile" --test-environment yes --out B
# Try the other path.
node scripts/dol-dev.cjs play observe --target "chrome:$hostFile" --run B
node scripts/dol-dev.cjs play compare --before A --after B --out comparison
```

Read `comparison/comparison.json` for changes to the tracked fields. Add `--screenshot yes` to both observations for a local slider when the images have matching dimensions. To trace individual steps, save [reviewed actions](docs/ACTIONS.md) under `A/step-01`, `B/step-01` and so on. The report marks gaps between action windows as unknown.

Keep [native saves](docs/REPLAY.md) and screenshots private. Loading replaces current progress. It cannot undo changes to browser storage, files or remote services. If an action times out, check the original page and run directory before you do anything else.

### Verify a fix or pick up a project

- [Compare captures](docs/EVIDENCE_TOOLS.md) with `evidence` and `diff`. Review screenshots, logs and page contents before sharing them.
- [Rebuild on save](docs/DEV_RECEIPT.md#保存后自动重建) with `project live`. Provide a build script, resource list and expected results to verify loaded scripts and behavior in a separate Chrome instance.
- [Resume work](docs/DEV_RECEIPT.md) with `project resume --receipt . --format text` in the original receipt directory. Check the source, build and loaded scripts before relying on earlier results.

## Upgrade or connect Codex

Keep your original tools and records. Check the [migration table](docs/CURRENT_STATUS.md) before reusing scripts. If you installed the Skill globally, [update it](docs/SKILL_INSTALL.md#从旧版升级) to use the new folder.

Point your agent at the [bundled Skill](.agents/skills/dol-dev-tools-paisley-park/SKILL.md) or [install it in a new directory](docs/SKILL_INSTALL.md). Verify which copy your agent loaded. You can install the Skill, run diagnostics and search code without `npm ci`.

For goals that span sessions, run `npm ci --ignore-scripts --no-audit --no-fund` in the toolkit folder. Check progress with [`play status --goal DIR --format text`](docs/GAMEPLAY.md). Keep the original database and records. Don’t repeat an action if its outcome is unknown.

[Development workflow](docs/DEVELOPMENT_FLOW.md) · [Toolchain](docs/TOOLCHAIN.md) · [Integrations](docs/INTEGRATIONS.md) · [Verify a package](docs/RELEASE_PACKAGE.md) · [Version and test coverage](docs/CURRENT_STATUS.md) · [History](docs/HISTORY.md)
