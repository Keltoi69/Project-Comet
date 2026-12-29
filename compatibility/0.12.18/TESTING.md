# Crichtonis 0.12.18 — merchant calendar and optional modules
Foundry target: 14.371. No third-party module is required or bundled.

## Native calendar
- Configure Settings → Crichtonis → Merchant calendar popup at login (per-client, off by default). Click the date above chat anytime. The small window shows the current month, current day, ledger shorthand, weekday and time. Only the active WasteMaster sees the manage action.
- 25 hours per day (90,000 seconds), 60 minutes/hour and 60 seconds/minute; 341 days/year. 24:59 is the last display minute, not midnight. Exact source durations in hours remain hours: D65-M14 is still 24 actual hours, D178 is unchanged.
- In a legacy 0.12.17 world with a recorded or explicitly stored 24h calendar, open Merchant Calendar → Set ledger date and customs, check Adopt 25-hour days, confirm without changing date/time. This is a one-way, prospective transition preserving the exact displayed date, world time, previous receipt IDs and historical dates. Reconcile incomplete receipts first. New worlds default to 25h. Back up before upgrade; if the old default was never saved and there are no historical calendar receipts, verify and set the starting date yourself.
- Passage, upkeep, qualifying rest, effect expiry and fuel still use the same native world-time counter and active-WM transaction path. Do not run both timekeepers simultaneously, rewind a campaign to replay consumption, or infer that external passage confirms rest. External day crossings warn the active WM; they never consume stock automatically.
- WM API: game.crichtonis.calendar.current(), .popup(), .open(), .compatibility(). .advance() remains WM-only and requires a reason.

## Simple Calendar Reborn
Install https://foundryvtt.com/packages/foundryvtt-simple-calendar-reborn and enable only Reborn (not legacy Simple Calendar alongside it). Create a separate custom calendar in the module settings, not an overwrite of existing notes:
1. Set 25 hours/day, 60 minutes/hour, 60 seconds/minute. Use no leap years and 12 ordinary months. Use the same names, exact day counts and week labels shown in the native Merchant Calendar date configuration; each leap-year day count should equal its ordinary count. Set Wun-Struk to start on the first weekday if available so the weekly cycle resets annually.
2. Match the AS date and clock on both displays using a disposable world. Reborn's epoch/offset configuration must align with the current native world-time counter, not just the date text; use the module's own configuration and test a one-minute passage before committing. Use Shared/Mixed or preferably Third Party Module (world-time follower) integration after alignment; stop any independent automatic real-time clock. Do not change the system world time merely to match a mislabeled calendar.
3. With 25 hours active, compare 24:59 and next midnight, tally changes and the year boundary. Comet keeps its own ledger glyphs and Klef/Naught dual-year notation; they need not appear in Reborn.
4. Open the optional native window and expand Optional modules. It reads the public SimpleCalendar API: time constants, month lengths, week labels, current date/time, and available leap/weekday/clock diagnostics. matched is a point-in-time result, not proof of synchronization. Missing/incompatible API is nonblocking. The Open Simple Calendar button uses the module's documented compact-window API when present. No settings, notes, epoch, permissions or world time are written through that API by Comet.
5. Use Comet's Manage time and rest for confirmed upkeep/effects, even if Reborn is open. Third-party direct time advances update the same time counter and timers but do not create retroactive upkeep; review missed days separately.

## socketlib and libWrapper
- Install only if desired: https://foundryvtt.com/packages/socketlib and https://foundryvtt.com/packages/lib-wrapper. The system declares optional recommendations. No system swaps globals, wraps core methods or registers a privileged RPC. Active-WM and owner checks remain authoritative; Foundry native document updates and hooks still synchronize clients. This avoids two parallel socket paths and wrapper-order conflicts. No requirement to use socketlib to perform stock transfers or to use libWrapper to replace native extension points.
- In the native test world run module disabled, individually enabled, and combined with Reborn and Dice So Nice. Inspect console for module errors; on a separate multi-client world test active-WM failover, no double mutation, ownership and unauthorized actions. No new remote mutation endpoint exists.
- DSN still visualizes already settled coin outcomes; do not substitute random rendered faces for the actual heads/tails results.

## Sources and limits
- Reborn: https://github.com/Fireblight-Studios/foundryvtt-simple-calendar
- Shared calendar API reference: https://simplecalendar.info/docs/developing-with-sc/api/namespaces/SimpleCalendar.api/
- World-time integration modes: https://simplecalendar.info/docs/calendar-configuration/general-settings/
- socketlib: https://github.com/farling42/foundryvtt-socketlib
- libWrapper system guidance: https://github.com/ruipin/fvtt-lib-wrapper/blob/master/SYSTEMS.md
Reborn, socketlib and libWrapper package listings advertise Foundry 14 verification. This does not certify their behavior in Crichtonis. Native validation on 14.371 is still required.
