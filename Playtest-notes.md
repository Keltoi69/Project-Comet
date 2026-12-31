# 0.12.32-dev.1 — high-priority content and mechanics playtest
Target: Foundry VTT 14.371. Previous user commit e24e6bbbe33956165dfa48e41cb81bd840f8977c was downloaded, checksum-checked, compared to the original 0.12.31 archive, and integrated: all 14 original WebPs and the exact default-art module preserved. 106 previously generic compendium item records now use the corresponding author-supplied WebP. Prime Ones art remains deferred; token frame retained as an asset, not forced on existing tokens.

## New content and tools
- Private Lights: Harl Venn and Prize Host Seven (Damaged Victory Hall Host) have independent provisional portrait and token WebPs, based on reviewed descriptions and v3 visual direction. Existing custom world actors are not migrated to the new art. These are the first two portrait/token pairs, not the full NPC art inventory.
- Five printed human limb tracks added to Mauda Coil, Dren Joss, Sella Brine, Kellon Marek and Henrick Saul. Numerical gates remain for incomplete skills/actions/equipment, movement and nonhuman anatomy. WasteMaster Tools → Adventure map preparation → numerical NPC review can edit actual base stats, speed, current and maximum HP, known skills, and review notes atomically. Reviewed nonhuman labels map existing independent tracks only; unverified locations still cannot be targeted automatically.
- Every one of the 39 private adventure schematics now has feature suggestions: 293 wall segments, 60 native door suggestions, 60 light points, 146 cover footprints and 49 possible hazard regions. Not automatically installed. Confirm map, scale and level, then explicitly select features, preview and confirm. Doors are closed ordinary doors; light values, cover HP/Block and hazard elevations must be entered. Hazard regions have no automated behavior. Geometry is a draft; inspect native level membership before play.
- Seven source-linked pressure presets: Refuge Heat (printed 0–5, initial 2), Hall flooding, wake, contamination and rival crew, six-mark Water Lock, and coup pressure. Where a manuscript does not supply capacity, the WasteMaster explicitly confirms capacity. No automatic narrative escalation.
- D161 exact owned nonessential item/function disruption through the target's next turn; linked item activations blocked. No assumed passive or life support disabling. D165 a successful contest can move the exact token up to ten feet without spending voluntary movement, subject to collision/footprint check and active WM; mounted pairs remain manual. D167 source-specific tag record, safe key storage and explicit WM detection/removal tool. Guided numerical Psy/mutation/augmentation/affinity checks preflight combat profiles before spending, with source-confirmed consequences only. Not every unquantified ability is now automatically executed.
- New release journal and development32-only Quench plan. Previous theme and board coin visuals tests retained.

## Validation
44 Comet Quench batches, 351 cases, 99 pure passes, zero pure failures; 252 native/read cases not run. 57 packs rebuilt and verified, 3,715 primary records, zero unresolved inline compendium target links (including legacy untyped UUIDs). Base reference validator passed. All 39 WebP drafts checked. Native Foundry 14.371 acceptance testing is outstanding; never run Quench in a live campaign world. Quench remains ungated.

## Acceptance checklist
1. Back up and stop Foundry; install the matching base and private modules. Verify version 0.12.32-dev.1.
2. Test development32-only, base-only with supplements disabled, then independent gear-only, lights-only and pit-only in dedicated disposable worlds. Run full in a new disposable world with all three modules.
3. Confirm each new art path and independent token image; verify status/identity swaps restore the default token. Verify all new WebPs in the pack browser.
4. Import a map, confirm scale and level, install one wall, door, light, cover and region; verify duplicates are rejected and the same map retains correct level/elevation. Test on multi-level scenes and inspect all native geometry before use.
5. Confirm the printed clocks and unquantified capacities; record changes and inspect source links. No source should auto-apply effects.
6. Complete exact NPC review, validate selected anatomy, wound removal at half HP, independent tokens and rejection of stale review. No unsupported stats should be approved by defaults.
7. Run D161 for one exact eligible item (and linked action), then next target turn expiry; test D165 success, blocked path, unknown scale, mounted pair and failed readback; test D167 record/removal. Run guided numerical checks using reviewed and unreviewed NPCs and confirm cost behavior. 
8. Report native errors and remaining content that requires authorial approval.

Private supplements remain separate and should not be uploaded publicly. The original source manuscripts are canon; generated art and schematic feature interpretations are provisional.
