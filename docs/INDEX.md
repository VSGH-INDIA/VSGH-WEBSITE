# VSGH website documentation index

> Website 1.x historical record. The networking-first V2 branch uses the [V2 implementation record](implementation/VSGH-WEB-V2-IMPLEMENTATION-REPORT.md) and [custom CMS architecture](cms-v2/ARCHITECTURE.md) for current development.

Canonical git repository: **VSGH-WEBSITE** (`/Users/vaibhavkumarn/Desktop/VSGH/VSGH-WEBSITE`).

Source documentation library (not this git root):  
`/Users/vaibhavkumarn/Desktop/VSGH/VSGH WEBSITE `  
(folder name has a **trailing space**; do not treat that path as the canonical repo name).

See [PATHS.md](PATHS.md) and [HIERARCHY.md](HIERARCHY.md).

## Authoritative documents

| Authority                        | Document                                                                                     | Status                                                                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Corporate documentation          | Phases 0–27 (eligible Draft)                                                                 | **Approved** (TASK-002 / [CAR-026](decisions/VSGH-CAR-026_CORPORATE_DOCUMENTATION_APPROVAL_DECLARATION.md)) |
| Technology                       | WP03 Revision B / WEB-060                                                                    | **APPROVED**                                                                                                |
| UX / design **requirements**     | WP04 / WEB-080                                                                               | **FROZEN — REQUIREMENTS BASELINE**                                                                          |
| V1 sitemap / IA                  | [WEB-081](decisions/VSGH-WEB-081_V1_SITEMAP_AND_INFORMATION_ARCHITECTURE_DECISION_RECORD.md) | **APPROVED**                                                                                                |
| Cursor implementation governance | CURSOR-020                                                                                   | **APPROVED / BASELINE**                                                                                     |
| Conflict register                | [CONFLICTS.md](CONFLICTS.md)                                                                 | Controlled record                                                                                           |
| Corporate approval audit         | [CAR-025](decisions/VSGH-CAR-025_CORPORATE_DOCUMENTATION_APPROVAL_STATUS_AUDIT.md)           | **DRAFT — REVIEW REQUIRED** (snapshot)                                                                      |
| Corporate approval declaration   | [CAR-026](decisions/VSGH-CAR-026_CORPORATE_DOCUMENTATION_APPROVAL_DECLARATION.md)            | **APPROVED**                                                                                                |

## Governing hierarchy (summary)

0. VSGH Corporate Documentation Baseline
1. Stage 2 Website Governance
2. WP01 — Website requirements / master specification
3. WP02 — Website architecture / UX architecture
4. **WP03 Revision B — Approved technology baseline**
5. **WP04 — Frozen UX / visual design _requirements_ baseline**
6. Cursor AI Website Implementation Governance Rev A
7. Individual implementation tasks

A lower-level document shall not override a higher-level approved baseline. WEB-081 governs V1 sitemap even where WP01/WP02/WP04 still contain historical IA trees.

## Corporate documentation

Phases 0–27 live in the documentation library. Eligible Draft numbered documents were status-approved under **VSGH-CURSOR-TASK-002** ([CAR-026](decisions/VSGH-CAR-026_CORPORATE_DOCUMENTATION_APPROVAL_DECLARATION.md)). That change is lifecycle status only, not a rewrite of technical content.

Pre-approval audit snapshot: [CAR-025](decisions/VSGH-CAR-025_CORPORATE_DOCUMENTATION_APPROVAL_STATUS_AUDIT.md).

**ID note:** `VSGH-CAR-003` remains the Hierarchy and Supremacy Standard. The TASK-001 audit is **CAR-025**. The TASK-002 approval declaration is **CAR-026**.

## Stage 2 website

| Package          | Library folder                                                             | Authority                                                                                     |
| ---------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| WP01             | `VSGH_Stage2_WP01_External_Corporate_Website_Implementation_Package`       | **Approved** (TASK-002); IA body in WEB-002 superseded by WEB-081                             |
| WP02             | `VSGH_Stage2_WP02_Website_Architecture_and_Design`                         | **Approved** (TASK-002); sitemap body in WEB-023 superseded by WEB-081                        |
| WP03 Rev B       | `VSGH_Stage2_WP03_APPROVED_Technology_Baseline_REV_B`                      | **APPROVED technology authority**                                                             |
| WP03 evaluation  | `VSGH_Stage2_WP03_Technology_Stack_Infrastructure_Development_Environment` | **SUPERSEDED / HISTORICAL**                                                                   |
| WP04             | `VSGH_Stage2_WP04_UX_Visual_Design_Prototype`                              | **FROZEN requirements** (WEB-080); other WP04 files remain Draft / review until visual design |
| Decision records | this repo `docs/decisions/`                                                | WEB-081, CAR-025, CAR-026                                                                     |

## Cursor governance

Library folder: `VSGH_CURSOR_AI_WEBSITE_IMPLEMENTATION_GOVERNANCE_REV_A`  
Authority: **CURSOR-020**.

## Decision records

- [WEB-081](decisions/VSGH-WEB-081_V1_SITEMAP_AND_INFORMATION_ARCHITECTURE_DECISION_RECORD.md)
- [CAR-025](decisions/VSGH-CAR-025_CORPORATE_DOCUMENTATION_APPROVAL_STATUS_AUDIT.md)
- [CAR-026](decisions/VSGH-CAR-026_CORPORATE_DOCUMENTATION_APPROVAL_DECLARATION.md)

## Historical / superseded

WP03 evaluation package (WEB-041–WEB-060) — **SUPERSEDED** by WP03 Revision B. Files are retained.

IA trees in WEB-002, WEB-023, WEB-062 — **SUPERSEDED** (IA portions) by WEB-081. Files are retained.

## Implementation repository docs

- [SETUP.md](SETUP.md)
- [ARCHITECTURE.md](ARCHITECTURE.md)
- [Design system Rev A](design/VSGH-DESIGN-SYSTEM-001.md)
- [Design system verification](design/VSGH-DESIGN-SYSTEM-VERIFICATION-001.md)
- [Homepage QA](design/VSGH-HOMEPAGE-QA-001.md)
- [About implementation](implementation/VSGH-ABOUT-IMPLEMENTATION-001.md)
- [Materials and Technology implementation](implementation/VSGH-MATERIALS-TECHNOLOGY-IMPLEMENTATION-001.md)
- [Applications and Research implementation](implementation/VSGH-APPLICATIONS-RESEARCH-IMPLEMENTATION-001.md)
- [Sustainability, Insights, Careers, and Contact implementation](implementation/VSGH-SUSTAINABILITY-INSIGHTS-CAREERS-CONTACT-IMPLEMENTATION-001.md)
- [Whole-site architecture QA](qa/VSGH-WHOLE-SITE-ARCHITECTURE-QA-001.md)
- [Accessibility and responsive QA](qa/VSGH-ACCESSIBILITY-RESPONSIVE-QA-001.md)
- [Performance QA](qa/VSGH-PERFORMANCE-QA-001.md)
- [Public content administration](cms/VSGH-PUBLIC-CONTENT-ADMINISTRATION-001.md)
- [Sanity production configuration](cms/VSGH-SANITY-PRODUCTION-CONFIGURATION-001.md)
- [CMS Insights pilot verification](cms/VSGH-CMS-PILOT-VERIFICATION-001.md)
- [CMS content migration plan](cms/VSGH-CMS-CONTENT-MIGRATION-PLAN-001.md)
- [Public website security hardening](security/VSGH-PUBLIC-WEBSITE-SECURITY-HARDENING-001.md)
- [CMS.md](CMS.md)
- [SECURITY.md](SECURITY.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [Production CMS completion audit](PRODUCTION-CMS-COMPLETION-AUDIT.md)
- [CMS editor guide](CMS-EDITOR-GUIDE.md)
- [CMS architecture](CMS-ARCHITECTURE.md)
- [CMS migration](CMS-MIGRATION.md)
- [Contact enquiry operations](CONTACT-ENQUIRY-OPERATIONS.md)
- [Search engine setup](SEARCH-ENGINE-SETUP.md)
- [Performance budget](PERFORMANCE-BUDGET.md)
- [CI operations](CI-OPERATIONS.md)
- [Production validation](PRODUCTION-VALIDATION.md)
