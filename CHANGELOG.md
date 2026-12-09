# Change history

## 1.0.0 — December 2026

Portable baseline of published Sites revision 12. Read-only emissions codes, readiness and freeze frame 0, English and Spanish guided diagnosis, light/dark presentation and simulated recorder/replay.

Earlier published milestones included initial multi-signal recording, startup retries and scan report export (v6), active-session Bluetooth recovery (v7), iPhone share/copy exports (v8–9), trend statistics (v10), and selectable trend, dial and bar views (v11).

## Unreleased — electrical preview

Optional adapter and ECU voltage polling, source-specific live indicators, graphs, recent average and timestamped exports. Saved freeze-frame codes link to the diagnostic guide. Roadmap items beyond these features await hardware validation. Production remains at 1.0.0.

### 1.1.0-beta.1 build 14

Vehicle test site: https://quick-scan-garage-test.utexas.chatgpt.site/live.html
Adds version identification, the 100 most recent raw electrical replies and distinct reading statuses. Monitoring is opt-in. Production remains 1.0.0 / Sites revision 12.

### 1.1.0-beta.2 build 15

Electrical reports include first and last voltage sample times per phase, RPM range and mean module-minus-adapter voltage for paired polling cycles. Repeated phases form separate report sections. Build 14 vehicle feedback confirmed both voltage sources and electrical export with Bluefy and Veepeak on an Explorer.

### 1.1.0-beta.3 build 16

English and Spanish guided checks for low and high system voltage (P0562 and P0563). Hardware testing of Build 15 phase reporting is still pending.

### 1.1.0-beta.4 build 17

Electrical exports compare each load and recovery phase with the latest recorded baseline in its session. Recovery also shows the change from the immediately preceding recorded load phase.
Build 18 adds an isolated bilingual offline BMS snapshot review with a labeled simulated example. No new Bluetooth commands.

### Build 19 — starting observation

Electrical reports include the lowest observed voltage, its timestamp and longest sample interval per voltage source during a tagged start. Interrupted scans clear the live voltage indicators. Explorer validation pending.
