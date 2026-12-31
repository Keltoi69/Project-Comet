# Crichtonis 0.12.28-dev.1 — consolidated playtest

**Target:** Foundry VTT 14.371. This is a development playtest, not a stable release.
- Carries forward 0.12.27 Core v3 player reference and World Lore (113 and 57 records), origin/occupation grants and linked references, 0.12.26 live-review repairs and the local theme/coin visuals.
- Adds 39 original, provisional WM tactical layout drafts in matching private modules: 25 Lights in the Deep, 14 Pit of Perdition. These are schematic rather than finished illustrated battle maps. They do not establish canonical room geometry, scale, elevation, water depth, encounters, hazards or loot. No source NPC numbers or rules were invented.
- Adventure preparation: open an imported staging Scene, choose Review / install provisional tactical map, preview and explicitly confirm map and scale. Review proposed wall coordinates separately. Use native wall controls to finalize doors, overlap, levels, cover and line of sight. Source-linked pins, lights, Regions and groups remain explicitly WM-staged. No scene background or walls are installed automatically; no old geometry is removed.
- A confirmed map/level, scene size, grid, scale and padding fingerprint must still match before staging groups. Changing one of those means reconfirming; old receipts lacking fingerprints also need confirmation.
- Numerical combat rejects unresolved narrative targets or missing HP tracks before ammunition/action expenditure. Legacy combined hand/foot health is not a new PC attack location. Special called shots with no separate HP track need WM adjudication; no replacement health or new rule is invented.
- The WM release notice and linked guide have been advanced to 0.12.28.
- Quench: 40 batches, 310 new-suite cases, 70 pure cases passed, 240 native/read cases not run locally. A focused Map readiness and target checks plan covers the new contracts; Lights-only and Pit-only include map-read cases. Theme and board coin visuals and core reference plans remain available.

**Important:** Quench remains deliberately ungated; run only on a disposable world. Backup data before updating. Do not overlay old LevelDB directories. Install matching private supplements independently and check their loading permissions.

## Native acceptance to complete
1. Fresh base world; check installed version, themes and board flip results, creation wizard, occupation and species grants, language chat, damage and defeat token behavior.
2. Install private supplements at 0.12.28-dev.1, enable Lights-only or Pit-only plan. Check each draft map asset. Import one of each adventure's staging scenes; open the exact level, preview, cancel, then explicitly install and confirm. Change grid size and verify group placement demands re-confirmation. Check map dimensions and visible player boundaries. Review wall suggestions and draw confirmed native Walls manually.
3. Exercise narrative-only target and unsupported called-shot location refusal, then approved target with an actual HP track. Pending defense must not consume damage or defense resources for invalid target profiles.
4. Inspect and confirm numerical stats of remaining narrative NPCs individually, maps and geometry, hazards, loot, journal pins and player handout reveal. Run matching base and full Quench plans; export JSON reports for follow-up.

Source v3 and approved rule register still determine mechanics. Private manuscripts and supplement files are not included in the public GitHub release.
