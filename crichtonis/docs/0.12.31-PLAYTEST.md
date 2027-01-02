# Crichtonis 0.12.31-dev.1 — content build
Target Foundry VTT 14.371. Previous main: 0.12.30-dev.1. Existing history retained.

## Adventure reference library (private)
87 new journals across the two independent adventure supplements: 39 individual location dossiers, 46 cast dossiers, and two chapter runbooks. Each runbook has extra source-guidance pages for pressure clocks, hazards, consequences, reward packages and handout timing. Location dossiers use the exact distributed v3 location/scene packets. Pit's 14 rooms no longer rely solely on a single broad Locations chapter link. Lights' 25 locations include more specific original/expanded sections where relevant.
Every scene links to its location dossier; each NPC/Actor links to its cast dossier from the WM notes. The original source identities and links are retained. Local staging lists contain 39 scene-to-equipment/salvage review links and 28 scene-to-handout review links; these are related references, not asserted canonical spawn locations or automatic awards/reveals. Explicit empty local lists do not silently fall back to the whole adventure loot catalog. Existing imported scenes without new flags still use their legacy sources. Each private adventure journal remains unavailable to ordinary players until explicitly revealed through appropriate handout workflow.

## Numerical content gaps now visible
21 narrative-only profiles remain incomplete. Another 19 existing source stat rows explicitly mark anatomy or movement unverified (8 Lights, 11 Pit). These also require the existing explicit WM numerical review before automated combat, including older world copies carrying the unverified flags. No printed attribute, skill, movement, HP or equipment value has been replaced. All 28 Pit actors and 12 Lights actors require review; six Lights actors retain their prior confirmed status. Source flags remain as provenance; a valid current approval receipt permits supported actions. No new canon, anatomy or default speed is invented.

## Core reference improvements
Existing Psy, mutation-chain, augmentation and Toiler-affinity journals now incorporate narrative context drawn from their existing Core v3 chapter and appendix, with direct source links. All 18 species/society lore records link to corresponding playable origin/reference entries. Existing journal IDs and approved rules remain intact. A new release guide and dedicated Quench test plan are included. Previous theme and board coin tests remain registered.

## Validation and live acceptance
43 Comet Quench batches; 338 cases; 90 pure passed, 0 failed; 248 native/read cases NOT RUN. Syntax checked. All 57 packs rebuilt and exact source/database parity verified (3,714 primary records). All 3,882 inline compendium links resolved through static source identities. Source-only assertions and database parity are not a live Foundry test.
1. Back up world and installation; stop Foundry; replace the full system directory; install matching private modules. Confirm 0.12.31-dev.1.
2. Run development31-only in a disposable world, then base-only and matching independent supplement plans. Quench remains ungated; never run on a campaign world.
3. Open location dossiers, runbooks, actor sheets and local staging source picker. Verify restricted player visibility and intentional handout publication.
4. Test an old imported unverified NPC, source stats, explicit review, unsupported hit locations and changed profile invalidation. Check prior six confirmed Lights NPCs remain usable.
5. Test theme/coin visuals, older transactions, creation and other pending native cases before campaign use.

### Remaining content
Final author-approved numerical profiles (40 source records need some review), nonstandard anatomy, authoritative actual map geometry/lighting/walls, source-based portrait/token art, and adventure native session acceptance. This build uses already distributed manuscript v3 text, not a newly fetched Google Docs manuscript. No new art or location geometry was generated.
