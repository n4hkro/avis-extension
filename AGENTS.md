# Release scope

The user explicitly stopped Firefox builds and packaging on 2026-12-08.
From 2.2.19 onward, build, test in a native browser, and package Chrome MV3 only.
Do not build or package Firefox. Historical audit reports and old Firefox ZIPs
are retained as evidence, not instructions for future releases.

Use `npm run verify` for TypeScript, lint, tests, Chrome build and Chromium checks.
Use `python scripts/package-release.py` to package the Chrome production output.
Keep private captures, documents and credentials out of release packages.
