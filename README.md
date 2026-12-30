# Crichtonis 0.12.25-dev.1 — Core v3 development playtest

**Target:** Foundry VTT 14.371. Main distributes the current testing build; live gameplay acceptance remains pending.

- [Permanent Foundry installation/update manifest](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json)
- [Versioned Foundry ZIP](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/releases/0.12.25-dev.1/crichtonis-0.12.25-dev.1.zip)
- [SHA-256 checksum](releases/0.12.25-dev.1/SHA256SUMS.txt)
- [Release notes](releases/0.12.25-dev.1/README.md)
- [Previous tagged prerelease](https://github.com/Keltoi69/Project-Comet/releases/tag/v0.12.24-dev.1)

## What's new

- Fix V14 ActorDelta IDs on newly placed independent NPCs; preserve explicitly linked recurring NPCs.
- Run legacy fixture cleanup before the world-document integrity check; retain exact ownership and cleanup diagnostics.
- Prevent controlled-asset accessories from spawning actors and serialize companion/vehicle provisioning.
- Normalize legacy skill rows, repair the WM guide index, distinguish welcome and update notices, and correct wizard/manifest/adversary smoke checks.
- Enforce finalized GeneLock, limit Toiler expression in configured language chat, and require WM review of species role constraints.
- Add Cyber Shaman graft and resource-location actions; the WM confirms material expenditure, limb state and elapsed time separately.

## Testing

37 compendiums (2,455 primary and 1,505 embedded records) verified; build, canon, creation, UI, combat, items, effects and Psy/Gem validation passed. 35 COMET Quench batches contain 280 cases, of which 56 pure cases passed offline; 224 native/read cases not run here. Prior live reports are not a pass for this version. Use Quench in a disposable test world, and back up existing campaign worlds before updating. Do not install by merging LevelDB directories.

Earlier releases and main history are preserved. The base distribution excludes newly unpublished manuscripts, private development evidence and supplemental module archives.
