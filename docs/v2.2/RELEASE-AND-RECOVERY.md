# Release and recovery · no promotion

## Owner approval and publication scope

The owner confirmed personal review of the Website 2.2 walkthrough and formally approved development, GitHub publication and release subject to the deployment checks below. The approval covers the Mac demonstration and does not establish separate employee observations, real identity enrollment, mailbox delivery or production recovery. No subscription purchase or plan change was authorized.

The reviewed web build was `93c5effe4fb458e5ac01bd1dab0efc7651b3a417`. Through `6e1d0fd6512cd5c8e5aff5939faccd8512c3b44a` the changes were PostgreSQL integration tests, a fictional local mail recovery fixture, documentation and demonstration images. No application runtime, migration, dependency, build or deployment settings changed in that interval. This release record follows that source on the development branch.

Keep the pull request unmerged until the deployment gates pass. Confirm the live alias, preserve a compatible recovery target and hold automatic domain assignment before staging the exact merged revision. Check the production build and data in isolation, then promote only that verified deployment. Keep private inputs and rehearsal receipts outside the public repository.

## Publication checks

The release pass after owner approval updates the development dependency lockfile for Axios and minimatch advisories. An unprovisioned Vercel preview previously failed during page rendering. It now returns a private, non-indexable 503 for missing staging configuration and closes workspace and demo entry points. A 503 is a staging blocker. The preview must have its own durable storage before integrated acceptance.

A read-only recovery comparison used the immutable Vercel deployment below and the live domain. All 51 canonical pages matched on visible text and links. The nine enquiry-only service labels, partner WebP bytes and closed staff and portal paths were checked. This verifies the retained deployment as a recovery target. No alias was switched and the comparison does not demonstrate rebuilding the original projection or restoring production data.

## Historical reference points

The public alias vsghindia.com reported READY on Vercel deployment `dpl_3dMSAafD3Sjy5H9ePgA1Fwuj8VdN`, source `b598fe80fd90573fac076ecf600249b8b473039c`. Read-only checks on 29 December 2026 verified all 51 canonical pages, closed admin and portal and no enquiry form. Preserve the deployment and VSGH_PUBLIC_RELEASE_20261218. Any nonempty value including false selects that snapshot. Omit the variable entirely on a separate CMS candidate. The authorized historic source reconciled one published partner and one asset, zero drafts. A fresh exact pinned snapshot test was not run because the original protected projection file was unavailable. Regenerating a derivative from the source did not reproduce the pin. Never change the pin to accommodate it.

The running 2.2 Mac instance is separate from 2.1. The web build uses 93c5eff. The later test and fictional drill commits do not change that web bundle. Run the [local commands](README.md) only on a Mac. Use the reviewed source revision for hosting. Never copy the local environment, .next output across architectures, captured files or test issuer to production.

## Reproducible target

1. On an approved Linux host use Node 24, npm, Python 3, a supported TLS reverse proxy, independent PostgreSQL with persistent storage, UTC time sync and dedicated service users. Set up a staging origin outside vsghindia.com and an entirely separate production host and database. Allocate connection capacity for four connections per web or worker instance plus maintenance. Approved originals and derivatives live in PostgreSQL. The Next image cache is disposable. Use off-host encrypted archives and separate key escrow.
2. Unpack the private source in a new versioned directory. Use the locked package and build configuration, src, public, scripts/cms, scripts/monitor.mjs and deploy. Omit scripts/demo and scripts/verification. Run `VSGH_ENV=staging node deploy/prepare.mjs` or the corresponding production build on the target architecture. Keep server credentials out of builds. Supply the public challenge key at build time when used. The script installs dependencies, builds standalone output and copies public and static assets. Retain the previous release separately.
3. Use [the variable index](../../.env.example) and [base configuration](../v2.1/OPERATIONS.md). Keep private systemd files under /etc/vsgh with restricted permissions. Web needs VSGH_ENV, DATABASE_URL, AUTH_URL, AUTH_SECRET, OIDC settings, VSGH_WORKSPACES, Graph settings, mail readiness, portal, intake and challenge switches. Worker needs its own DB user, matching origin and environment, worker and sender configuration. Migration needs its own DB role and CMS_WRITE_TARGET. Backup needs read access, DATABASE_URL and an independent 64-hex-character BACKUP_KEY. Monitor needs VSGH_ENV, CRON_SECRET and approved MONITOR_WEBHOOK. Never set LOCAL_CAPTURE, synthetic, demo, VERCEL or test credentials on this host. The optional Upstash pair must both be supplied or both omitted. PostgreSQL rate limiting is available. Recheck analytics policy before enabling any hosted tracking.
4. For staging set STAGING_ORIGIN equal to AUTH_URL, STAGING_RECIPIENT to the approved controlled address and STAGING_ACCESS_TOKEN to a protected random value of at least 32 characters. The staging Caddyfile requires X-VSGH-Stage from the authorized gateway. Use a gateway that injects it after operator authentication. Configure the signed mail webhook path separately. Do not put the gateway key in a browser URL. Set VSGH_HOST on Caddy and TRUSTED_CLIENT_IP_HEADER=x-vsgh-client-ip on Node. Block direct access to Node port 3000. Validate TLS, proxy host, forwarded address replacement, secure cookies, callback exactness, CSP, noindex and no-store before inviting staff.
5. Create /srv/vsgh/candidate and /srv/vsgh/current as versioned symlinks. Grant the web user write permission only to its runtime cache. Install the supplied systemd units and reload the manager. For a new candidate use the migration service with a confirmed target, then run the data checks below. Only after approval swap current atomically and start vsgh-web and vsgh-worker. Enable the monitor and backup timers after configuring their independent credentials and storage. Run `npm run verify:staging` and exercise the actual identities, five mailboxes, seven addresses and all operator journeys. The private staging header must be rejected if absent. Keep INTAKE_ENABLED off until the controlled staging test is ready.
6. The Mac clean target installed locked dependencies from a private source archive, built standalone, applied both migrations twice, invoked the held worker, served home and logins and returned 404 for missing identity signup and demo and 403 for unauthenticated files. This exercised the Node process locally. The Linux units, Caddy TLS, cloud backups and independent alert delivery require the approved host. The staging host, recovery owner and release window are unassigned.

## Data and recovery procedure

The target confirmation is the environment, a colon and the first 16 hex characters of SHA-256 over URL.host plus URL.pathname. Compare to the operator's independent destination inventory. Migrate a clone first. Use only authorized source files. Do not run local fixtures on either hosted target.

```sh
npm run cms:migrate
npm run cms:seed
npm run cms:import -- "$VSGH_ARCHIVE"
npm run cms:import -- "$VSGH_ARCHIVE" --apply
npm run cms:reconcile -- "$VSGH_ARCHIVE"
npm run verify:release
npm run cms:backup -- backup "$NEW_PROTECTED_FILE"
```

Seed without apply is a review. On a new empty target use the reviewed seed with --apply only after approval. On a populated copy preserve existing content. Review and publish eligible records explicitly. Check homepage, terms, privacy, all 51 URLs, redirect manifest, image derivatives and partner before opening intake. Enroll three named people and verify mailbox rights. Monitor /api/health using the bearer secret over TLS. A stale heartbeat, overdue jobs, unresolved failures or suppressions require attention. Worker watch runs without an open browser. The monitor timer and escalation webhook need an identified recipient and an observed test. Backup completion must be independently verified before recording the backup status.

Restore into an **empty isolated** staging database with matching migration hashes. Set ISOLATED_RESTORE=true, use its own confirmed write target, turn off outbound mail and keep workers stopped. For old backups use the original release for restore and verification first. Then upgrade the clone.

```sh
npm run cms:backup -- restore "$PROTECTED_FILE"
npm run cms:backup -- verify "$PROTECTED_FILE"
npm run verify:release
```

The verifier compares all typed rows with isolation exceptions. Restored sessions, previews and verification tokens are cleared. HOLD blocks dispatch. Reauthorize Graph before using restored integrations. Preserve uploads, new enquiries, outbox, tickets and grant changes when reconciling differences. Do not overwrite current customer data. Database backups do not include the Exchange archive, identity tenant, DNS zone, provider retention policies or secrets. Their custodians must supply independent restores and tests.

For promotion, verify staging and human acceptance, record backup and restore IDs, current alias, original TTLs, prior service configuration, revision and recovery contact. Authorize each switch separately. Open staff access first, then monitored intake and customer portal. Run `npm run verify:live` and repeat the approved reversible publish, intake, reply, project and ticket checks using an independent visitor. Freeze on data loss, unauthorized visibility, wrong From, fourth seat, missing content, broken login or restore failure. Disable affected writes and workers, preserve new transactions, switch to the previous compatible version or the recorded public snapshot, then verify read-only routes again. Leave working mail routing intact during website rollback. Reverse mail records only using the separate approved DNS sheet.
