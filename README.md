# Crichtonis 0.12.9 — public development playtest
Target: Foundry VTT 14 Stable build 371 (14.371). Manifest compatibility is declared; native gameplay acceptance of this release is pending.

Install from Foundry Setup > Game Systems > Install System using the permanent manifest:
https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json

Back up the world before updating. Never overlay old LevelDB directories during manual installation; the distribution is flat, with system.json at the root of the crichtonis folder. Gear Box, Lights in the Deep, and Pit of Perdition remain independent supplemental modules at their existing 0.12.5 versions. This is a development build, not a production release. See [Quench runbook](docs/QUENCH_DEVELOPMENT_RUNBOOK.md).

## Changes
- D178: persist psychic exhaustion by exact encoded source identity, account for previous legacy nested keys, serialize application and expiry, replace the state without retained expired keys, and verify persisted state.
- Centralize exact ownership replacement and check revocation. Journal, party, settlement and private-note safeguards interpret V14 operators; replace legacy deletion paths for cover and settlement vendor flags.
- Read form controls by name, including the workbench material selector. Check real quantities and retain auditable material debit receipts.
- Make incomplete tiered custom augmentation/Toiler Affinity records inactive drafts until explicitly completed; preserve source-identified untiered equipment.
- Normalize incidental whitespace during registry matching; retain passive/reference profile identities.
- Expand Quench cases and output per-source registry discrepancies and system background/native diagnostics, without weakening disposable-world authorization.

The public distribution excludes unpublished manuscript reference packs, original manuscripts and private development history. All underlying gameplay records and supplemental archives remain unchanged. Offline checks passed; a new native Quench run is required.
