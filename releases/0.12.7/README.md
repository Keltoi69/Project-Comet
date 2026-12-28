# Crichtonis 0.12.7 — Foundry 14.371 setup compatibility hotfix

**Target:** Foundry VTT Version 14 Stable, Build 371. Development playtest only.

Install via https://raw.githubusercontent.com/Keltoi69/Project-Comet/main/system.json

Changes from 0.12.6-dev.1:
- Dot-separated numerical version 0.12.7 to avoid unsupported prerelease syntax in Foundry package comparison.
- Explicit minimum, verified and maximum manifest compatibility of 14.371. This declares the requested target to Foundry's setup UI; native gameplay acceptance has not been performed.
- Flat installation ZIP with system.json at the archive root, 29 gameplay compendiums intact.
- Public stable manifest URL, and release-specific ZIP. Older downloads remain unchanged.

The 348-entry ZIP passed integrity, manifest consistency, pack layout and privacy exclusion checks. Only the manifest, documentation and compatibility smoke assertion changed; gameplay files are byte-identical to the previous public package. Native Foundry Quench tests have not been run.

SHA-256: 8539304a173d6d32900bc9030f4e9a01ef77874ecf2106e65c6e06808b961662

For manual installation, extract the contents of the ZIP into Data/systems/crichtonis/ (not the parent directory). If updating from the prerelease, back up user data, uninstall only the previous system from setup and reinstall using the new manifest. Do not delete worlds.
