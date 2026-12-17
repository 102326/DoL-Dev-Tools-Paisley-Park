# DoL Dev Tools — Gold Experience

**[8.1.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.1.0)** · [中文](README.md) · [Previous release 8.0.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) · [Feedback](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Inspect a Mod on an authorized test copy, trace a UI clue to source, try a change and verify what actually loaded. The tools run on your computer. Keep the game, Mod packages and private test data separate.

## Get started

Extract `DoL-Dev-Tools-8.1.0.zip` to a new folder. If you are upgrading from 8.0 or an 8.1 preview, keep your existing tools, Skill and task records. Keep the toolkit on your computer. Only Mod packages belong in the game's ModLoader.

Use Node.js 26 or newer from the extracted folder. Check that `--version` prints `8.1.0`. Windows users can substitute `.\DoL-Dev.cmd` for `node scripts/dol-dev.cjs`.

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
node scripts/dol-dev.cjs host --help
```

Working on a PC? You can skip `doctor`. It reports `partial` when ADB or an Android device is missing. Neither is required for desktop Chrome or this example.

To try a fix without game files, create the `artifacts` directory and run `node examples/workshop/verify.cjs artifacts/workshop-001`. The example uses an isolated profile with Edge on Windows or the installed Chromium executable specified by `DOL_WORKSHOP_BROWSER`. Check `workshop.json` for the change from 20×20 to 48×48. See `comparison/compare.json` for the CSS changes. You still need to try the actual control in your Mod. Choose a fresh output for each run.

## Work on your mod

| Task | Entry point |
| --- | --- |
| Connect to a test page | Use [`host`](docs/PC_RUNTIME.md) on PC or start with [`doctor`](docs/DIAGNOSTICS.md) on Android. Rebind after navigation. |
| Investigate a control | `snapshot --only dom,css` or `audit --mode hitboxes` |
| Collect and compare | [`evidence`](docs/EVIDENCE_TOOLS.md) and `diff BEFORE AFTER --out NEW_DIR` |
| Review three viewport sizes and three font scales | [`audit --mode contact-sheet`](docs/VIEWPORT.md) creates a local PNG with optional Python and Pillow. |
| Check for unintended game state changes | [`play action --state-diff yes`](docs/STATE_DIFF.md) compares nested variables. Use `--ignore '$clock'` to exclude a specific subtree. |
| Investigate conflicts or missing layers | [`audit --mode patch`, `cascade` or `canvas`](docs/MOD_AUDIT.md) separates observed changes from inferred attribution. |
| Catch an intermittent error | [`star watch`](docs/STAR.md) keeps the recent trail in memory and captures the first incident locally. |
| Preview reviewed CSS or a local image | [`inject`](docs/PREVIEW.md) makes a private before/after slider. In Chrome add [`--watch 300`](docs/PREVIEW.md#边改边看) to preview saves for five minutes. The tool removes its own changes on exit. |
| Rebuild on save | [`project live`](docs/DEV_RECEIPT.md#保存后自动重建) runs your build, restarts a dedicated Chrome instance and checks the loaded script and expected behavior |
| Find code or resume development | [`source`](docs/GAME_SOURCE.md) and [`project resume --receipt . --format text`](docs/DEV_RECEIPT.md) |
| Explore, reproduce or resume a goal | `play observe`, `play action`, `play journey` and [`play status --goal DIR`](docs/GAMEPLAY.md) |

Use `--help all` for an overview or `COMMAND --help` for details. Confirm the actual result after each action. Preserve unresolved effects, the original Store and earlier evidence. Never replay an uncertain action on another target. Review all captures before sharing.

## Upgrade or connect Codex

Update scripts before switching. Use `DoL-Dev.cmd` on Windows. The common replacements are `pc-start` → `host start`, `pc-action --host-file FILE` → `play action --target chrome:FILE`, `source-find` → `source` and `dev-receipt resume` → `project resume`. Keep the original files and check each command's `--help` for required arguments. Version 8.1 drops `animation-frames` and `network-scenario`.

For the [full migration table](docs/CURRENT_STATUS.md), see the Chinese guide. To install the optional Skill, use [`install`](docs/SKILL_INSTALL.md) with a new directory named `dol-dev-tools-paisley-park`. Verify the resolver and host discovery separately. Install locked dependencies with `npm ci --ignore-scripts --no-audit --no-fund` for persistent Gameplay. Standard diagnostics and Skill installation work without them.
