# Release readiness

> Historical 2.0 record. Keep the approved snapshot protected. Use the [2.1 release index](../v2.1/README.md) for current activation, permissions, verification and recovery instructions.

**Decision: HOLD production promotion.** The local candidate is suitable for owner and editorial review. The protected branch preview served the networking root, service page, staff entrance and sitemap. The approved development branch is under review in [draft PR 1](https://github.com/VSGH-INDIA/VSGH-WEBSITE/pull/1). The [hosted quality job](https://github.com/VSGH-INDIA/VSGH-WEBSITE/actions/runs/50211980389) passed on application commit `e97235a7857456badbcea161275ed4ccf980977c`. The optional Lighthouse job was skipped.

| Gate                | Evidence or outstanding decision                                                                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local engineering   | Clean dependency installation, production build, local PostgreSQL integration, public browser and CMS workflow checks. See the acceptance matrix.                                                                         |
| Data                | Source snapshot matched 1 published partner, 1 original asset and 0 draft documents. Counted 35 code-backed baseline revisions. Obtain final freeze/delta and owner comparison before cutover.                            |
| Recovery            | A fresh six-migration database restored all 25 tables with matching digest. Read, editorial, intake and tenant tests ran after verification. Approve offsite backup ownership, encryption, rotation and recovery targets. |
| Corporate readiness | Confirm actual delivery capability, service owners, coverage, approvals, media rights and privacy/terms/retention language. New service proposals are drafts outside the explicit local fixture.                          |
| Hosted preview      | The protected fixture expires 20 December 2026 at 15:19 UTC. A durable staging database, staff OIDC/MFA client, sandbox mail recipient and hosted end-to-end review are outstanding.                                      |
| Live operations     | Agree staffing and escalation. Provision actual mail scheduling, notification retry alerts and expired-queue reconciliation. Establish DB, authentication, asset and backup monitoring. Obtain owner approval for costs.  |
| Portal              | Keep PORTAL_ENABLED false until customer agreements, accounts, private-data policy, support coverage and operating team are approved.                                                                                     |
| Production          | Obtain explicit written release approval for the tested commit, migration scope, environment, rollback owner and window. Preserve previous deployment for rollback.                                                       |
| After release       | Record deployment ID, time and approver. Verify homepage, all old URLs, one controlled publish/rollback and an approved live enquiry. Confirm receipt and delivery, queue health, indexing and monitoring.                |

Development fixtures use illustrative content and a local signed-token issuer. The organization must demonstrate real MFA with its production provider. Existing source credentials and archive have stayed outside version control. No production branch, domain, live dataset or deployment was changed.

[Acceptance matrix](VSGH-WEB-V2-ACCEPTANCE-MATRIX.md) · [Migration and rollback](../cms-v2/MIGRATION-RUNBOOK.md) · [Security operations](../cms-v2/SECURITY-AND-OPERATIONS.md)

## Protected preview evidence

The [branch preview](https://vsgh-website-git-codex-vsgh-website-2-0-tk-nayak.vercel.app/) requires Vercel access. The public review seed was created on an isolated loopback database. The temporary preview uses a [time-limited Neon project](https://neon.com/claimable-neon) and a scoped application login for reading published content and receiving test enquiries. The local migration database holds the reconciled source archive and the original partner. The hosted fixture excludes source archive records, customer data and test identities. A repeated fictitious enquiry returned the same receipt twice. No mail service was linked.

The initial cross-host byte comparison differed. Independent UTC row digests computed by scripts/cms/fixture-digest.ts matched for all three populated seed tables. The local restore drill separately verified 25 tables. The full local candidate passed 78 unit and database tests, 28 Playwright tests, and authenticated editor and tenant browser exercises. Two additional defensive validation tests brought the final local unit and database count to 80. All test identity grants were disabled and fixture sessions revoked after verification.

The Vercel variables DATABASE_URL and AUTH_URL are scoped to this preview branch. Replace the expiring database with an approved isolated staging service before sustained use. Keep the protected fixture restricted to synthetic submissions. The deployment requires authoritative storage to render content.
