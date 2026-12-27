# Crichtonis 0.11.3 Startup Menu and Wizard Hotfix

This hotfix addresses the Foundry V14 startup blocker where `game.settings.registerMenu` rejected the settlement vendor settings menu because the menu type was not an ApplicationV2/FormApplication subclass.

It also makes the creation wizard tolerant of actors whose system document class has not fully initialized by guarding optional calls to `actor.getBuildWarnings`. The primary fix remains the settings menu startup correction, because the init error prevented normal Crichtonis document/service registration.

Files changed:

- `module/services/settlement-vendor-service.mjs`
- `module/sheets/creation-wizard.mjs`
