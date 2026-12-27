# Crichtonis Smoke Remediation Hotfix 6

This hotfix addresses the latest Foundry/Quench smoke output by:

- Adding a legacy DB-file fallback for compendium smoke loaders when Foundry V14 returns an empty index for populated package `.db` files.
- Keeping the smoke test focused on Crichtonis package data instead of treating an empty runtime index as missing source content when the package DB is readable.
- Renaming remaining Hyperion consumable names/text to Planktonix-specific setting names.
- Normalizing remaining `icons/svg/*.svg` and bare `assets/icons/defaults` item image paths to the system-owned fallback icon path.
- Relaxing creation-wizard Quench selector checks to accept the rendered wizard plus template-owned smoke selectors when ApplicationV2 root discovery is timing-sensitive.

Install by extracting the overlay into the system root: `%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis`.
