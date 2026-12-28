# Crichtonis 0.12.8 — public playtest development build
Target: Foundry VTT 14.371 Stable. Compatibility is declared in the manifest for installation; native gameplay acceptance is pending. This is not a production release.

Install via the manifest URL in Foundry Setup > Game Systems > Install System. Back up user data before changing versions. Use only a new disposable world for Quench testing. Do not overlay old LevelDB directories. For manual installation, extract this flat ZIP into the crichtonis system directory, ensuring system.json is at that directory root. The three 0.12.5 supplemental modules remain independent optional installations.

This public build contains gameplay data, automation, and WM tools. It omits unpublished manuscript reference packs, original manuscripts and standalone private development records. The private source and canonical materials are unchanged.

See [Quench runbook](docs/QUENCH_DEVELOPMENT_RUNBOOK.md). Quench is optional, separate, and tests never run automatically.

## Changes in 0.12.8
- Correct neutral Item approval validation and keep partial V14 Actor/Item updates from resetting omitted fields.
- Initialize empty native combats safely; stage combatants before starting native Quench encounters. Serialize health and wound synchronization. Persist shared cover damage and explicitly remove only the designated cover record.
- Remove settings-sidebar ancestor sizing overrides. Add a WasteMaster-only graphical Quench launcher, explicit disposable-world authorization, local JSON report export and separate blocked-test diagnostics. Non-gameplay chat messages do not block fresh test-world authorization and are never deleted.
- Add regression cases for partial updates, independent extremities, cover deletion, native combat initialization and settings/launcher rendering. Independent supplements remain at their original 0.12.5 versions.

The uploaded prior native console log was used to identify defects. Offline checks do not replace a new Foundry test run. Report any remaining errors with the JSON report and console output.
