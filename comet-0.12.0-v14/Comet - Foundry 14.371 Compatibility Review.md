# Project Comet — Crichtonis 0.12.0
## Foundry VTT 14.371 compatibility review and installation package
December 26, 2026

**Private developmental candidate.** This is a platform-compatibility and package remediation pass built from Checkpoint 03. It is not a new authorial approval, a claim of complete rules automation, a live Foundry compatibility certification, a production-world migration or a commercial release. No original manuscript, artwork archive, approved rules register, earlier baseline or checkpoint archive was changed.

### Scope and official sources
1. Foundry VTT 14.371 Stable 13 (November 26, 2026): https://foundryvtt.com/releases/14.371 — duplicate keepId restrictions, Setting scope/key protections, player-authored script Macro approval, visibility and platform upgrades. Native desktop requires reinstall; Node hosting requires updated LTS (24.22.3 or 26.13.1 per release notes).
2. V14 Stable 1: https://foundryvtt.com/releases/14.359 — removal of MeasuredTemplate documents, Region templates, Scene Levels and ActiveEffect V2.
3. V14.352: https://foundryvtt.com/releases/14.352/ — effect change mode to type, application phases and UUID origin.
4. V14.370: https://foundryvtt.com/releases/14.370 — world-time delta callback change and grid-region options. No custom CalendarData implementation found in Crichtonis.
5. Current 14.371 API: https://foundryvtt.com/api/ and the V14 class/interface pages below.
6. Module packaging: https://foundryvtt.com/article/module-development/; https://foundryvtt.com/api/v14/interfaces/foundry.packages.types.PackageCompendiumData.html; https://foundryvtt.com/api/v14/interfaces/foundry.packages.types.PackageRelationshipsData.html; https://foundryvtt.com/api/v14/interfaces/foundry.packages.types.SystemManifestData.html; https://foundryvtt.com/api/v14/interfaces/foundry.packages.types.ModuleManifestData.html.

### Corrections
| Area | Original risk | Private-build correction | Remaining test |
|---|---|---|---|
| Compatibility declaration | Base claimed 14.360; supplements only declared 14 | All four target minimum 14.371, maximum generation 14; explicit system/module type. No misleading verified claim. | Setup recognition and clean world startup |
| Supplement package manifest | Actor/Item packs missing system restriction | Explicit crichtonis pack system; only Crichtonis 0.12.0 system relationship; authors and readme, module-specific pack ownership (PLAYER/TRUSTED NONE). | Live permissions and dependency recognition |
| Installability | No distinct tested distribution archives | Four independent ZIPs, root folder matching package ID, required manifests, native packs, source and assets. No invalid local relative hosted manifest/download. | Local installation on 14.371 and later private hosting |
| Areas | Removed MeasuredTemplate document created by combat | V14 Region shapes; cone/circle/polygon with pixel conversion and source-linked flags. Filter automatic area candidate tokens by level and elevation; explicit selection remains WM adjudication. | Region rendering, cone orientation, multi-level exposure, permissions, cleanup and placement |
| Effects | Legacy numeric mode and incorrect constant lookup | Conditions, item passives/activation, Gem socket effects and corruption effects use string type add and initial phase. No source effects required change. | Test derived attributes and duration in actual world |
| Dialogs | Legacy global Dialog and form nesting; settings read after close | DialogV2 wrapper with actual form callbacks before close; remove nested form and convert settings reads; cancellation resolves. Language settings launcher V2. | Live sheets/dialogs and styling; legacy sheet fallback registrations remain documented |
| Combat tracker | Core tracker could roll a default dice formula; turn hook fired before update and again after | Native Combat document initiative uses coin service, rejects formula overrides, no reroll of assigned initiative; higher recorded Precision, single coin for two simultaneously unresolved tied GM combatants; complex/repeated exact ties remain WM review. D29a roundTime 6, turnTime 0. Post-update turn automation on designated active GM, no rewind processing. | Live ordering, registration, hidden visibility, explicit feature bonuses and multiple clients |
| Compendium copy | Duplicate names, ID overwrite via spread, unlock on error | Optional GM copy-missing path: skip existing source IDs/type-name keys; omit source primary ID, keepId false, restore original lock in finally. Native packs are already present; no duplicate copy required. | Copy in disposable world and confirm preservation of modified local records |
| Linked assets | Async preDelete hook could not cancel destructive operations | Synchronous guard cancels first; explicit WM dialog and single authorized retry keeps linked actor independent, never deletes actor automatically. | Verify deleteEmbeddedDocuments and bulk selections, cancel/failed cleanup |
| Settings and requests | Raw socket notification data, duplicate popups and settings forms read after closure | Use document-backed chat requests, ensure settings request author has required role; no macro, Setting key/scope reassignment, or raw system-socket command. Existing player request records preserved. | Multi-client permissions and chat author identity; full client tooling is not server-security guarantee |
| Chat | Translation could intercept private chat/commands or send out-of-scope public copy | Native commands and private/blind chat bypass translation. Create visible translations only for ordinary public chat. | Multi-client visibility / language settings |
| Cross-client writes | Hook runs for every connected client | Restrict derived updates and actors/items/token link operations to initiating user; designated active GM for combat. | Test concurrent GM/player operations and full permissions |
| Migration | Old 0.10.23 migration ran automatically at ready | Registered separately at init; explicitly confirmed active-GM legacy migration function only; never run on production world here. | Full backup/migration exercise on disposable clone; no automatic ID remap of world records |

API references:
- RegionData and shapes: https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.RegionData.html ; https://foundryvtt.com/api/v14/classes/foundry.ConeShapeData.html ; https://foundryvtt.com/api/v14/classes/foundry.PolygonShapeData.html ; https://foundryvtt.com/api/v14/classes/foundry.CircleShapeData.html
- Active effects: https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.ActiveEffectChangeData.html ; https://foundryvtt.com/api/v14/variables/CONST.ACTIVE_EFFECT_CHANGE_PHASES.html ; https://foundryvtt.com/api/v14/interfaces/foundry.documents.types.EffectDurationData.html
- DialogV2: https://foundryvtt.com/api/classes/foundry.applications.api.DialogV2.html
- Combat: https://foundryvtt.com/api/v14/classes/foundry.documents.Combat.html ; https://foundryvtt.com/api/v14/functions/hookEvents.combatTurn.html ; https://foundryvtt.com/api/variables/CONFIG.time.html
- Hook cancellation: https://foundryvtt.com/api/v14/modules/hookEvents.html
- Users.activeGM: https://foundryvtt.com/api/v14/classes/foundry.documents.collections.Users.html
- IDs: https://foundryvtt.com/api/v14/classes/foundry.data.fields.DocumentIdField.html ; https://foundryvtt.com/api/functions/foundry.utils.randomID.html

### Document IDs and source reconciliation
The package sources contained 100 nonstandard (non-16-character-alphanumeric) primary or embedded IDs. To make the candidate's native packs conform to Foundry's conventional document IDs, only these were normalized, using a deterministic hash; no valid ID changed. The original ID is on each affected record as flags.crichtonis.legacyCompendiumId. Every exact token or UUID component referring to the old IDs inside private candidate source files was remapped, including the Gear Box catalog; the authoritative scope/path/parent/name/old/new ledger is evidence/legacy-compendium-id-map.json. No record was dropped or duplicated. Existing world UUIDs are not remapped by this build. Do not treat this as a migration script: live migrated-world dependencies and saved macros/links need explicit review. Static scan of the source records found zero unresolved Crichtonis compendium UUID paths or local package asset references. That scan cannot prove rendering or references in arbitrary user/world content.

### Compendium distribution
| Package ID | Type | Packs | Primary | Embedded |
|---|---|---:|---:|---:|
| crichtonis | System | 27 | 1665 | 415 |
| crichtonis-gear-box | Add-on module | 3 | 519 | 516 |
| crichtonis-lights-in-the-deep | Add-on module | 6 | 166 | 152 |
| crichtonis-pit-of-perdition | Add-on module | 5 | 95 | 70 |
| Total | | 41 | 2445 | 1153 |

Native LevelDB packs were rebuilt from JSON source and exact key/value parity tested. This is not actual Foundry schema instantiation or runtime verification. Gear Box keeps base item/actor links and three separate provisional variants; adventures contain 19 sourced NPC/actor records, 18 separate handout journals and 20 mapless staging scenes. No source-specific standalone item pack was invented for the adventures. No transferred base entitlements, no newly generated maps/art or original manuscript changes. Unresolved gameplay and editorial tasks from Checkpoint 03 remain.

### Validation and install acceptance
- Existing system build/canon/creation/UI/combat/items/effects/Psy-Gem checks pass.
- Synthetic references: 21 baseline, 15 Checkpoint 02, 17 Checkpoint 03, 13 V14.371-focused fixtures; these are not equivalent to a real Foundry launch.
- Rebuilt 41 packs and checked manifest IDs, same-system requirements, record types/ID uniqueness, exact source-to-native key/value parity, package references and source asset paths. Distribution ZIP integrity and manifest/pack presence checked; numeric LevelDB WAL files retained, transient locks and diagnostic logs excluded.
- Independently extracted all four installation archives and the source archive. Native LevelDB parity was reverified on extracted copies, every runtime .mjs file passed Node syntax checking, and the extracted source passed all 13 V14.371 fixture checks (evidence/extracted-distribution-validation.log).
- No Foundry license/runtime in this workspace. No actual game-world test or full runtime interoperability can be certified. Compatibility.verified omitted deliberately. Optional third-party module compatibility (including coin visuals) not certified.
- Install by extracting the appropriate package folder under Data/systems or Data/modules. Back up and move prior system/module folders outside the active data path first, rather than merge old native pack files. No hosted URL because the private endpoint is unverified. Do not create or update a public release.
- Acceptance: launch system with no optional add-ons, create test actors/items; enable each supplement independently, confirm pack contents and access, click links/handouts; check scenes and area Regions, all V2 dialogs, native combat tracker and six-second round; test duplicate permission gates, effects, Gem/Psy, inventory, character creation/advancement, WM operations and private/public chat as GM and two players; test migration on separate world copy and document any console errors. Remaining canonical automation and real adventure maps still require work.

### GitHub delivery
The connected GitHub account can access Comet-Table-Top/monks-enhanced-journal and Comet-Table-Top/dnd5e. Both candidate repository lookups (Keltoi69/Project-Comet and Comet-Table-Top/Project-Comet) returned Not Found. A repeat lookup of the organization target confirmed that it remains unavailable. No repository named Project-Comet was returned by installed repository search. No upload, branch, commit, public release or change to either available repository was performed. The complete private staging source bundle includes all four distributables, source/native packs, build scripts and evidence, ready for a new private development branch after the user confirms the exact URL and grants access. The correct remote location is intentionally not guessed. 
