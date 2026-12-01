# Policy fixtures — not deployment sources

Production uses root `firestore.rules`, selected by `firebase.json`. Its content must equal the reviewed copy `release/firestore.server-projections-only.rules`; the production-specific test checks this wiring.

- `live-legacy-20261019.rules`: exact captured historical deployment. Eight expected-failure security cases reproduce unresolved cross-user access; successful characterization does not mean release readiness.
- `historical-canonical-client.rules`: previous 400-line local policy. Historical compatibility tests intentionally use this file, not the current production boundary. Do not deploy it as a shortcut.
- `proposed-server-only-legacy.rules`: early, unselected candidate preserving station and own welfare reads. The final production source closes these direct reads too.

Only `production-server-projections.test.js` is the current Firestore production-policy contract. Storage policy tests remain separate.
