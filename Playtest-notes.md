# Crichtonis 0.12.40 — dependency and artwork development build

Target: Foundry VTT 14.371. This is a development playtest, not a native-runtime acceptance release.

## Refactoring
- Extracted passive mutation grants and dermal protection into an independent contract. Wound calculations no longer depend on the interactive mutation service.
- Extracted shared DialogV2 form reading from equipment service; migrated internal callers while retaining legacy named exports.
- Added a static ESM dependency graph gate; it includes import and re-export edges. All static cycle groups are eliminated from the current module graph.
- Reopening the creation wizard during kit resolution returns the existing instance rather than re-rendering it or bringing it over a modal.

## Artwork
- 18 new unique core adversary illustrations (512px portrait and 256px token); 8 matching WasteMaster templates.
- 6 unique named Lights in the Deep portraits, from the manuscript's own portrait directions, plus 2 shared core adversary images for identical named profiles. Added 32 linked image pages across the private cast journals and references. Existing Harl Venn and Victory Hall Host art retained.
- Public and private review registers enumerate missing art. All 30 previously supplied religion illustrations preserved. Generated images are explicitly provisional. The illustrations do not add mechanical or narrative canon.

## Tests and acceptance
- Run `node tools/validate-service-dependencies.mjs`, `node tools/validate-theme-contract.mjs`, `node tools/validate-npc-artwork.mjs`, and `node tools/validate-quench-registration.mjs`.
- Quench development40-only: form and passive mutation contracts; native wizard focus and cancellation, 660px wizard layout, companion tab rail, theme switching on a rendered wizard, installed portrait and token assets.
- Prior appearance-only plan retains all board coin and theme tests; development39-only retains the previous live-review corrections.
- Native Foundry verification could not be performed: the previous LAN endpoint refused the build-environment connection and the browser reported certificate common-name mismatch. The local Chromium wrapper lacks its browser binary. The token-setting contract executed in Node, not a live Foundry UI. Native cases remain outstanding.
- Quench remains ungated by project decision. Use a backed-up, disposable world only. Enable all supplements for the full plan. Verify cancel/reopen/resume of a real kit dialog, all five themes, character/NPC/companion/item sheets at minimum usable size, and imported portraits/tokens.
- Imported world actors retain their existing art; import updated compendium actors or manually choose supplied artwork. No destructive bulk migration of existing world art.

Private supplements are distributed separately and are not hosted on GitHub. Earlier commits and prior playtest notes remain recoverable.

Build verification: 57 packs / 3,724 primary source IDs; exact LevelDB source parity across base and supplements. 51 Quench batches, 422 registered cases: 148 pure passed, zero failed, 274 native/read not run. All module syntax checks, core-reference, creation-catalog, generated-art and religion-art validation passed.
