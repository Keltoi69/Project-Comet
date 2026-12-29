# Crichtonis 0.12.18 compatibility overlay (code only)
This is a reviewed patch for the separately distributed private 0.12.17-dev.1 system source. The public development branch contains an older baseline. Do not apply this overlay to that baseline or treat the branch as an installable 0.12.18 build.
 
From a clean copy of the private 0.12.17 crichtonis directory (outside Foundry, not a running world), use git apply --check and then git apply with the enclosed patch. It includes calendar arithmetic and legacy migration, popup UI, optional module detection/launcher, manifest recommendations, and regression changes. Apply only to the matching private baseline; use the separately distributed full private kit for updated pack guides and accepted rule notes. The patch does not contain or replace unpublished source content, manuscripts, packs, art, test maps or supplements.
 
See TESTING.md for interoperability setup. Offline validators passed on the full private build: 32 consolidated Quench batches, 246 cases, 42 pure passed, 204 native/read not run. Native validation pending.
