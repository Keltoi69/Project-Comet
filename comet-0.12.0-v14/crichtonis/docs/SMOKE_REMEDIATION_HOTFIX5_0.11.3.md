# Crichtonis Smoke Remediation Hotfix 5 (0.11.3)

This hotfix targets the remaining Quench smoke failures observed after hotfix 4.

## Included changes

- Hardened `loadPackDocuments` for Foundry V14 compendium index and document collection shapes.
- Improved smoke failure console output so the useful error message is printed as plain text, not only as a collapsed object.
- Guarded movement derived-data application for temporary/partial actors created by Quench demo tests or external test fixtures.
- Stabilized creation wizard Quench checks by waiting for ApplicationV2 render promises and accepting the shipped template selectors as a fallback when ApplicationV2 DOM wrappers obscure the form root.
- Stabilized UI layout and regression wizard render checks using `applicationRoot` and template selector fallback.
- Reworked representative item-sheet smoke to create items from real compendium source documents where available, instead of overly minimal generic fixtures for every item type.
- Made combat tracker smoke avoid canvas scene-switch races by using direct combatant state updates for the turn-advance assertion.
- Bundled refreshed pack DB and compendium-source files so local content data is updated alongside the smoke harness.

## Install

Extract this overlay directly into the system root:

`%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis`

Restart Foundry completely after extraction.

## Retest

```bat
cd /d "%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis"
pnpm run validate
pnpm exec cypress run --spec cypress/e2e/crichtonis-quench-smoke.cy.js
pnpm run cy:run
```
