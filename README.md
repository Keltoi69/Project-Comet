# Crichtonis 0.12.27-dev.1 — development playtest

Main is the testing distribution. This is a development prerelease, not live acceptance.

[Versioned release notes](releases/0.12.27-dev.1/README.md) | [Previous prerelease](https://github.com/Keltoi69/Project-Comet/releases/tag/v0.12.26-dev.1)

## Foundry VTT 14.371 installation

- [Permanent Foundry manifest](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json)
- [Installable versioned ZIP](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/releases/0.12.27-dev.1/crichtonis-0.12.27-dev.1.zip)
- [SHA-256](https://github.com/Keltoi69/Project-Comet/blob/main/releases/0.12.27-dev.1/SHA256SUMS.txt)

This testing build includes all 0.12.26-dev.1 live-review repairs.

- 113 player-facing Core Play Reference journals: the 77 origins, occupational features, required starting assets/languages, ability families and tiers, equipment and action references, calendar, world and faith indexes and core procedures.
- All 53 original WM world-lore records and original pages are preserved; four species family hubs and cross-linked societies, factions, religions and deities; 32 total folder records across the two reference packs.
- Removed unsupported legacy name/tag-based automatic successes. Explicit approved occupation checks remain; contextual species and occupation tags now retain independent meaning.
- Full and optional-only Quench plans target matching separately supplied private supplements. No new private manuscript or adventure archive is included in this public release.


Back up data and stop the world before updating. Do not merge LevelDB pack directories. Use a disposable test world; Quench remains ungated.

## Validation

38 packs, 2,572 primary and 1,675 embedded records, 32 folder records. 1,708 reference links validated offline. Standard validators passed. 37 COMET Quench batches contain 303 cases: 65 pure passed, 238 native/read tests pending. 15 consolidated regressions passed against the matching private supplemental snapshot. Neither the private LAN instance nor live V14 folder loading has been verified.

All 0.12.26 repairs remain included; see [previous release notes](releases/0.12.26-dev.1/README.md). Unpublished supplemental material remains separate.
