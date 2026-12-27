# Comet — Crichtonis 0.11.4 development baseline

**2026-12-25. Private development build; not a public product release.**

This is the approved consolidation of the complete 0.11.3 Crichtonis archive, not a rules-fix or live-certified release. The original system and all canon manuscripts remain unchanged. System ID, pack names, 1,665 top-level document IDs, and source record order remain unchanged. The Hotfix 5 archive was compared; its differing runtime service was already present and source differences were image path/metadata only, not rule changes. Selected stricter smoke changes supersede both versions. No optional adventure or Gear Box module is bundled.

## Reconciliation

- Full baseline SHA-256: f748f864a4313bf756b7dff09e9ac8eb71556cc99d04b171b9608d3ce66a3b0d.
- Overlay SHA-256: 3d73188fc8b41f8380aa6f34409127c588d3fdc0a6ddb492327a89d5e76ecf26.
- Manifest and package version: 0.11.4. Foundry compatibility declaration preserved (minimum 14, verified 14.360 inherited from 0.11.3, not a new live certification).
- 27 native LevelDB packs compiled from compendium-source arrays; manifest paths and both source registries updated to the native folder paths. No legacy .db pack files included. Previous source/legacy differences (280) logged in COMET_0.11.4_BASELINE_RECONCILIATION.json. Canonical source arrays, rather than inconsistent legacy copies, are the authoritative build inputs.
- Previous native packs actions, psy powers and toiler affinities contained no records. 6 native null-ID duplicate primary records were not copied. Original archives retain all old data.
- 1,665 primary records and 408 embedded records verified exactly by key and value, including matching normalized source. Reused 355 matched native IDs for embedded documents, 51 explicit source IDs already present; assigned stable 16-character IDs to two previously unmatched source journal pages (Horizonopolis and Example settlement Details). Top-level IDs were preserved even if nonconventional; test live before migration.
- 172 unusable N/A rendering image paths changed to an existing generic system icon. Workbook metadata and substantive system fields unchanged. All other source-field values (apart from embedded ID recovery) unchanged from complete source.
- No mechanical code fixes; existing 8 targeted failure expectations remain as baseline. Test helpers now require real pack documents and actual wizard DOM rather than source/legacy or template-only success.
- All eight original static/offline validators pass; default validation chain includes validate-canon and native pack verifier. Independent mechanics results 7/15 pass, 8/15 unmet expectations.
- Builder uses the ClassicLevel 3.0.0 engine and the supplied native Foundry database layout, with split parent/embedded keys. It is not the official Foundry CLI. Native database key/value parity does not demonstrate live Foundry data schema acceptance. Validate with official CLI and actual licensed V14 before promotion.

## Manual test installation (Windows)

1. Completely exit Foundry VTT. Back up the data folder (including worlds) and the installed crichtonis system directory. If the old version is already installed, move its directory outside Data/systems; don't overlay the new ZIP on the old directory, because obsolete .db and LevelDB contents could remain. Keep the backup available.
2. Extract the ZIP into the Foundry Data/systems directory. The ZIP contains exactly one top-level crichtonis directory. Expected manifest path: %LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis\system.json (or the equivalent location if your configured Foundry data path is different).
3. Start Foundry VTT and confirm Crichtonis displays 0.11.4. Create a **new test world** using Foundry 14.360 or agreed target build; do not first activate a production world.
4. Open compendium packs. Verify counts/actions 177, psy powers 54, Toiler affinities 222, adversaries 40, rules-reference 25; open and import representative records, including actor embedded items and journal pages. Check opening player/NPC sheets and drag/drop links. If installation fails, stop and record exact console/error messages.
5. Test your existing world only on a copy after the clean world passes. If rolling back, close Foundry and restore backed-up system and any migrated world data together.

## Rebuilding and verifying

The release includes compiled packs and does not require npm to install for play. For development, install Node.js and package dev dependencies (an authorized connection to npm is needed for the dependencies). Commands from system root:

    npm install
    npm run build:packs
    npm run validate
    npm run audit:mechanics

The last command prints JSON and deliberately reports known pending failures rather than pretending the build is mechanics-certified. The build script creates all packs in a staged folder, verifies them before replacement and restores old directories on a normal commit failure. The verifier uses temporary copies so opening LevelDB does not modify shipped databases. Stop Foundry before pack rebuilding. Do not hand-edit generated pack directories; edit compendium-source files and rebuild. Maintain stable IDs; never run older historical patch scripts blindly against this build.

Live acceptance still required: official Foundry CLI extraction, clean V14 VTT world install, world migration/drag-and-drop, Quench/Cypress live tests and GM + players permission and concurrency. Known rules decisions are in the accompanying Individual Foundry Corrections Register. No paid content, publishing, payment, public hosting or training/data settings have been changed.
