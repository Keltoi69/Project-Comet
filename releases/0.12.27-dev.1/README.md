# Crichtonis 0.12.27-dev.1 — Foundry 14.371 development testing

This testing build includes all 0.12.26-dev.1 live-review repairs.

- 113 player-facing Core Play Reference journals: the 77 origins, occupational features, required starting assets/languages, ability families and tiers, equipment and action references, calendar, world and faith indexes and core procedures.
- All 53 original WM world-lore records and original pages are preserved; four species family hubs and cross-linked societies, factions, religions and deities; 32 total folder records across the two reference packs.
- Removed unsupported legacy name/tag-based automatic successes. Explicit approved occupation checks remain; contextual species and occupation tags now retain independent meaning.
- Full and optional-only Quench plans target matching separately supplied private supplements. No new private manuscript or adventure archive is included in this public release.

## Installation and testing

1. Back up the Foundry data and stop the world. Replace the system through Foundry's update workflow or use the versioned ZIP. Do not merge LevelDB directories.
2. Confirm the installed version is 0.12.27-dev.1 on Foundry 14.371.
3. In a disposable backed-up test world, select **Core play reference and lore**, then Core v3 origins, Live review hotfix regressions, appearance/board coin, defeat, and base-only. Use matching private modules for Full.
4. Quench remains ungated. Do not run in a campaign world.

Offline parity verified: 38 packs, 2,572 primary, 1,675 embedded, 32 folder records. 1,708 reference links validated. Standard build/canon/creation/UI/combat/items/effects/Psy/Gem checks and 15 consolidated regressions passed. Quench: 37 batches, 303 cases; 65 pure passed, 238 native/read cases pending. Native V14 folder loading, permissions, two-client behavior and live server acceptance remain unverified. The newly edited Google Doc was not overwritten; reconciliation used the last complete available export and published rule data.

SHA-256: `eb9cdda45992cf61cd7df162aa60c6be8e9b4efc723edcb7197c629f0b297f83`.
