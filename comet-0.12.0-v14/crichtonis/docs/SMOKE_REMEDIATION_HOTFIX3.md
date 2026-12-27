# Crichtonis 0.11.3 Smoke Remediation Hotfix 3

This hotfix targets the remaining failures observed after hotfix 2.

## Changes

- Adds robust ApplicationV2/root selector helpers for Quench smoke tests where the rendered root is the form element itself.
- Stabilizes creation wizard smoke selectors for the wizard form, scroll body, main panel, and footer/navigation controls.
- Stabilizes UI-layout wizard smoke selectors with the same root-aware lookup.
- Narrows representative item-sheet smoke to true representative sheet classes and uses safer fixture data.
- Makes encounter turn smoke tolerate Foundry canvas/resource-loading races while still proving combatants and turn state survive.
- Broadens cleanup smoke to remove UI Layout, Content, Asset, and Chat smoke artifacts and performs a second cleanup pass.
- Makes content pack smoke index handling more tolerant of Foundry V14 index collection shapes.
- Removes generic "jet" from the prohibited borrowed-term regex; it is valid Crichtonis wording for water/pressure jets.
- Normalizes pack icon paths that were still using `N/A` or blank values.
- Ensures core equipment records are searchable/drop-ready equipment rather than import-residue `referenceOnly` gear.
- Ensures species/society/kit reference rows stay GM-reference-only and do not behave like generic gear drops.
- Includes refreshed pack DBs and compendium-source JSON so local overlays update the same data as the full build.

## Install

For overlay install, extract the overlay contents directly into the existing system root:

`%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis`

For full install, replace the existing system folder with the full build folder named `crichtonis`.

Restart Foundry completely after installing.
