# Named identities and separate workspaces

Use a trusted OIDC issuer with verified email, stable subject and a signed MFA claim. The Auth.js callback is the exact AUTH_URL followed by /api/auth/callback/vsgh- and the first 16 lowercase hexadecimal characters of SHA-256 of OIDC_ISSUER. Register the exact URI. The signed-in principal is bound to the issuer and subject. A separate Microsoft app uses /mail/callback. Never use the five shared addresses as staff passwords. Recovery starts with the identity provider.

| Person                                         | CMS                                                             | Mail                                                                                     | Who can change access                                 |
| ---------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| SA-1 through SA-3                              | All functions, including eligible technical and business review | Read, manage and Send As every active mailbox, including Careers, Nayak and future boxes | Another owner suspends. Two remaining owners replace. |
| CMS administrator                              | CMS management and staff workflow                               | Separate delegation required                                                             | An owner grants administrator status                  |
| Editor, reviewer, publisher, operator, auditor | Existing action, ownership and audit boundaries                 | Separate delegation required                                                             | CMS administrator or owner                            |
| Mail administrator                             | No CMS from this grant                                          | Queue, registration and status. Administration alone grants no correspondence.           | Owner                                                 |
| Mail operator                                  | No CMS from this grant                                          | Read, manage or manage and Send As on named boxes                                        | Owner plus Exchange operator                          |
| Customer                                       | Tenant-scoped portal only                                       | None                                                                                     | Existing tenant membership workflow                   |

An author cannot independently review the same revision. Two decisions require distinct people. Do not share sessions. Sign out from the employee page on all devices after device loss. Sensitive grants require a session created within ten minutes. Access is checked at request time, including file downloads. A local UI revocation cannot revoke a native Exchange client. Revoke separately at the provider and recheck.

## Enrollment

- CMS request → Verify → Pending → approved role → Invited → sign in with verified identity and MFA → Active. Direct invitation starts at Invited. An unapproved applicant has no staff grant.
- Mail request → Verify → Pending → owner selects a box and level → Provisioning → verified provider evidence → Invited → matching MFA identity → Active. A local approval uses local rights immediately at the invitation stage. A mail administrator grant alone needs no mailbox. A new address must first be registered and provisioned.
- Decline or cancel ends a request. Failed provisioning can return to Provisioning. Open requests expire after seven days. One open request per email and workspace prevents duplicate grants. Expired ordinary invites can be issued again. Suspension and revocation end access. Use existing identity recovery for an unavailable login. Contact the operator if an initial seat invitation expires before any owner has access.

## Bootstrap and reconcile

1. Use the private Mac onboarding file prepared outside Git in Library/Application Support/VSGH/activation-22. It is empty of personal information. Use a fresh protected copy per environment. A named approver must verify each person's name, existing email, OIDC subject, Graph object ID and seat order. Include non-owner delegates under operators. Fill issuer, tenant UUID, environment, operator and approval reference. Every mailbox needs its immutable ID, name, address prefix and approved signature. Include both transactional verification references.
2. The Exchange operator checks tenant identity, original ACLs, license, account type, direct Full Access, Send As, shared Sent copies and all additional company mailboxes. See [mail operations](MAIL-OPERATIONS.md). After authenticated Exchange Online connection use the read-only exchange-evidence.ps1 with -Roster and -OutputFile on a protected host. Check its results against effective grants, especially group rights. This script has not been exercised on a live tenant. Keep output mode 0600 and outside Git. The CLI trusts the operator-provided report. It does not independently authenticate Exchange.
3. Use the controlled database operator account with VSGH_WORKSPACES=true, OIDC_ISSUER, GRAPH_TENANT_ID and the matching environment. Run the following with ROSTER pointing at the approved private report.

```sh
npm run cms:owners -- "$ROSTER" dry-run
npm run cms:owners -- "$ROSTER" apply
npm run cms:owners -- "$ROSTER" reconcile
```

Dry-run checks the report offline. Apply and reconcile additionally check the database target and lock the roster. Initial apply creates exactly three invitations. Repetition leaves one per seat. Verify all three accept through CMS signup, check the seat grid, connect Mail separately and prove delivery for every pairing. Reconcile after every change and refresh evidence before 24 hours. An operator must schedule fresh Exchange exports and reconciliation on the approved host. A stale grant disappears from the effective mailbox list. A provider denial must be investigated immediately. The test directory is synthetic and cannot authorize a hosted write.

## Replacement

Use CMS → Access requests → Recovery. A remaining owner suspends the affected seat. This disables the local principal, clears cached credentials and grants, revokes sessions and queues security notifications. Disable the account and revoke sessions and delegations at the identity and mail providers. Verify an independent candidate's sign-in first. One owner proposes the candidate. The other confirms. The proposal alone conveys no owner rights.

For hosted replacement, update the private roster at the same seat. Include a replacement object with seat, formerObjectId, providerRevocationEvidence and checked in UTC. Obtain explicit evidence that the former account is disabled and rights removed everywhere. Recheck the new rights and reconcile. The confirming owner has a ten-minute evidence window. Run the matrix again and close the incident only after all three are active. If too few owners remain, freeze grants, escalate to the named identity and database custodians, verify the last approved roster, recover authorized identities and review all logs before reopening. No public owner signup or emergency shared credential exists.
