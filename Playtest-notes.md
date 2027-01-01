# Crichtonis 0.12.37 — developmental playtest

Based on GitHub main 0.12.36 (c6b66f0baa26bfc2bd6be75b0a832a921b99f270).

## NPC source action adjudication
- Added exact printed action/pressure indexes and source-linked pages to 8 Lights in the Deep and 5 Pit of Perdition cast dossiers. Pit notes remain narrative tactics, not inferred attacks. No change to source actor statistics or carried gear.
- Imported NPC sheets now provide a Source action menu linked by exact dossier UUID and source anchor. The active WasteMaster may record a manual adjudication or, after numerical profile approval, use a standard attribute coin check with explicitly confirmed difficulty. The standard roll workflow retains the coin renderer and contextual prompts. A private chat receipt records the selected exact entry, actual NPC, source, note and any completed check.
- No automatic damage, conditions, movement, morale, loot or main-action spending. Use the existing combat workflow for a separately confirmed attack profile or manually adjudicate effects. Dossiers without a printed action/notes row remain unindexed; no invented actions.

## Environmental hazard exposure
- Encounter staging now offers Adjudicate staged hazard exposure. Pick an actual staged, behavior-free Region and actual token in the current scene. Confirm exposure relative to geometry, level and elevation, perform any appropriate check separately, and record the outcome privately.
- Reject changed Region/token evidence, unmatched staging flags, changed plan and secondary WM. No automatic Region triggers, damage, conditions, movement or loot.
- Added a WasteMaster guide and development37-only Quench plan.

## Verification
- Rebuilt and verified all 57 database packs (3,721 primary records); base contains 38 packs, 2,582 primary, 1,814 embedded, and 36 folder records. Supplement changes add 13 dossier pages.
- 48 Quench batches, 395 cases: 133 pure cases passed, zero failed; 262 native/read cases not run. Syntax checks and core reference/link validation passed. All 30 religion images and 66 managed image pages validated; existing map and actor records unchanged.
- No live Foundry deployment or acceptance testing performed.

## Acceptance checklist
1. Install the matching 0.12.37 system and private modules. Use a disposable world only: Quench is ungated.
2. Import Silt Eel Pack and Chief Brutok. Verify printed actions vs. tactical notes, correct pressure/morale/aftermath, exact source, and manual adjudication before profile approval.
3. Approve the actual NPC profile, make an explicit attribute check, verify settled coin visuals and private receipt; cancel and verify absence of adjudication receipt. Change the base profile and verify it requires review.
4. Stage a Region and select an actual token. Confirm exposure and verify receipt; change geometry/token position while the confirmation is open and verify rejection. Verify no damage, action, conditions or movement are changed by recording.
5. Run development37-only, then full and base-only plans separately. Test active and secondary WasteMasters, imported and synthetic NPCs and no matching source.
