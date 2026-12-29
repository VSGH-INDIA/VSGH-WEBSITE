# VSGH Website 2.1 release candidate

**22 December 2026 · HOLD.** [The public site](https://vsghindia.com/) still serves the approved 2.0 snapshot. The candidate works locally with isolated data. Its CMS, portal and online enquiries are not live. No company inbox receipt has been verified.

**Owner review update** — The owner confirmed personal inspection and approval of the existing 2.1 CMS when commissioning [2.2](../v2.2/README.md). The historical release decision below applies to infrastructure and production readiness. The changed 2.2 flows still require their own review.

## Where to start

- [Local Mac demonstration](LOCAL-DEMO.md) includes the private browser pairing procedure, role guide, full list of local interfaces and safe shutdown.

- [Owner guide](OWNER-GUIDE.md) covers daily tasks, review authority, recovery and twelve illustrated acceptance steps.
- [Release decision](RELEASE-DECISION.md) lists the outstanding decisions and who can authorize them.
- [Acceptance](ACCEPTANCE.md) records tests, failures repaired, residual risks and how to reproduce the run. See [sanitized observations](local-proof.json) and the [local database route manifest](local-routes.json).
- [Mail setup](MAIL-SETUP.md) separates the company inbox, sender, scheduled delivery and reconciliation.
- [Operations](OPERATIONS.md) covers the [configuration template](../../.env.example), account setup, incident response, retention and backups.
- [Cutover and rollback](CUTOVER-AND-ROLLBACK.md) covers migration, protected staging, authorization, smoke tests and recovery.

## Revisions and implementation

The initial clean checkout was codex/vsgh-public-launch at e2b7d6f391db9404aaccde957d1257d02fa54171. Its tree matched the reviewed main revision b598fe80fd90573fac076ecf600249b8b473039c. The isolated branch codex/vsgh-2-1 starts at that main revision. Implementation bd7f907 was followed by timeout and employee notification tests. The tested revision is 6c7edcb476f44bddd2e1d9148b2380265ba1ea81 (68 files). The following commit contains documentation and redacted evidence only. Identify it with `git log -1 --format=%H -- docs/v2.1/README.md`. Inspect the complete change with `git diff --stat b598fe80 HEAD`. The branch has not been sent to a remote.

- [Activation](../../src/lib/activation.ts) selects a pinned snapshot, disposable local operation, protected staging or production. Missing prerequisites close affected paths. Keep the snapshot setting entirely absent from the database-backed environment. Intake and portal have independent switches. An unavailable database never triggers an implicit fallback to old copy.
- [Migration 007](../../src/db/migrations/007-operations.sql) extends the existing PostgreSQL schema. Auth.js and the existing CMS retain editorial and customer authority. [Publishing](../../src/cms/editorial.ts) checks current approvals and dependencies. [The release check](../../scripts/cms/release-check.ts) checks published pointers independently of import success. Legacy archives stay outside the runtime.
- [Contact intake](../../src/lib/contact-enquiry.ts) stores the reference, event and notification together. Staff use the authenticated queue, projects and support. A supervised worker dispatches durable events and signed callbacks update delivery evidence. The customer portal enforces membership separately. [Recovery](../../scripts/cms/backup.ts) covers both content and business records.

## What the owner can change

| Area                    | Routine controls                                                                                                                                                                                 | Fixed or protected boundary                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage                | Intro, headline, summary, approved image and crop, labels, secondary destination, featured services, section order, processes, explorer links, divisions, insights, projects and contact actions | Keep the networking focus, survey route, services immediately after the hero and up to eight featured cards. Empty choices hide optional material. Layout, breakpoints and keyboard interaction are application code.                                 |
| Services and industries | Scope, exclusions, deliverables, FAQs, links, imagery, discovery, availability, action, slug and metadata                                                                                        | Publication requires current independent business and technical review. New claims need evidence. Reserved paths and safe internal targets are enforced. The nine existing services remain enquiry-only.                                              |
| Shared presentation     | Navigation and footer links, labels, heading and summary, approved page text, page titles and descriptions, redirects and the page image used for sharing                                        | Brand marks, legal identity, copyright template, canonical host, fallback artwork and structured rendering preserve site identity and routing. A separate arbitrary social image URL is not exposed.                                                  |
| Corporate and contact   | Edit supported corporate records through Content. Review legal pages and select the enquiry destination. A receipt-verified mailbox can appear on both closed intake paths.                      | Preserve historical URLs, approved postal fallback and company identity. Mail routing and public inbox verification require an authorized operator to prevent diversion. Private credentials, DNS, issuer and backup keys never appear in the editor. |

## Proposed introductions for review only

**About.** VSGH India brings together enterprise networking and IT infrastructure, aerospace systems and components, materials, industrial trade and research. For a networking enquiry, tell us about your sites and what you want to connect so we can review the scope with you.

**Business.** Explore enterprise networking and IT infrastructure alongside VSGH’s work in aerospace, materials, industrial imports and exports, and research. Request a site survey or quotation to discuss requirements. Availability and delivery scope are confirmed for each enquiry.

Neither draft has been published or approved. Keep existing corporate copy until the named reviewers agree to a replacement.
