# Public website release, 18 December 2026

> Historical 2.0 record. Keep the approved snapshot protected. Use the [2.1 release index](v2.1/README.md) for current activation, permissions, verification and recovery instructions.

The approved public release uses the original corporate pages, nine enquiry-only services and six industry pages. The India and Europe addresses are the business correspondence channels. Staff access and online intake are closed.

The sensitive server setting `VSGH_PUBLIC_RELEASE_20261218` selects this snapshot explicitly, even while database and sign-in configuration is staged. It contains the base64-encoded, normalized public partner profile and its approved WebP derivative. The server checks its SHA-256 digest. Keep the setting, the source export and all private migration data outside Git. An unavailable database never activates the snapshot.

Run `npm run verify:live` for read-only checks against the live site after promotion. Run `node scripts/verify-public-release.mjs` only on the local production build at `http://127.0.0.1:4271`. The local script checks published routes, internal destinations, canonical URLs, the logo, service labels, unavailable routes and rejection of an empty intake request.

Before switching to the CMS, reconcile the latest export against durable production storage, verify backups and restore, configure staff identity and roles, and verify enquiry storage, delivery, abuse controls and privacy content. Test the database-backed deployment with the release setting absent on an isolated staging target first. Remove the release setting for a staged production build only when ready for that cutover. Keep the verified public deployment available for rollback.
