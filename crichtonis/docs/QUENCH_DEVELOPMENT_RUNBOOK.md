# Quench — Crichtonis 0.12.36 development
Target: Foundry VTT 14.371. Native acceptance is pending.

**WARNING: No enforced arming, world-name, empty-world or single-client gate exists in this development build.** Quench can modify real documents, settings, world time and encounters. Run only in a separate disposable test world with a backup. Direct Quench UI and console calls are also ungated. A dependency-blocked case is not a pass. Exact fixture cleanup and document-delta diagnostics are not a safety guarantee.

## Graphical launch
1. Back up user data. Create a disposable world (suggested ID `comet-quench-base`). Install and enable the separately maintained Quench module and sign in as the active WasteMaster. Disconnect unrelated users except when explicitly testing multiplayer permissions.
2. Choose Base only with all supplemental modules disabled, or enable exactly the modules required by the selected supplement plan. Create inactive testing accounts if required by permission tests.
3. In WasteMaster Tools → Quench development tests, read the warning, review existing documents and choose the plan. Existing documents and other clients are reported, not blocked. Do not run against campaign data.
4. Choose development36-only for staging receipt reconciliation and location cast preparation. Choose development35-only for packaged artwork, world journal synchronization and NPC profile queue. Choose development34-only for religion journal artwork, cast review, guided receipts and creation regressions. Choose Live review hotfix regressions to focus on reported 0.12.24/0.12.25 issues; Theme and board coin visuals tests remain available separately. Choose Core play reference and lore for the reference, folder and occupation checks. Choose Map readiness and target checks for the focused pure contract. The Lights-only and Pit-only plans include native read-only checks of every new map asset. For Full and optional-only plans, use the matching 0.12.36 private supplements; old identity snapshots will not be accepted. Click Run tests and keep the Quench results window open. Avoid unrelated changes while tests run. The launcher checks dependencies, results-window readiness and concurrent launcher state, not world safety.
5. Export the JSON report after completion. Review failed/blocked cases, background diagnostics and world-document additions/removals. If there is residue, investigate only the exact fixture documents or discard the disposable world. Do not delete campaign data to make a test pass.

## Console fallback
```js
game.crichtonis.quench.status()
await quench.app.render({force:true})
await game.crichtonis.quench.run("base-only")
game.crichtonis.quench.exportReport()
```
Legacy arm/disarm commands are compatibility no-ops. Raw reports are downloaded locally, not uploaded by Comet.


### 0.12.40 dependency / UI acceptance
Use `development40-only` in a disposable world. The plan tests actual kit modal focus and cancellation while attempting to reopen the wizard, sidebar/footer visibility at 660px, companion tab scrolling, all five society palettes on an open wizard, and the installed core portrait assets. Follow with `appearance-only` and the full plan. Node checks validate theme-token plumbing and static import dependencies but do not substitute for Foundry's modal, form and rendering lifecycle.
