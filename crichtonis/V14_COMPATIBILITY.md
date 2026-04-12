# Crichtonis V14 Compatibility

This package targets **Foundry VTT 14.360**.

Manifest compatibility fields are set to:
- minimum: 14
- verified: 14.360
- maximum: 14.360

Current V14-focused notes:
- Uses Application V2 / DocumentSheetV2 based sheet classes in the current code line.
- Uses `foundry.applications.apps.FilePicker.implementation` rather than the deprecated global constructor.
- Uses `DialogV2` for current choice-resolution dialogs.
- CSS is intended to remain scoped to Crichtonis sheets and themed UI rather than broad Foundry core windows.

Sheet-design inspirations reviewed:
- `kgar/foundry-vtt-tidy-5e-sheets` (MIT): useful patterns include responsive tabbed layout, grouped inventory presentation, scoped styles, and ergonomic sheet organization.
- `xaukael/ffs`: no direct code integration is documented in this package at this time.

Reference docs for future maintenance:
- https://foundryvtt.com/api/v14/
- https://foundryvtt.com/releases/14.360
- https://foundryvtt.com/article/system-development/
- https://foundryvtt.com/article/system-data-models/
- https://foundryvtt.com/article/package-management/
