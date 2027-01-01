# Crichtonis 0.12.39 — consolidated error-log repair build

Base: verified GitHub main 0.12.38 (7bc42034ddc5b134ed67ec4f6f062cdf7dc99114). Audit supplied by playtester describes 0.12.33. This is a development playtest, not a live acceptance sign-off.

## Creation and equipment

- CRIT-01/02: restored eligible named catalogue items and explicit trinket, weapon and equipment choice metadata. Preserved reference-only, currency, fixed grants, kit-target-only and anatomy restrictions. Ordinary trained weapons exclude all six natural weapon forms; the Squamch picker still contains those six. Added required selectors for simple, trained, ranged, small, tribal, old-world, arcane, and tech choices rather than silently falling back to unrelated items. Commoners may choose a feat or qualifying relic; Jacks have the two named gear options. No new numerical item powers were invented.
- CRIT-03: the wizard previously fetched the stale runtime origin snapshot despite compiled-pack parity. It now loads the same canonical source used by the packs; the compatibility snapshot also matches. Squamch +1 Tact, Starlight Delver +1 Precision/+1 Resistance, Toilers naming confirmed.
- CRIT-04 / BUG-03/05: structured grant arrays and explicit zero stats/caps/locks take priority over legacy text inference. Remove superseded pending rows on recognized unresolved origin sources only, retain completion records and external choices. Existing named grant UUIDs are retained (Courtier's Artistic Token). Guide's five days of rations are a fixed stack; no ration picker. Toiler/Spirited no longer inherit inferred -2 Tact.
- CRIT-05/BUG-01: main kit resolver and local-language naming use native modal dialogs. Reconcile clicked choice by stable key; do not rerender/raise the wizard between sequential modal choices. Busy guards release on exit/cancel. Live focus remains to be checked.
- BUG-02: one explicit confirmation when clearing linked kit assets, not one modal per item. Retains linked Actors and aborts on a declined or failed reset. GM-driven automated callers may explicitly request retainLinkedActors; permission guards still apply. 
- BUG-04: named custom language records retain their source-template identity and suppress obsolete matching mirror labels. A custom local tongue does not confer all generic local languages.
- BUG-06/07/08: retain the prior nonempty portrait fallback and scroll layout; replaced generic player portrait SVG with a simple silhouette (no clipped text); separate stored and actionable choices, and permit Review preview without unlocking later steps or bypassing finalization checks.

## Foundry UI and permissions

- BUG-09: no obsolete module/apps character builder or creation-wizard path in current runtime; calendar legitimately uses templates/apps/comet-calendar.hbs.
- BUG-10: existing sheetAction guard already catches item action exceptions; retained. Actor-sheet refresh catches asynchronous failures.
- BUG-11: existing map transaction writes a fail-closed prepared receipt, rechecks and commits the fingerprint only after both writes. Retained.
- BUG-12/16/17/18/21: applied inherited society variables at body and root; matched exact NPC attribute grid; bounded scrolling for companion navigation; widened role/command fields; collapsed large item classification metadata by default; docked language summary. Requires visual confirmation at live window sizes.
- BUG-19/20: only active WM can publish/approve loot or market transactions, other GMs submit ordinary requests; secondary GMs receive a clear designation notice. Strip repeated Loot prefixes.
- BUG-13/22: disposable-world full and base-only tests and the intermittent session issue require live testing. BUG-14: Prime Ones dedicated art is still outstanding; existing generic fallback retained. BUG-15: broad circular-import refactoring deferred; no risky architecture rewrite during this corrective release.

## Journal and supplements

- Credits/disclaimer, placeholder navigation, title normalization, settlement management fields and missing gazetteer location links were already addressed in the current base; verified source records. All 13 management records have information rather than blank fields; the index distinguishes ruins from functioning settlements. Added direct full pantheon-record links to the 29 lore entries while preserving original prose, linked reference pages and every author illustration. Existing source wording divergence (including B.R.A.I.N.'s naming and glossary/blank symbol/companion cells) is flagged for author/editor verification rather than inventing canon; not asserted fully reconciled.
- Private maps and pack build rollback protections and scene embedding are already implemented in the present base. Updated all three private module manifests to 0.12.39 and Foundry compatibility target 14.371. Private assets and supplements are not hosted on GitHub.
- Source definitions were not rewritten in existing campaign Actors, Items or Journals. Reimport or selectively update older imported documents as required.

## Validation
- Offline actual runtime choice scorer: 77 origins, 115 explicit structured choice records all have eligible source candidates, canonical attribute/fixed grant checks passed.
- Rebuilt and verified all 57 LevelDB packs (3,723 primary documents) across base and private supplements. Source key/value parity verified. 113 player reference records, 57 lore records, 32 folders, 2,040 links, 614 optional scene references validated. 30 author WebP illustrations and 66 managed image pages validated.
- 50 Comet Quench batches, 415 cases; 146 pure pass, 0 pure failures, 269 native/read cases **not run**. Added development39-only plan, retained appearance/board coin tests. No live Foundry deployment performed. Quench remains ungated; operate only in a disposable isolated test world.

## Live acceptance checklist
1. Stop Foundry and back up worlds; update system to 0.12.39, confirm installed version, update private supplements together.
2. With Humans/Lost/Exterminator and Squamch, verify appropriate trinkets, trained carried weapons vs six natural choices; test Commoners, Jacks, Guide and fixed ration stacks. Check Toilers/Spirited and Starlight Delver attribute sources.
3. Cancel and resume kit dialogs by keyboard and mouse, check focus and enabled buttons. Reapply origin with a linked asset: cancel first, confirm once, retain asset actor. Name a local language and check badges. Preview review without portrait; finalization still blocked.
4. Test all five society themes (including Prime Ones ivory), texture switches, and board coin animation. At 660px height verify NPC five-column stats, companion navigation, and item core/advanced panels.
5. With secondary GM and active WM, test closed/released loot, request, designation, market and active WM approval. Ensure dialogue titles have one prefix.
6. Run development39-only; then full with three supplements, and base-only with all disabled. Use a fresh disposable world and the inactive test accounts described in the audit. Capture browser console errors and Quench results.
