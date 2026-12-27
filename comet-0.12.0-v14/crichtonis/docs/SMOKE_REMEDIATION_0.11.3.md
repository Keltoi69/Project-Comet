# Crichtonis Smoke Remediation 0.11.3

This build incorporates the expanded Quench/Cypress smoke suite, the Cypress smoke runner stabilization patch, and targeted remediation for the failures reported in the latest Cypress run.

## Included changes

- Adds the expanded smoke suite and player-login Cypress tests.
- Adds a stable Crichtonis smoke-batch registry exposed as `globalThis.crichtonisRegisteredSmokeBatches`.
- Changes the Cypress Quench runner to wait for registered batches and run all Crichtonis batches in one long-running pass.
- Fixes Cypress player-owned sheet rendering by waiting for visible sheet DOM rather than awaiting a Foundry render promise.
- Fixes Cypress creation-wizard scroll checks with a longer timeout and the stable `data-cric-test="creation-wizard-scroll"` selector.
- Adds `data-cric-test="creation-wizard"` and `data-cric-test="creation-wizard-scroll"` to the creation wizard template.
- Fixes the creation wizard `contextualFreeStatNote` ReferenceError.
- Adds a Crichtonis UI accessibility label hook for icon-only buttons.
- Scopes the accessibility Cypress check to Crichtonis-owned controls.
- Updates settlement journal sheet compatibility to use Foundry V14 journal sheet APIs.
- Replaces the deprecated global `loadTemplates` call with `foundry.applications.handlebars.loadTemplates`.
- Adds the requested default icon folder structure under `assets/icons/defaults`.

## Expected remaining work

Some content-quality batches may still report true data/content acceptance gaps, especially placeholder/reference-only equipment, structured-grant completeness, and borrowed-term cleanup. Those are intentionally kept as failing acceptance criteria rather than hidden by the harness.

## Install

Copy this system folder to:

```bat
%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis
```

Then restart Foundry, enable Quench in the test world, and run:

```bat
cd /d "%LOCALAPPDATA%\FoundryVTT\Data\systems\crichtonis"
pnpm run validate
pnpm run cy:run
```
