# DoL Dev Tools — Gold Experience

**8.0.0 · Wonder of U** · [简体中文](README.md) · [Download](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v8.0.0) · [Give feedback](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md)

Gold Experience helps you build and playtest *Degrees of Lewdity* mods. You can inspect a running page, find out why a control stopped responding, and check which build actually loaded. Use the command line on its own or connect the optional Codex Skill.

If you have an idea but don't write code, start with one choice you want a player to make. For example, “At closing time, should I take one last order or stay and talk to a regular? I want to see the difference tomorrow.” Ask a developer or agent for a playable scene, a way to try both choices, and the editable project. Keep the last working version when you ask for a change.

## Get started

1. Install **Node.js 26.0.0 or newer**. Check with `node --version`.
2. Download **`DoL-Dev-Tools-8.0.0.zip`** under Assets. Extract it to a new folder on your computer. Keep it out of ModLoader. The toolkit includes neither the game nor any playable mods. The other two files are optional checksums and a file manifest.
3. Open a terminal in the folder containing `package.json` and run these commands.

```sh
node scripts/dol-dev.cjs --version
node scripts/dol-dev.cjs --help
```

Look for `8.0.0` and `Wonder of U`. Try `node scripts/dol-dev.cjs pc-action --help` for a single command or use `--help all` for the full list.

## Try a fix without the game

On Windows with Microsoft Edge installed, run the example below in PowerShell. It creates a local copy of a sample page and uses a separate browser profile. You don't need a phone, an agent or npm packages.

```powershell
New-Item -ItemType Directory -Path artifacts -Force
node examples/workshop/verify.cjs artifacts/workshop-001
```

Open `artifacts/workshop-001/workshop.json`. The button should measure **20 × 20** pixels before the edit and **48 × 48** after the rebuild. The comparison is in `comparison/compare.json` inside that run's folder. Use a fresh output name for another run. To use another installed Chromium browser for this example, set `DOL_WORKSHOP_BROWSER` to its absolute executable path.

## Work on your mod

| What happened? | Where to start |
| --- | --- |
| I can see an option but can't click it. | On a test copy, use `game-observe --gameplay yes`. Check `region` and `centerHit`. A control may be off screen or covered by another element. |
| The keyboard stopped working after a click. | In an isolated PC Chrome session, open `diff.json` from `pc-action`. It records focus changes, scene markers, errors and selected top-level variable changes. Check the resulting state again if the page updates asynchronously. |
| My Android WebView has a different title. | Use `doctor` to check the app process and WebView socket. Use `inspect` on the verified local endpoint, then select the intended page with `--target-id`. For repeated Android samples use `perf-series --webview yes`. |
| Someone else started a fix. | Run `dev-receipt resume --receipt . --format text` with the CLI from the existing receipt directory. Check the source, build, loaded content and observed behavior separately. |

PC playtests use an installed Google Chrome and a separate profile. Android inspection needs ADB, an authorized device and a debuggable target WebView. Test with data you can restore. If an action times out, check its outcome before trying it again. A click acknowledgement alone cannot tell you whether an item was purchased or progress was saved.

## Upgrade or connect Codex

Keep the previous tools, session records and test data. The installer refuses to overwrite an existing Skill. If upgrading, move the old Skill to a backup location outside your host's Skill search path first. Leave the new toolkit in a permanent folder. From that folder, run in PowerShell:

```powershell
$skill = Join-Path $HOME '.codex/skills/dol-dev-tools-paisley-park'
node scripts/dol-dev.cjs install-skill --out $skill
if ($LASTEXITCODE) { throw 'Skill installation failed' }
node "$skill/scripts/resolve.cjs"
```

Check that `version` is `8.0.0` and `root` is the new folder. If an old folder appears, check `DOL_DEV_TOOLS_HOME`. Refresh your host or open a new session and confirm that `$dol-dev-tools-paisley-park` is available. Use `node .agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs --diagnose` in the toolkit folder to check the bundled entry.

Only persistent gameplay sessions require the bundled dependency list. To use them, run `npm ci --ignore-scripts --no-audit --no-fund` in the toolkit folder. Keep the original session database for unfinished actions.

For scripts from 7.2, replace `game-goal-status` with `game-session --goal GOAL_DIR --operation status`. The dedicated `game-open-wardrobe` command was removed. Inspect the current page for the entrance instead. Keep [7.2](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/releases/tag/v7.2.0) available if you still rely on those commands.

## Feedback

The main playtests used DoL 0.5.12.13 on Windows. Other game builds and mod combinations may behave differently. Most detailed guides are in Chinese. [Open an issue in English or Chinese](https://github.com/102326/DoL-Dev-Tools-Paisley-Park/issues/new?template=feedback.md) and tell us what you tried and where you got stuck. Leave out saves, raw logs, game assets, account details, device IDs and local paths.
