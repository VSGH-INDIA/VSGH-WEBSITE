# Legacy source tools

V1 source tooling is isolated here for read-only exports and source investigation during the rollback window. The active website has its own identity provider, PostgreSQL content store and publishing workflow. The complete, reproducible V1 application and original test suite remain available at commit `7097aad1852e788b0942d37745c8d63eeb5d3f34`. Use that checkout and its lockfile when an exact V1 Studio environment is required.

For a read-only export, install the dependencies in this directory, sign into the owner-approved Sanity account and use the export procedure in the V2 migration runbook. Keep exports outside the checkout.
