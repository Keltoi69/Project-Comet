# Crichtonis 0.12.38 — developmental playtest

Based on GitHub main 0.12.37 (b0a76c29df033e6e6d56b6dd60cd40110bb1ba46).

## Creature attacks and anatomy
- A measured or explicitly overridden range is no longer treated as confirmation of a natural attack's anatomy, size, or physical eligibility. The active WasteMaster confirms the actual owned natural weapon, source and anatomy before damage calculation. Effective Power is recalculated using the existing formula; no weapon-quality bonus or new damage value.
- Optional recorded WM approval permits an owner to use the same exact natural attack while actor/token identity, attack profile, effective Power, and HP tracks remain unchanged. Changing any of these requires renewed review. Zero effective Power and the Cyber Serpent conditional physical attack always require explicit confirmation; no permanent approval for those cases. Stinger +1 is restricted to the two approved D137e decision IDs.
- Direct attacks recheck token position, scene grid, elevation and level after confirmation dialogs and before ammo/action expenditure. No change to underlying source statistics or anatomy tracks.

## Source-specific injuries and distinct exposures
- Linked all 18 approved D137d creature profiles and 14 specific injury-item IDs to their actual existing source actor and owned attack identities, and carried those links to six matching WasteMaster templates. Renaming an NPC or its owned weapon no longer breaks its approved secondary effect. Name-only matches, unowned copies, unrelated attacks, avoided injury and zero HP loss do not trigger the injury workflow.
- Actual qualifying venom, tissue or caustic injuries can prompt existing Poisoned, Bleeding or Acid-Burned effects through explicit WM confirmation. A required Resistance check uses settled coin results and a private receipt, including resisted exposures. Explicit severity, optional clock segments and an exposure note are validated. Secondary failures do not replay committed injury; manual reconciliation may be needed.
- New Creature pressure panel on the relevant NPC sheets supports separately confirmed Burning, Frostbite, Blinded, Obscured by Smoke and Irradiated using applicable source-specific conditions and existing clock types. It records an already-resolved exposure, not a new attack; no automatic damage, action cost, placement, control, range or invented duration. All other D137d profiles offer narrative recording; drowning, suffocation, unique disease, forced movement and unresolved attack profiles are still manual.
- Added the Development release 0.12.38 guide and a development38-only Quench plan.

## Verification
- 57 rebuilt database packs, 3,722 primary records. Base: 38 packs, 2,583 primary, 1,815 embedded, 36 folders. All pack source/database parity verified.
- 49 Quench batches, 408 registered cases: 144 pure passed, zero failed; 264 native/read cases not run. Added 11 pure tests, 1 native fixture and 1 native pack-read case. Syntax and reference validation passed.
- Prior 30 religion illustrations and 66 managed image pages verified. Source actor statistics, existing equipment and art preserved; updated creature records contain only new exact source flags. Three private supplement manifests aligned with 0.12.38, with prior content retained.
- No live Foundry deployment or acceptance testing performed.

## Acceptance checklist
1. Install matching system and private modules. Back up worlds; run Quench only in a disposable test world (ungated).
2. Import Rustback Scorpion and a companion. Try a natural attack with eligible range but without WM anatomy approval; cancel and verify no spend. Have active WM approve a profile, test owner use and invalidate approval by changing HP/effective Power or token identity.
3. Confirm Cyber Serpent only has a conditional physical attack. Verify zero Power and conditional physical form require active WM on every use.
4. Rename a source NPC and its exact owned attack; confirm positive actual injury can offer the correct condition. Ensure zero loss, avoided injury, non-source weapon, copied unrelated actor, and name-only matches do not trigger secondary effects.
5. Test a failed/resisted venom check, optional clock and private coin receipt; test changed geometry during a dialog and source-specific separate exposures. Verify no extra immediate damage or action expenditure from recording.
6. Run development38-only; then full and base-only plans as appropriate. Native validation is outstanding.
