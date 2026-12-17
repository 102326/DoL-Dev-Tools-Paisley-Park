# DoL Dev Tools — Gold Experience

**8.1.0 development build** · [中文](README.md) · [Stable 8.0.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) · [Feedback](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Inspect a Mod on an authorized test copy, trace a UI clue to source, try a change and verify what actually loaded. The tools run on your computer. Keep the game, Mod packages and private test data separate.

## Get started

Use Node.js 26 or newer from the tool directory. Windows users can substitute `.\DoL-Dev.cmd` for `node scripts/dol-dev.cjs`.

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
node scripts/dol-dev.cjs host --help
```

To try a fix without game files, create a new parent directory and run `node examples/workshop/verify.cjs artifacts/workshop-001` with `artifacts` as the parent. The example uses an isolated profile with Edge on Windows or the installed Chromium executable specified by `DOL_WORKSHOP_BROWSER`. Check `workshop.json` for the change from 20×20 to 48×48. Choose a fresh output for each run.

## Work on your mod

| Task | Entry point |
| --- | --- |
| Check the environment or bind a specific page | `doctor` and [`host`](docs/PC_RUNTIME.md). Use `--target chrome:HOST_JSON` or `--target android:SERIAL/PACKAGE`. Rebind explicitly after navigation. |
| Investigate a control | `snapshot --only dom,css` or `audit --mode hitboxes` |
| Collect and compare | [`evidence`](docs/EVIDENCE_TOOLS.md) and `diff BEFORE AFTER --out NEW_DIR` |
| Review three viewport sizes and three font scales | [`audit --mode contact-sheet`](docs/VIEWPORT.md) creates a local PNG with optional Python and Pillow. |
| Check for unintended game state changes | [`play action --state-diff yes`](docs/STATE_DIFF.md) compares nested variables. Use `--ignore '$clock'` to exclude a specific subtree. |
| Prepare an isolated scene | [`star stage`](docs/STAR.md#用-json-造景) applies reviewed preconditions, enters a passage and checks the result. Use a disposable copy with saves disabled. |
| Investigate conflicts or missing layers | [`audit --mode patch`, `cascade` or `canvas`](docs/MOD_AUDIT.md) separates observed changes from inferred attribution. |
| Test several isolated scenes | [`play smoke`](docs/SMOKE.md) arms the monitor first, checks each outcome and stops at the first issue. Try the [neutral example](examples/workshop/smoke.json). |
| Revisit a disposable test scene | [`star freeze / jump`](docs/STAR.md) verifies a turn and its visible text in the original live document. Do not use with player saves. |
| Catch an intermittent error | [`star watch`](docs/STAR.md) keeps the recent trail in memory and captures the first incident locally. |
| Preview reviewed CSS or a local image | [`inject`](docs/PREVIEW.md) produces a private comparison slider. Use `--revert` with the original preview directory. |
| Find code or resume development | [`source`](docs/GAME_SOURCE.md) and [`project resume --receipt . --format text`](docs/DEV_RECEIPT.md) |
| Explore, reproduce or resume a goal | `play observe`, `play action`, `play journey` and [`play status --goal DIR`](docs/GAMEPLAY.md) |

Use `--help all` for an overview or `COMMAND --help` for details. Confirm the actual result after each action. Preserve unresolved effects, the original Store and earlier evidence. Never replay an uncertain action on another target. Review all captures before sharing.

## Upgrade or connect Codex

Keep your previous tools and records. Update scripts for the [grouped commands](docs/CURRENT_STATUS.md) before switching. Use [`install`](docs/SKILL_INSTALL.md) with a new directory named `dol-dev-tools-paisley-park`. Verify the resolver and host discovery separately. Install locked dependencies with `npm ci --ignore-scripts --no-audit --no-fund` for persistent Gameplay. Standard diagnostics and Skill installation work without them.
