# Website 2.0 implementation record

The dedicated development branch is codex/vsgh-website-2-0. Its starting commit is 7097aad1852e788b0942d37745c8d63eeb5d3f34. The release candidate runs locally with PostgreSQL and a standalone Next.js build. Production promotion requires a separate owner decision.

| Package | Implementation and observed boundary                                                                                                                                                                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V2-00   | Captured 33 successful production sitemap URLs and desktop/mobile homepage images. Baseline unit suite passed 85 tests. Browser baseline had two partner-modal failures. Dependency audit reported 42 findings, including four critical.                                |
| V2-01   | Replaced the root hero, added the immediate networking service grid, accessible explorer and corporate portfolio. Saved mobile and desktop render evidence.                                                                                                             |
| V2-02   | Added the IT division, network overview, validated service and industry details, conditional projects and portal-independent enquiries. Nine services are visible in the local enquiry-only fixture. Three advanced services are hidden. Owner approval is outstanding. |
| V2-03   | Implemented PostgreSQL schema, revocable Auth.js sessions, OIDC MFA-claim validation, scoped roles, independent reviews and append-only audit history. Production issuer onboarding is pending.                                                                         |
| V2-04   | Added the staff editor, draft saves, revision history, review decisions, media approvals, SEO and navigation, session-bound previews, publish and rollback. Exercised publication and rollback through independent signed-in browser contexts.                          |
| V2-05   | Imported and reconciled the authenticated source snapshot including the approved partner and its original asset. Repeat import detected the existing record. Raw data and checksums remain private. A final source delta and owner parity review are outstanding.       |
| V2-06   | Added structured survey/RFQ intake, durable receipt, transactional outbox, retry and lead operations. Local provider-failure and simulated acceptance tests passed. Hosted sandbox delivery requires credentials.                                                       |
| V2-07   | Implemented customer membership, scoped support, project handover, maintenance agreements, upcoming renewal display, visits and staff management. Portal operation requires approved tenant setup, service terms and staffing.                                          |
| V2-08   | Exercised local regression, browser publication, route/metadata crawl, dependency audit, laboratory timings and an isolated database restore. See the acceptance matrix for limits on visual, security and operational sign-off.                                        |
| V2-09   | Active application builds and runs independently from Sanity. Final delta, hosted validation, promotion and external decommissioning have separate gates.                                                                                                               |
| V2-10   | Awaiting an authorized production release.                                                                                                                                                                                                                              |

## Change inventory

| Location                                                                                           | Responsibility                                                                                               |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| src/app, src/components/networking, src/content/network.ts                                         | Homepage, public division/industry/project/notice routes, business routes, dynamic metadata and service data |
| src/components/domain, src/components/layout, src/components/home, src/content/resolve.ts, src/lib | Corporate content rendering, navigation, consent and enquiries, indexing and media policy                    |
| src/app/admin, src/components/admin, src/app/api/auth, src/cms                                     | Staff UI, authentication, revisions, reviews, releases, preview, leads, media and public read model          |
| src/app/portal, src/cms/portal.ts                                                                  | Tenant portal, support, handover files and AMC                                                               |
| src/db, compose.yaml, scripts/cms                                                                  | Schema, transactional storage, operator commands, migration, restore and verification                        |
| legacy/sanity                                                                                      | Historical source tools and separately locked rollback dependencies                                          |
| public/images/network-hero.webp, src/app/globals.css                                               | Generated illustrative network image and responsive website/CMS styling                                      |
| .github/workflows/ci.yml, package.json, package-lock.json, next.config.ts, tests                   | Dependency separation, reproducible build, database and browser regression gates                             |
| docs/qa/v2-evidence                                                                                | Screenshots, route status, viewport measurements, laboratory performance and migration results               |

To reproduce the exact file inventory use `git diff --name-status 7097aad1852e788b0942d37745c8d63eeb5d3f34 HEAD` on this branch. Use the release commit reported with the handoff to reproduce the reviewed source version. Historical governance records remain available for lineage. V2 adopts a networking-first homepage and separate IT division while preserving corporate business URLs.

[Architecture decisions](../cms-v2/ARCHITECTURE.md) · [Route matrix](VSGH-WEB-V2-ROUTE-MIGRATION-MATRIX.md) · [Service readiness](VSGH-WEB-V2-SERVICE-READINESS-REGISTER.md) · [Release gates](../qa/VSGH-WEB-V2-RELEASE-READINESS.md)
