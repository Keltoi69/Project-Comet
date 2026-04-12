# Crichtonis Audit Report (content-complete pass)

This pass adds three major upgrades:

1. **Missing item compendiums**: the system now includes a Core Equipment pack built from the current draft's kit text, currencies, gem sizes, and rules placeholders for sections that are present in the book but not yet fully itemized.
2. **Choice-aware creation automation**: the actor sheet now tracks free stat points, pending kit choices, and simple caps/locks parsed from current origin text.
3. **Prebuilt Foundry pack files**: the system now ships with `packs/*.db` compendium files instead of relying only on runtime world-pack import.

## Remaining honest limits
- Several current book sections are still descriptive rather than fully tabulated item lists. Those sections are represented with structured placeholders or reference entries, not final exhaustive gear catalogs.
- Some choice language remains too open-ended for full automation (for example, settlement-specific language, highly custom mutation chains, or any free-text relic choice). Those now surface as pending choices that can be resolved from the sheet.
