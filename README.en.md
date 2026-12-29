# DoL Dev Tools — Gold Experience

**Let the agent choose how to solve a problem. Give it facts it can verify.**

9.0 development branch · [中文](README.md) · [Stable 8.5.0](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.5.0)

## Get started

Use Node.js 26 or later. Run `node scripts/dol-dev.cjs --help` or `DoL-Dev.cmd --help` on Windows. The CLI needs no runtime npm install. Use existing browser, editor and search tools for small questions.

## Work on your mod

- Develop an [idea](docs/CREATOR.md), [locate an extension point](docs/GAME_SOURCE.md) and use the [project build](docs/WORKSHOP.md). [Package editable sources and a ZIP](docs/DEV_RECEIPT.md) with `project pack` and check them with `project verify` (Python 3). List reusable tests under `checks` in `ge.json` to deliver them with the source only. Use `--previous OLD_DIR` to identify a rollback copy. Verify loaded code and behavior independently.
- Connect an [isolated Chrome profile](docs/PC_RUNTIME.md) or a [dedicated Android test build](docs/GAMEPLAY.md). Keep personal profiles, saves, cloud accounts and external services separate. Explore with [play session](docs/ACTIONS.md#连续探索). [Actions](docs/ACTIONS.md) can intentionally change any test progress. If the result is unclear, inspect first. Never send the same input automatically.
- Inspect [layout](docs/VIEWPORT.md), [preview styles](docs/PREVIEW.md), [trace a patch or drawing](docs/MOD_AUDIT.md), [watch for errors](docs/STAR.md) and preserve [private evidence](docs/EVIDENCE_TOOLS.md).

### Play twice from the same starting point

For a reusable [CLI check](examples/workshop/check-session.cjs), adapt the first function and [ship it with your sources](docs/DEV_RECEIPT.md#把可复跑的检查交给接手者). Run each copy in a fresh output directory.

[Save once and restore separately for each run](docs/REPLAY.md). Match relevant UI settings and external data too. Report missing observations separately from measured differences.

## Upgrade or connect Codex

[Install the Skill](docs/SKILL_INSTALL.md) into a fresh directory. The standalone persistent play runtime has been retired. Preserve existing databases and use their original version for historical records. Start a fresh profile with 9.0. Windows, physical Android, real-game loading and the author's unseen task still need acceptance.
