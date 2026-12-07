# Architecture

dist is both source and deployable output. index.html and app.js manage diagnostic cases, preferences and vehicle entry. diagnostics.js contains the curated guidance catalog. assistant.js handles optional browser-assisted explanations. Vehicle identity decoding uses a network request to NHTSA.

live.html and live.js own the scan lifecycle, visualizations, local history and exports. elm.js opens the Bluetooth chooser from a user gesture, binds notify/write characteristics, restricts commands and serializes replies through the adapter prompt. Live polls and diagnostic requests share one connection. codes.js, readiness.js, signals.js and freeze.js parse vehicle replies. Preserve unavailable values and timestamps throughout recording and export.

recorder.html is a standalone simulated recorder with replay. Use test fixtures rather than vehicle commands when developing output screens. The hosting manifest identifies the existing Sites deployment. Other hosts only require dist.
