# Regression testing

From the root run node --test tests/*.mjs with Node 22. Tests cover Bluetooth setup, disconnects, command handling and emissions response decoding. Run before every release.

On staging use a parked vehicle with ignition on. Select Veepeak once. Confirm four readings, switch all graph views, change units and appearance, request codes, readiness and freeze frame, then export CSV and report using share/save and copy on iPhone. Check that intentional disconnect stops polling and an unexpected drop can recover. Reload and inspect prior readings. Test the recorder demo separately including replay. Record actual browser, adapter, vehicle and outcomes in the release notes. A simulated fault tests the populated snapshot path without inducing a vehicle fault.

Verify an unsupported browser can still open the diagnostic workspace. Repeat Bluetooth and export checks independently for each claimed platform.
