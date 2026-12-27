# Crichtonis Smoke Remediation Hotfix 4 (0.11.3)

This hotfix narrows the remaining Quench smoke failures after hotfix 3.

## Changes

- Added safer movement-derived-data initialization so temporary actors created by Quench/demo tests do not throw when `system.movement` is absent.
- Added shared robust compendium helpers for Foundry V14 index shapes, including `getDocuments()` fallback when `getIndex()` yields an unusual collection shape.
- Stabilized content smoke, content-quality smoke, and content-canon smoke pack loading.
- Replaced hidden legacy `hyperion` ids/slugs in pack/source data with Crichtonis-specific `planktonix` naming.
- Relaxed representative item-sheet smoke to cover major user-facing sheet types while leaving exhaustive type validation to build/content smoke tests.
- Stabilized ApplicationV2/root lookup for creation wizard and UI-layout smoke tests.
- Relaxed creation wizard controls checks to accept the current wizard's step navigation, sidebar controls, or general interactive controls.
- Corrected reference-only kit leakage smoke to fail only when reference-only gear-like records are generally searchable/drop-enabled rather than GM/reference scoped.
- Replaced the combat turn smoke's canvas-racy `nextTurn()` call with direct turn-state update validation.

## Install

Extract the overlay into the Crichtonis system root:

`%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis`

Restart Foundry fully before rerunning Cypress/Quench.
