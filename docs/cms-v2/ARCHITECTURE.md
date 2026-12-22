# Website and CMS architecture

> Historical 2.0 record. Keep the approved snapshot protected. Use the [2.1 release index](../v2.1/README.md) for current activation, permissions, verification and recovery instructions.

```mermaid
flowchart LR
  Visitor --> Public[Next.js public renderer]
  Staff --> OIDC[OIDC and Auth.js]
  OIDC --> CMS[Private CMS]
  Customer --> Portal[Tenant portal]
  Public -->|published revision| DB[(PostgreSQL)]
  CMS -->|review and release transactions| DB
  Portal -->|membership scoped queries| DB
  Visitor --> Intake[Enquiry validation]
  Intake -->|lead and outbox transaction| DB
  Worker[Notification worker] --> DB
  Worker --> Mail[Resend]
```

The public resolver reads the published pointer. Each document has a canonical path, type, draft pointer and publication pointer. Revisions, reviews, releases and audit events record the editorial history. Request-scoped reads make the committed release visible to subsequent requests. Preview grants refer to one session, document and revision with a ten-minute expiry.

The repository uses parameterized SQL through pg. Transactions, row locks, optimistic revision numbers and migration checksums control concurrent operations. Database constraints enforce review uniqueness. The author, technical reviewer and business reviewer are distinct. The publisher selects an approved revision. Rollback selects a prior release after checking current eligibility.

OIDC delegates authentication to a configured identity provider. Auth.js verifies the login, a signed MFA claim gates admission, a database session is revocable and the application looks up the current role or membership. Editors edit, technical and business reviewers record decisions, publishers release, operators manage enquiries, auditors inspect history, and administrators manage access. The portal checks tenant membership on private reads and writes.

Media originals and processed derivatives live in PostgreSQL. This keeps asset bytes, access status and backup consistency in the same transaction domain. The operator must size storage and connection pools against projected media volume. Public derivatives require approval. Imported originals retain source hashes. Persistent tables are defined in src/db/migrations. Schema migrations run through an explicit operator command.

The application reads authoritative data at request time. A database outage can interrupt public rendering. Never replay a withdrawn claim from a build fixture. Approve availability targets and a current, withdrawal-aware recovery snapshot before production. The existing code content provides the initial migration inventory. The archived Sanity tools have their own dependency graph.
