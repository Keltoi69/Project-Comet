# Crichtonis 0.12.35 — development playtest

Built from 0.12.34 main (42109354183cdde5fb917980f7127e4a0ea5e0fe). All prior source, creation, guided mechanics and art changes retained.

## Religion artwork
- Installed every image in the author's religion images.zip: 29 distinct faith/deity/Electronic God subjects plus the separate Pantheon icons illustration. Explicitly mapped supplied Mokshilka.jpeg to canonical Mokshika; no canonical names changed.
- 30 single-copy, full-frame WebP derivatives at up to 1800 px (quality 85; original JPEG archive retained). Each is linked by a stable managed page ID. 66 native image pages across 62 journals: 30 Pantheons, 33 World Lore, and 3 Core v3 Reference pages. Original journal pages, text and IDs unchanged. The core faith chapters also link their illustrated individual reference journals.
- data/religion-artwork-provenance.json records original filename, dimensions and SHA-256 hashes for each original and installed asset.
- WasteMaster Tools → Religion journal artwork now offers Current system illustrations. Preview and confirm the actual imported world journals; no re-import or overwrite of world text is required. Existing custom images, journal ownership and unmanaged pages are preserved. Optional replacement only affects previously managed artwork slots. The tool also supports local images. Separate main pantheon and icon slots are revalidated individually, with exact readback.
- The offline importer supports supplemental artwork slots, core-reference destinations and persistent installed asset paths. Validate with node tools/validate-religion-artwork.mjs.

## Adventure preparation
- New WasteMaster Tools → Adventure NPC profile review queue lists pending, stale and reviewed world NPCs and independent token NPCs on the current scene. Linked tokens are deduplicated without conflating independent token profiles.
- Select the actual profile to review; no automatic profile approval, invented statistics or inferred equipment. The 40 existing numerical profile gates remain for author/WM review. The three private supplements are version-aligned; content is unchanged from 0.12.34.

## Validation
- 38 rebuilt base native compendiums: 2,580 primary, 1,812 embedded, 36 folder records; exact native database parity. All 19 unchanged supplementary packs verified. 57 total packs and 3,719 primary records.
- 30 asset checksums, 66 managed image pages, and 62 destination journals verified; original pages in all three religion/reference source packs compared exactly to 0.12.34.
- 46 batches / 376 registered Quench cases. 117 pure passed, zero failed; 259 native/read cases not run. New development35-only plan includes packaged asset resolution, multiple managed art slots, stale replacement, provenance and NPC queue tests.
- No deployment to a live server or native acceptance test performed.

## Acceptance checklist (Foundry 14.371)
1. Back up world and system, update Foundry package to version 0.12.35; use matching private supplements.
2. Browse Pantheons and World Lore compendiums, both faith indexes and Core v3 chapters 114 and 115. Verify illustrations, icon sheet, titles, links and permissions.
3. In a disposable world, import a faith journal and a deity, preserve a custom text/image page, then open Religion journal artwork → Current system illustrations. Preview, confirm and repeat (expect no duplicated pages). Verify secondary WM cannot run the tool; confirm managed replacement only when intentionally enabled.
4. Open Adventure NPC profile review queue after importing adventure NPCs and independent tokens; verify pending, stale and reviewed statuses, select and review the intended actor only.
5. Run development35-only and full/native Quench testing in a disposable world. Quench remains ungated; never use the campaign world for full tests.
