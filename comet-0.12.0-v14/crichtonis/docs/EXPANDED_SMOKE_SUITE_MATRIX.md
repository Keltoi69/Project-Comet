# Expanded Crichtonis Smoke Suite Matrix

## Quench batches

- `crichtonis.smoke`: core boot, services, basic actor creation.
- `crichtonis.build`: V14 manifest, document types, templates, sheet/service registration.
- `crichtonis.content`: pack existence, indexing, document loadability.
- `crichtonis.contentQuality`: feat categories, gem slot targets, reference pack roles.
- `crichtonis.contentCanon`: borrowed-term checks, language/condition/adversary canonical data.
- `crichtonis.sheets`: actor and item sheet rendering.
- `crichtonis.creation`: creation wizard open/render/finalization basics.
- `crichtonis.creationMatrix`: representative creation paths and source records.
- `crichtonis.mechanics`: movement, corruption, conditions, barter, gems, languages, helpers.
- `crichtonis.effects`: ActiveEffect and condition item lifecycle.
- `crichtonis.encounter`: scene token setup, combat creation, combat turn advancement.
- `crichtonis.scene`: scene, token, controlled asset, vehicle helper availability.
- `crichtonis.dragdrop`: API-level drag/drop surrogate item embedding.
- `crichtonis.permissions`: GM/player existence, player ownership setup, menu validity.
- `crichtonis.settings`: setting registration, default readability, menu validity, hints.
- `crichtonis.assets`: default icon root, requested folders, fallback icons.
- `crichtonis.chat`: flip chat card, terminology, language-tagged message.
- `crichtonis.uiLayout`: Foundry shell, sheet layout, wizard layout, terminology.
- `crichtonis.cleanup`: smoke-document deletion and idempotency.
- `crichtonis.deprecations`: Crichtonis-owned V14 deprecation budget.
- `crichtonis.migrations`: migration discoverability and legacy-shaped data loading.
- `crichtonis.regression`: specific prior regression checks.

## Cypress specs

- `crichtonis-quench-smoke.cy.js`: logs in as GM and runs all Quench batches.
- `crichtonis-ui-smoke.cy.js`: browser UI smoke checks.
- `crichtonis-permissions-smoke.cy.js`: logs in as GM, resolves `agenttest`, switches to player session, checks player owned actor access.
- `crichtonis-responsive-accessibility-smoke.cy.js`: responsive viewport and basic control labeling/deprecation capture.

## Test user requirements

- GM user id: `BTwoc2DBN9Pkk2hA`.
- GM password: blank.
- Player username: `agenttest`.
- Player password: blank.

The player test requires a Foundry user named exactly `agenttest` in the test world.
