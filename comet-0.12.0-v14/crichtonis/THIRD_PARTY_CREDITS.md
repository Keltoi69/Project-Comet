# Third-Party Credits and Compatibility Notes

## DFreds Lib: UI Extender
Crichtonis includes optional compatibility hooks for the `lib-ui-extender` module based on its documented public hooks and API for registering HUD buttons and scene controls.
Documentation referenced: https://www.dfreds-modules.com/developers/lib-ui-extender/

## FoundryVTT Chat Commander
Crichtonis does not embed or copy code from FoundryVTT Chat Commander. That project is licensed under GNU GPL v3.0 or later. Instead, Crichtonis implements a small set of native system slash commands for common actions.
Project license reference: https://gitlab.com/woodentavern/foundryvtt-chat-command-lib/-/blob/master/LICENSE


## Optional Theme Integrations

- **libThemer** by mouse0270: optional runtime theme registration support.
- **lib - ColorSettings** by ardittristan: optional color picker support for theme settings.
- **Google Fonts** are only loaded when explicitly enabled through Crichtonis client settings.
