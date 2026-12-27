# Crichtonis Smoke Runner Harness Patch Notes

This overlay patches the Cypress harness only. It does not change Crichtonis system source code or Quench smoke batch definitions.

## Fixes included

1. Extends the Cypress `cy.then()` timeout around Quench batch runs.
   - The prior runner waited internally for up to 120 seconds, but Cypress's own `cy.then()` command still timed out after 15 seconds.
   - The Quench batch runner now gives each batch up to 180 seconds.

2. Patches Foundry document factory calls inside the Cypress browser window.
   - Cypress object literals come from the Cypress runner JavaScript realm.
   - Foundry V14 DataModel validation expects native objects from the Foundry app window realm.
   - The support helper now converts Actor/Item/Scene/Combat/ChatMessage create data through the Foundry window before passing it to Foundry.
   - This addresses errors such as `CrichtonisActor must be constructed with a DataModel or Object` and `CrichtonisItem must be constructed with a DataModel or Object` in Cypress-only tests.

3. Ignores narrowly scoped known Foundry/Quench harness exceptions that are not Crichtonis assertion failures:
   - QuenchResults missing UI element querySelector race.
   - Foundry canvas TokenRuler/GridLayer highlight race during scene smoke.
   - Foundry chat notification hidden-property race during chat smoke.

## Still expected to fail until system/content fixes are applied

The patch does not fix real Crichtonis build issues already detected by the suite, including:

- creation wizard render failure: `contextualFreeStatNote is not defined`
- content pack index/document loading failures
- gem/slot content normalization gaps
- placeholder equipment text
- missing requested icon folder structure
- borrowed/prohibited equipment terms
- NPC/adversary sheet layout expectations
- reference-only kit/drop behavior
- combat turn advance race or hook failure
- missing chat-language-service import paths
