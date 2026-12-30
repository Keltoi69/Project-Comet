# Crichtonis 0.12.26-dev.1 — development playtest

Main is the testing distribution. This is a development prerelease, not live acceptance.

[Versioned release notes](releases/0.12.26-dev.1/README.md) | [Previous prerelease](https://github.com/Keltoi69/Project-Comet/releases/tag/v0.12.25-dev.1)

## Installation

- [Permanent Foundry manifest](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json)
- [Installable versioned ZIP](https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/releases/0.12.26-dev.1/crichtonis-0.12.26-dev.1.zip)
- [SHA-256](https://github.com/Keltoi69/Project-Comet/blob/main/releases/0.12.26-dev.1/SHA256SUMS.txt)

Back up Foundry data and update the system while the world is stopped. Do not merge old and new LevelDB pack directories. Reopen the world and verify the installed system version. On the designated active WasteMaster, run **Live review hotfix regressions** in a disposable world. The Theme and board coin visuals and defeated-token plans remain available.

## Repairs

- Align Actor language runtime, migration and schema with structured entries, preserving explicit speech/read/write permissions. Names that were previously irreversibly saved as `[object Object]` must be reviewed against owned language Items.
- Preserve visited creation steps, show a safe portrait fallback, separate kit counts from build blockers, and make the wizard actions scrollable. Manual sheets list each owned Item once with an open-sheet control. Restore NPC tabs and improve their layout.
- Ship local condition/kit SVGs, improve character badge text, correct NPC/companion/vehicle default art, and repair exact obsolete placeholders. User-selected artwork remains intact unless it is the exact obsolete placeholder.
- Escape chat, gem description and identity markup; constrain font-family and image/CSS inputs; retain all selected defensive blockers.
- Route status artwork updates to a single authorized client; give secondary GMs clean active-WasteMaster notices for restricted operations.
- Wrap the chat language selector and campaign-date control; improve warning contrast, WasteMaster button sizes and the default width of Crichtonis compendium journals.
- Cancel original combat drags, authorize measured movement before writing position, persist terminal failure receipts and cap duplicate-hook cache size. Ambiguous writes retain a reservation and require explicit WM reconciliation in Record round movement. Actor and Token writes are not a single atomic server transaction.
- Quench launcher and distributed runbook now prominently state that arming/empty-world/single-client safety gates are not enforced. Test in a separate, backed-up, disposable world only.

## Validation

37 compendiums (2,455 primary and 1,505 embedded records) verified; canon, creation simulation, UI, combat, items, effects and Psy/Gem build validators passed. 36 COMET Quench batches contain 293 cases; 62 pure cases passed, 231 native/read cases were not executed here. 13 focused hotfix cases include 6 pure and 7 native/read. The older consolidated supplementary Gear Box catalog check fails identically against the archived supplement snapshot on both the preceding and current build; the eight preceding checks pass, including request idempotency.

The private LAN Foundry instance has not been updated or tested remotely; native two-client, layout and acceptance testing remains pending. Core v3 mechanics, existing content and prior versions are preserved; no new manuscript or supplemental module archive is distributed.
