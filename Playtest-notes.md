# Crichtonis 0.12.44 — photorealistic actor artwork
Target: Foundry VTT 14.371. Development playtest; native acceptance remains outstanding.

## Base and artwork
- Built directly from GitHub main 0.12.43 (f79708ef506c122c2cd90cbe40cb164acff2bfa5); retained both the author's 0.12.42 species local-language prompt, dialog z-index/contrast/select overflow, sidebar contrast and Quench timing repairs and 0.12.43 light-theme heading contrast, native sidebar contrast, deferred dialog bringToFront and wizard lookup repairs.
- 40 adversary NPCs, 6 companions and 3 vehicles now use 48 unique photorealistic illustrations. All 23 WM templates link to the applicable core profile; Android is explicitly the Automaton Enforcer-derived example, and both Thunderhorse variants share one vehicle illustration.
- The private adventure supplements separately include 42 newly generated unique illustrations: 14 for Lights in the Deep plus 2 shared core creatures and 2 retained dedicated images; all 28 Pit of Perdition actors. 117 linked generated image pages across encounter references and manuscript journals, including 32 refreshed existing pages. All 90 unique new images have 512px portraits and 256px token textures.
- Earlier generated assets, the two dedicated Lights actor illustrations, and all 30 author-supplied religion illustrations remain intact. Actor IDs, statistics, mechanics, equipment and source biographies are unchanged.
- All images are generated provisional playtest artwork; the v3 text and approved rules remain canon. See docs/ART_STYLE_GUIDE.md and docs/NPC_ARTWORK_REGISTER.md. Minor cast appearances are role-based interpretations where text did not specify visual details.

## Imported actor review
- Active WasteMaster → NPC and companion artwork. The preview matches only exact installed compendium IDs. Generic/blank art is eligible; replacement of earlier generated art and linked placed token textures require opt-in. Custom images, unlinked token instances, characters, and mechanical fields are excluded.
- Confirm the listed changes only after backing up the world. Changed/stale proposals are skipped. This is not an automatic migration and does not guess source identity from names.

## Verification
- 57 packs / 3,725 primary source IDs; exact LevelDB source parity across base and private supplements. All prior asset files byte-identical. All 90 portrait/token pairs independently verified at 512×512 and 256×256. 93 generated actor records (some share images), 23 templates, 117 adventure image pages verified.
- 52 Quench batches, 428 registered tests: 152 pure passed, 0 failed, 276 native/read not run. New development44-only plan validates exact source resolution, preservation of custom images, earlier-art opt-in, stale targets, installed assets and native fixture actor/linked token updates.
- Core-reference, religion artwork, creation catalog, art index, theme contract, ESM graph (179 modules, 751 static edges, no cycles), source identity matrix and JavaScript syntax checks passed.
- Native Foundry testing was not performed. Run development44-only, development40-only and appearance-only in a disposable Foundry 14.371 world. Confirm actual portraits and tokens, dialog focus/cancel/reopen, compact sheets, theme switches and coin visuals. Quench remains ungated; never run in a campaign world.

Private supplements are distributed separately. Older public commits are recoverable.
