# Crichtonis 0.12.36 — development playtest

Built from 0.12.35 main (e56acd6e60531fd4095a802a20ef80b2aa14d9d3).

## Adventure preparation and encounter integrity
- All 39 location dossiers (25 Lights in the Deep, 14 Pit of Perdition) now include a location-specific preparation page, with 141 exact local actor, equipment/reference and handout links. Each retains the canonical source and flags numerical review, map review and explicit WM adjudication as appropriate. Existing dossier pages, scene records, maps, actors and art are preserved.
- Adventure map preparation → Review / import location-specific cast shows exact source Actor status (missing, duplicate, review required, ready or unavailable), including renamed native imports by provenance. Explicitly import one missing NPC or all missing local sources. No automatic placement, new statistics, gear awards or encounter start. Multiple source copies are not silently selected.
- Encounter staging → Review incomplete group/region receipts: complete independent token sets and single behavior-free Regions may be adopted with an explicit note; empty group receipts may return to draft if retained combatants do not exist, and empty hazard receipts may be retired. Partial/duplicate/mismatched document identities remain blocked pending manual correction. No automatic deletion or recreation.
- Encounter plan writes compare a stable snapshot and serialize journal persistence; active WM/current-scene guards recheck after dialogs. Release verifies each actual staged token and exactly one matching combatant with finite initiative. Hazard geometry/level and loot document identity are checked before commit.
- Retains all 30 author-supplied religion illustrations and the 66 managed image pages from 0.12.35. All source NPC numerical profile gates remain in place; no new canon statistics were invented.

## Validation
- Rebuilt and verified 57 native databases, 3,720 primary records. Base: 38 packs, 2,581 primary, 1,813 embedded and 36 folder records. Private packs: 19; added 39 embedded location pages.
- All 39 existing scenes unchanged; prior dossier pages exactly preserved; new 141 source links validated. Existing religion artwork byte-for-byte preserved.
- 47 Quench batches; 387 registered cases; 125 pure passed, zero failed; 262 native/read cases not run. New development36-only plan covers receipt identity, partial evidence, combatant validation, source provenance and a native independent-token fixture. Supplement map plans test all location prep pages.
- Offline verification only; no live Foundry deployment or acceptance performed.

## Acceptance checklist
1. Install 0.12.36 and matching private supplements; use a disposable world only (Quench remains ungated).
2. Open a supplemental staging scene, check local cast preparation; import one missing actor and repeat (no duplicates). Verify pending, unavailable and duplicate statuses.
3. Review newly linked location checklists. Confirm map scale and numerical actor profiles before placement.
4. Test incomplete staging receipts with intentionally interrupted fixture operations, partial groups, altered identities, inactive/secondary WM and changed scene. Confirm that recovery never creates or deletes documents without separate native action.
5. Release complete groups and check combatant identities and initiative; test stale plan dialogs and source-linked hazards. Run development36-only, then full testing including supplements, and base-only with supplements disabled.
