# ADR-0071: Server projections own operational data access

Status: Accepted — owner approved; production policy published and independently matched to the reviewed source on 2026-10-19.

The deployed legacy policy admitted any authenticated account to other users' records, so preserving old direct-database clients would retain a security boundary that conflicts with the approved user/repairer/institution scopes. Route operational and private records through the existing authenticated server APIs, allowing only an active, time-valid institution operator to directly get their own membership and its tenant for console discovery; all client writes, lists and other data reads are denied. Accept legacy direct-client incompatibility instead of guessing ownership mappings, keep the old policy only as a labelled historical fixture, and make the minimal reviewed policy the default deployment source.

Production release `projects/soo-ri/releases/cloud.firestore` now points to ruleset `95c645b2-6bf5-409e-b722-44d8003fba40`. Its3074byte source exactly matches the reviewed local policy (SHA256 `e4d25924e8cb844af45a670b921744703a4bbc74b835ef96afb0408b086c5eda`). Original records and IAM were not changed. Historical impact investigation and physical-device verification remain separate work. [Deployment evidence](../evidence/EVD-20261019-017-approved-firebase-security-configuration.json).
