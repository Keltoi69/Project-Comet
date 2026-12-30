# Crichtonis 0.12.22-dev.1

Foundry VTT 14.371 developer hotfix, 2026-12-29.

- Fixes ActiveEffect ID validation when marking a synthetic token dead or unconscious. All 32 registered statuses now have stable, distinct 16-character document IDs while retaining their logical status IDs.
- Applies native status changes before writing the defeated-token flag; a failed status operation does not open loot publication.
- Preserves independent synthetic-token state, WM restrictions, existing loot and rules.
- Adds five defeated-status Quench cases and a `defeat-only` test plan. Prior appearance/theme and board coin-visual checks remain included.
- No rules or compendium content changes. 499 of 505 runtime ZIP entries are byte-identical to the previous published package.

Validation: 34 batches, 264 registered Quench cases; 47 pure cases passed offline, 217 Foundry-native/read cases not executed here. Static and fixture validations passed; all 36 packs retained. Native Foundry acceptance remains pending.

After updating and reloading the world, reapply the intended defeat designation on any token affected by the previous error. Run `await game.crichtonis.quench.run("defeat-only")` as WM in a disposable test world with Quench enabled.

[Install manifest](../latest/system.json) · [Runtime ZIP](./crichtonis-0.12.22-dev.1.zip) · [SHA-256](./SHA256SUMS.txt)
