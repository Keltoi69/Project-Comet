# Quench — Crichtonis 0.12.13
Target: Foundry VTT 14.371 Stable. Native acceptance of this build is pending. Quench is a separate optional module; install it from https://foundryvtt.com/packages/quench and confirm compatibility independently.

## Graphical launch
1. Back up user data. Create a NEW world with ID `comet-quench-base` (or another `comet-quench-<name>`). Never use a campaign world. Enable Quench and sign in as the active WasteMaster, with no other active users.
2. For Base only leave all three supplemental modules disabled. For Full enable the independent 0.12.5 Gear Box, Lights in the Deep and Pit of Perdition. Inactive agenttest and outsider users may be created for permission cases.
3. Open the WasteMaster Tools sidebar tab (compass icon next to the settings tabs) → Quench development tests. Review the blockers. Existing chat messages are reported but do not prevent authorization; no messages are deleted. Existing Actors, Items, Journals, Combats, Scenes, Tables, Macros, Playlists, Cards or Folders prevent authorization.
4. Choose Base only, Full or Legacy. Check the disposable-world confirmation and click Authorize and run. The launcher first opens Quench’s results window and verifies that its Run control is available. Keep that window open throughout the run. The launcher runs only registered Comet batches in the selected plan. It does not run tests on load or change global settings. Do not create other documents during a run.
5. Let Quench finish. Reopen the launcher and click Export JSON report. The report separates passed, failed, and blocked/pending tests and includes the raw Quench report when available. A blocked result is not a pass. Retain the console log if the report is unfinished. Disarming is session-only; a completed launcher run, reload or gate breach disarms authorization.
6. If leftovers remain, discard the disposable world and create a fresh one. Do not delete campaign documents to satisfy a gate.

## Console fallback
```js
game.crichtonis.quench.status()
await quench.app.render({force:true})
game.crichtonis.quench.arm(game.crichtonis.quench.confirmation)
await game.crichtonis.quench.run("base-only")
game.crichtonis.quench.exportReport()
```
Use `full` only with all three supplements enabled. Use `legacy` for the older suite. Direct Quench UI selections still require explicit session authorization, and tests blocked by the gate are recorded separately from functional failures. Public pack assertions exclude six unpublished reference packs; the private build retains them. Raw reports are downloaded locally, not uploaded by Comet.

## 0.12.9 follow-up
Export the report after the run. Format 3 includes individual registry source discrepancies and system background/native error diagnostics. Create two inactive non-GM users in the disposable world before arming (leave them disconnected) to exercise actual ownership revocation. Confirm D178 expiry, workbench material debit and linked journal permissions independently. No native acceptance results are implied by the offline inventory.

## 0.12.10 changes
The WasteMaster tab is GM-only. The settings sidebar no longer contains the custom tool panel or Quench menu. Native Quench startup is blocked if its results window cannot render. If the upstream FilePicker warning appears in quench-snapshot.ts, it is a dependency deprecation, not a Crichtonis rule failure. If a reporter crashes, reload, verify the disposable world remains empty, and retry with Quench results open; do not delete production documents.

## 0.12.13 acceptance

The public package registers 31 batches (216 cases); 30 pure checks passed offline. The other 186 cases need native Foundry 14.371. Check the first-time WasteMaster notice, separate release notice, linked guide compendium, dismissal persistence and manual reopening in a fresh disposable non-Quench world. Automatic notices intentionally do not appear in named Quench worlds. Check player and WasteMaster skill creation, optional unranked examples, adversary rank confirmation and attack skill selection. Use base-only or the separate supplemental plans as appropriate. No automatic tests run in campaign worlds.
