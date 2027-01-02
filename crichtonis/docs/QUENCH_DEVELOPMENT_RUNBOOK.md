# Quench development runbook — 0.12.55
Target Foundry VTT 14.371. Native acceptance remains pending until executed inside Foundry.

## Safety gates
All registered smoke cases, including direct legacy selections, require an explicitly armed disposable world. Use a new world whose ID starts with `comet-quench`. Back up user data. Sign in as active WasteMaster. No existing Actors, Items, Journals, Combats, Scenes, Tables, Macros, Playlists, Cards or Folders may be present. Inactive permission-test users are allowed; all other active clients must disconnect. Existing chat messages are diagnostic only and are never deleted.

WasteMaster Tools → Quench development tests → type **ARM DISPOSABLE QUENCH** → Arm disposable world → select the plan → Run tests. If the world becomes occupied outside a test, the client changes, or another user connects, the next case is blocked. Direct Quench selections obey the same case gate. No automatic deletion of campaign documents occurs. Disarm when finished. During a case fixtures can temporarily exist; do not launch or arm a second run.

## Test order
1. Base-only (all supplements disabled). Export the JSON report.
2. Core v3.5 canon mechanics and NPC maturity: actual NPC maturity/reversal, player rejection, measured geometry, source-only conditions and round expiration, separate from generic tests.
3. Appearance-only and development40-only: society theme, coin visuals, sheet layouts and wizard focus.
4. Full or individual supplement plans with matching private supplements. Create the inactive test accounts requested by permission cases. A blocked case is not a pass.
5. After every run, review residual documents, blocked dependencies, active modules and native diagnostics. Discard the disposable world if needed; never delete campaign data to satisfy a gate.

## Console fallback
```js
game.crichtonis.quench.status()
game.crichtonis.quench.arm("ARM DISPOSABLE QUENCH")
await game.crichtonis.quench.run("canon-repair-only")
game.crichtonis.quench.exportReport()
game.crichtonis.quench.disarm()
```
The safety gate is not a substitute for backups. The entire world is disposable; settings, campaign time, and ChatMessages can still change. Native cases need the installed Quench module and a real Foundry instance.
