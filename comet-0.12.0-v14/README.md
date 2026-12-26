# Project Comet — Crichtonis 0.12.0 private Foundry development
Compatibility target: Foundry Virtual Tabletop 14.371 Stable. Not live-verified or publicly released.

- crichtonis/: separate game system, source, native compendiums and tests.
- modules/crichtonis-gear-box/: optional Gear Box module.
- modules/crichtonis-lights-in-the-deep/: optional adventure module.
- modules/crichtonis-pit-of-perdition/: optional adventure module.
- dist/: four independent install ZIPs.
- evidence/: validation logs, source reference audit, and legacy ID mapping.

Install each ZIP by extracting its single package folder under Foundry user data Data/systems/ or Data/modules/ as appropriate. Do not overlay old packs or install into a running world. Test in a disposable world with a separate data path first. The three modules depend only on Crichtonis 0.12.0 and never each other. No official marketplace or commercial access granted. No hosted manifest URL because the private remote has not been verified and remote publishing is not authorized.

Development validation (Node.js 24.22.3 or later supported LTS): from crichtonis/, install dev dependencies, run npm run validate and node tools/validate-v14371.mjs. Rebuild native packs with npm run build:packs and verify with npm run verify:packs. From repo root run node modules/build-module-packs.mjs --build modules/<module-id> and --verify for each supplement (set CRICHTONIS_LEVEL_MODULE to a resolvable classic-level 3.0.0 path if not installed at the repo root). Run python build_distributions.py. Never use normalize_document_ids.py on existing world data. The supplied ID ledger is an offline mapping for review.

Repository upload: only use a confirmed PRIVATE Project-Comet repository and a new development branch. Do not force-push or publish a release. Preserve existing repository history; review changes and run the acceptance checklist.
