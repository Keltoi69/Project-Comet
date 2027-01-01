# Crichtonis 0.12.34 — development playtest

Built from the author's 0.12.33 main (13d82528f3f324a07f7e9fb98f4dab54d6bb93bb). Numeric versioning, origin changes, portrait picker, kit parsing and creation choice corrections retained.

## Changes
- Religion reference: 29 distinct subjects, 60 exact journal destinations, four nested pantheon folders, and direct cross-links to relevant faiths, corresponding lore and core text. Existing source pages and IDs retained.
- Artwork: no new religion art; author will supply it in a later build. The catalog in data/religion-artwork.json provides stable IDs. Offline importer: node tools/import-religion-art.mjs --input <directory> previews; --apply writes recognized raster artwork and journal image pages; --replace explicitly replaces managed art. Use --mapping <json> for explicit filename-to-subject mapping. Rebuild native packs with node tools/build-packs.mjs after source import. The WasteMaster Tools Religion journal artwork manager previews and applies to identifiable imported world journals only.
- Private supplements: source-linked readiness pages for 46 adventure cast members plus two review registers. Existing core gear/creature references included where supported. Forty numerical profile gates remain pending author/WM review; no invented stat blocks, attack profiles or gear awards.
- NPC profile review: WM can access the review tool from NPC sheets and enter explicitly confirmed skills, stats and source notes.
- Guided ability transactions: commit checks revalidate active WasteMaster, owned source, exact targets, resource cost/use limits; unresolved staged receipts block replay and can be reconciled manually by WM. Mutation activation and round-use checks tightened.
- Creation regression coverage for strict item-type and small-gem choice matching, nested kit parsing, and free attribute cap/lock behavior.

## Validation
- All 57 native pack databases rebuilt and checked against 3,718 primary source records. Base: 38 packs, 2,579 primary and 1,742 embedded records, 36 folders. All 39 draft maps verified.
- 45 batches / 367 registered cases. 110 pure cases passed, zero failed; 257 native/read cases not run. Existing coin and theme tests retained.
- Offline artwork test verified two image pages added in a temporary fixture, dry run no changes and original source pages exactly preserved.

## Acceptance checklist (Foundry 14.371)
Use a disposable world only; Quench remains ungated. Install version-matched supplements separately.
1. Verify system version and native pack opening/import; inspect religion navigation and empty artwork slots (no new images expected).
2. Run development34-only, then other registered batches including theme, board coin, creation, NPC review, mutation and guided ability reconciliation.
3. Try primary and secondary WasteMaster, owner/nonowner actors, stale target and round state, and failed resource writes. Reconcile uncertain receipts manually before retry.
4. Review adventure cast numerical gates; do not stage unreviewed actors as automated combat-ready opponents.
5. Run the complete native suite in a disposable world, and base-only with optional modules disabled. Do not treat offline checks as native live acceptance.
