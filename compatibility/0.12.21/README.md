# 0.12.21 appearance code overlay (0.12.20-dev.1 baseline)

Apply from the system root of the exact published 0.12.20-dev.1 base with `git apply --check` followed by `git apply` using the patch in this directory. Run `node tools/validate-quench-registration.mjs` to regenerate the test inventory. This code-only overlay does not change the version or installation manifest. Native Foundry acceptance pending; the 12 new tests cover themes and board visuals in the appearance-only plan.

No supplement records, private source files, assets, or logs are included. See the patch's docs/APPEARANCE_QUENCH_01221.md for the acceptance instructions and results.
