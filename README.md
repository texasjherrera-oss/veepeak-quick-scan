# Quick Scan Garage

Release 1.0.0 establishes the portable baseline for Sites version 12 (58bebe3636fd26519db2a9d469197ec83e2a83cd). The published source is in dist. There is no compile step, package install, server, or required API key. From the repository root run:

    python3 -m http.server 8000 --directory dist

Open http://localhost:8000 for desk testing. Use an HTTPS origin and a Web Bluetooth capable browser for vehicle testing. The verified hardware combination is Bluefy on iPhone, Veepeak OBDCheck BLE and a 2022 Explorer ST-Line RWD. Open live.html for vehicle data or recorder.html for simulated recording and replay.

## Release workflow

Use github.com/texasjherrera-oss/veepeak-quick-scan as the canonical source. Branch from main for each feature, run TESTING.md, submit a PR and record hardware results. Increment VERSION and add release notes before merging a release. Keep a release/vX.Y.Z branch and a ZIP of the tested revision. Roll back by deploying the previous verified release branch to staging, repeating smoke tests, then promoting it. Revert the problematic commit on main through a PR. Keep production promotion manual.

## Cloudflare staging

Create a separate Pages project, connect the repository, select the tested release branch, use no framework preset, leave the build command blank and publish dist. Use a separate HTTPS preview hostname. Recreate any required private access policy before uploading real vehicle records. Test phone permissions, export, reload and reconnect at that origin. Browser records and permissions belong to each origin. Keep the existing Sites hostname until acceptance and explicit cutover approval.

https://developers.cloudflare.com/pages/configuration/build-configuration/
