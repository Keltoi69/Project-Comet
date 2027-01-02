# Crichtonis 0.12.29-dev.1 — consolidated development playtest
**Target:** Foundry VTT 14.371. Based on main commit ad1b94556d4f44b1d1b49c1c7b8b0fe7ac08be61; preserves the user's hotfixes. This is not an acceptance-tested stable release.

## Changes
- The new map configuration receipt invalidates readiness before touching Level or Scene geometry; old/requested values and pending recovery survive an interrupted write. Compare the actual values, use native scene controls to reconcile, and reconfirm. Numeric combat checks reject unresolved acting NPCs and target profiles before spending an action or applying damage.
- Ordinary Gem effects stop when socket capacity is insufficient; duplicate cross-host associations fail closed, explicit installed upgrades remain separate, orphan derived actions/effects are removed without deleting actual Gems. Host lifecycle refreshes are serialized locally.
- Guarded asynchronous Item and guided creation actions report failures and inhibit repeat clicks. Portrait fallback also covers missing images; wizard column scrolling and companion identity controls adjusted.
- Legacy settlement write methods require the active WasteMaster. Structured locations distinguish regions, factions and inhabited settlements; new location index links nine megacities and DarkLands without fabricating stock. All 13 settlement management templates have source-backed overview and available regional/law/security details; unestablished details are WM-defined.
- Credits and disclaimer restored from the last verified v3 manuscript snapshot (2026-12-31 02:16 UTC). The current Google Doc was modified again at 19:20 UTC; a new full text read did not finish. Existing art and journal IDs were preserved. Chapter/appendix hubs, linked narratives, all 29 pantheon index summaries, Horizonopolis spelling, and WM cover/art placeholder cleanup.
- All four pack builders preserve recovery copies after incomplete rollback. Private map generator binds designs to stable IDs/names, accepts all 16-character alphanumeric IDs, checks stored WebP digests and uses explicit opening specifications. Existing 39 provisional maps remain visually unchanged; V14 embedded Scene keys require native testing before populated scene distribution.

## Verification
- 38 base packs: 2,575 primary + 1,678 embedded + 32 folder records. Full independent copy verification against JSON.
- 19 private packs: 1,048 primary + 932 embedded records. Full independent copy verification.
- 113 player reference, 57 lore and 32 native folder records; core reference validator passed.
- 2,957 explicit compendium UUID links checked across base and supplements; all source IDs resolve. This is source-level assurance, not live Foundry access or permissions testing.
- 41 Comet Quench batches; 321 cases registered; 78 pure cases passed, zero failed; 243 native/read cases not run. Legacy tests are additional. Existing theme and board coin visual tests retained. New plan: development29-only. UI layout smoke batch captures unexpected browser promise rejection stacks. No claims that the two earlier live content-quality failures have been reproduced or resolved; diagnostics now distinguish stored versus prepared data.
- All JS files checked for syntax (native Foundry behavior remains to be tested).

## Install and acceptance
Stop Foundry, back up installed system and worlds, replace the entire crichtonis directory rather than overlaying LevelDB files. Install matching private modules separately. Keep maps provisional and narrative-only NPC profiles unapproved until canon/WM statistics are confirmed.
1. Fresh base-only world with all supplements disabled; run Quench base-only and legacy UI tests.
2. Separate fresh world with all three supplements and agenttest/outsider player test accounts. Run full Quench and export report. Do not run in campaign data: tests remain ungated.
3. Verify GM and player permissions, native journal links, settlement management, reduce Gem slots from two to one and one to zero, delete a host and reload actor. Test item actions and wizard at 660 px height; check portrait load and scrolling. Run theme and board coin flip plan.
4. Verify native scene map receipt failure/reconciliation, source versus prepared Gem slots, and equipment placeholder errors. Resolve any remaining pending/failed cases before stable release.
5. Gear Box compatibility verified field remains unset pending native 14.371 acceptance. No new illustrations or numerical stats were invented; later source edits, circular service dependencies, full private Scene embedded format, and final map/art remain development work.

The four previous standalone printable HTML snapshots under docs/printable-v3 are excluded from the install ZIP because they predate the corrected journal content and duplicate the installed references. Their original copies remain recoverable through the previous playtest. The corrected in-system journals are the current reference.
