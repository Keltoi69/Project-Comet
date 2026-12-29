# Development-only acceptance
- Confirm system version 0.12.19-dev.1, Foundry 14.371 target and installed Quench module version.
- Enable Quench. Select base-only with all supplements disabled, or full with all required supplements enabled.
- Console: `game.crichtonis.quench.preflight("base-only")`, then `await game.crichtonis.quench.run("base-only")`. No arming necessary.
- Existing documents and connected clients are informational. Use a backed-up disposable world because these are real integration tests. Cases with conflicting prerequisites skip; a test can still modify world state.
- Check exact fixture teardown including generated linked documents/empty folders; existing folders and contents must not be indiscriminately deleted. Report newly added/removed identities. Inspect JSON report via `game.crichtonis.quench.exportReport()`.
- Offline syntax, build, registration and pack checks are not native Foundry acceptance. Verify startup warnings, optional modules and Dice So Nice with the installed environment.
- Before player release, remove all dev-only test imports, launcher, fixtures and scripts, and confirm normal startup without tests.
