# VSGH Website 2.1 candidate

Start with the [2.1 release index](docs/v2.1/README.md), [owner guide](docs/v2.1/OWNER-GUIDE.md) and [release decision](docs/v2.1/RELEASE-DECISION.md). The production domain remains on the approved snapshot. Run `npm run verify:v21` after installing dependencies and Playwright Chromium in a clean checkout without local environment files. See [verification prerequisites](docs/v2.1/ACCEPTANCE.md) for the separate snapshot and source checks.

The Next.js application serves the VSGH corporate website, networking and IT division, staff CMS and private customer portal. PostgreSQL stores editorial revisions, media, identities, enquiries and customer records.

## Local setup

Use Node 24, npm, Python 3 and PostgreSQL. Docker Compose can supply a local database. Copy `.env.example` to `.env.local`, set VSGH_ENV to local, choose a local database password, and set DATABASE_URL to the matching local database on port 55432. Keep local configuration private. Export the configuration for CLI scripts in your shell.

```sh
nvm use
npm ci
set -a
. ./.env.local
set +a
docker compose --env-file .env.local up -d db
npm run cms:migrate
npm run cms:seed
npm run cms:seed -- --apply --local-fixture
npm run dev
```

Open the homepage at http://localhost:3000 and the staff entrance at http://localhost:3000/admin. The fixture switch publishes proposed copy for isolated local review and requires a loopback database ending in `_v2`. Omit it in shared environments. Configure an approved OIDC provider before signing into the CMS. Keep PORTAL_ENABLED false until customer operations have owner approval.

## Additional checks and historical 2.0 references

Use `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test` and `npm run build`. Supply a separately migrated loopback VSGH_TEST_DATABASE_URL ending in `_test` to run the database tests. Use the browser configuration in the CI workflow for desktop, mobile and accessibility. Pre-release testing uses a sandbox recipient and independent databases.

- [Implementation and work packages](docs/implementation/VSGH-WEB-V2-IMPLEMENTATION-REPORT.md)
- [Staff access and editorial workflow](docs/cms-v2/EDITOR-GUIDE.md)
- [System and data architecture](docs/cms-v2/ARCHITECTURE.md)
- [Recovery and security operations](docs/cms-v2/SECURITY-AND-OPERATIONS.md)
- [Migration and rollback](docs/cms-v2/MIGRATION-RUNBOOK.md)
- [Acceptance evidence](docs/qa/VSGH-WEB-V2-ACCEPTANCE-MATRIX.md)
- [Release decision](docs/qa/VSGH-WEB-V2-RELEASE-READINESS.md)
