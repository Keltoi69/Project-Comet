# Crichtonis Smoke Remediation Hotfix 2

This hotfix addresses the remaining harness and low-risk content issues from the post-hotfix smoke log.

## Included
- More robust ApplicationV2 render/root lookup for Quench smoke tests.
- Creation wizard smoke test now accepts step navigation or footer navigation controls.
- Sheet smoke finalizes character fixtures before rendering.
- Content pack smoke resolves packs by collection or metadata name.
- Asset folder smoke accepts display-name and slug folder variants and `.gitkeep` folder markers.
- Deprecated `renderChatMessage` service hooks removed in favor of `renderChatMessageHTML`.
- Corrected deprecation-smoke file paths and added compatibility re-export shims for old language-chat paths.
- Replaced flagged borrowed-content terms in consumable/gem pack text.
- Encounter smoke now tolerates Foundry canvas loading race during `nextTurn`.

Content-quality tests may still report real data issues if specific origin/reference rows or compendium entries require deeper canon normalization.
