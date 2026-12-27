# Complete Smoke Suite Matrix

| Batch / spec | Tool | Coverage |
|---|---|---|
| crichtonis.smoke | Quench + Cypress | System boot, `game.crichtonis`, services, character/NPC actor creation |
| crichtonis.build | Quench + Cypress | V14 manifest, no `manifestPlusVersion`, actor/item document types, ammo type, sheet/services, templates, biography/notes |
| crichtonis.content | Quench + Cypress | All expected packs exist, index, and load at least one document; reference packs accessible |
| crichtonis.contentQuality | Quench + Cypress | Feat categories, gem records, gem slotting targets, placeholder-free core equipment, structured grants, core rules reference topics, requested icon folders |
| crichtonis.sheets | Quench + Cypress | Actor sheets, NPC sheet, companion/vehicle sheets, representative item sheets, embedded item sheets, vendor NPC sheet |
| crichtonis.creation | Quench + Cypress | Character initialization, wizard render, scroll/control selectors, finalized/reopen path |
| crichtonis.mechanics | Quench + Cypress | Combat/services, movement, corruption, conditions, barter, gem socket manager, languages, controlled assets, vehicle actions, modifiers, wounds |
| crichtonis.uiLayout | Quench + Cypress | Foundry shell, stable sheet shell, NPC WM-focused UI, wizard scroll, item controls, flip terminology |
| crichtonis.regression | Quench + Cypress | Previous setup fixes: data ready, settlement vendor menu, V14 journal API, wizard render path, core partial templates |
| crichtonis-ui-smoke.cy.js | Cypress | Browser UI shell, character sheet, creation wizard, scroll, item sheets, flip text, WM controls, creation guide text |

This matrix reflects the smoke categories recommended for the current Foundry build review: static validators, Quench API/integration checks, content/compendium coverage, sheet rendering, creation wizard, mechanics/services, browser UI, and regression protection.
