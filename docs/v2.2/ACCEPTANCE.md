# Acceptance evidence · 29 December 2026

**Owner decision.** The owner subsequently confirmed personal review and formal approval of Website 2.2. The table preserves the earlier local run. Its human observation column describes evidence collected during that run. Individual employee sign-offs and provider exercises remain separate.

**Historical local evidence.** Local PASS refers only to the specific evidence below. External proof cannot be inferred from simulation. Hosted staging and production refer to 2.2. The public 2.0 snapshot was checked separately.

| ID     | Local   | Hosted staging | Production | Human observation | Evidence and open work                                                                                                                                                                                                    |
| ------ | ------- | -------------- | ---------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V22-01 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A1, A2. AC01–AC10 local browser flows retained. Real delivery still outstanding.                                                                                                                                          |
| V22-02 | PASS    | NOT RUN        | NOT RUN    | NOT RUN           | A3. Responsive, keyboard and tagged axe evidence. Review visual fidelity, screen reader and touch with users.                                                                                                             |
| V22-03 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A4. Three fictional seats, full editorial capability table for each, independent review, simultaneous fourth-seat rejection, suspension, replacement and session denial. Real individual full-role exercise still needed. |
| V22-04 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A4. CMS request, approval and MFA activation, seat-bound invitation, duplicate and inactive states.                                                                                                                       |
| V22-05 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A4. Independent mail registration and activation, no CMS, withheld grants and Sales revocation. Live license, failed provisioning retry and provider offboarding need tenant evidence.                                    |
| V22-06 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A1, A4. CMS only, dual, HR, Sales, customers, unassigned, protected file and capture. Hosted audit and operator reviews remain.                                                                                           |
| V22-07 | BLOCKED | BLOCKED        | BLOCKED    | NOT RUN           | Five separate fictional inboxes read and replied to locally. No external delivery or return headers.                                                                                                                      |
| V22-08 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A5. Local 18/18, real 0/15 verified. See matrix.                                                                                                                                                                          |
| V22-09 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A5. Saved drafts, restart, reply all, forward, archive, search, flag, downloads, signatures and provider contracts. Actual Exchange persistence, conflict and reconnect require a tenant.                                 |
| V22-10 | BLOCKED | BLOCKED        | BLOCKED    | NOT RUN           | A5. Two simulated service identities, local receipts and routing assertions. No authenticated live sender.                                                                                                                |
| V22-11 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A1, A5. Survey and quotation, replay, separate notices, assignment, Sales reply and project conversion. A single external message chain remains unproven.                                                                 |
| V22-12 | PASS    | NOT RUN        | NOT RUN    | NOT RUN           | A1. Separate reviews, chosen hero asset, featured service, responsive preview, signed-out homepage, A/B/A/B/A and preserved operational records.                                                                          |
| V22-13 | BLOCKED | BLOCKED        | BLOCKED    | NOT RUN           | A6. Failed storage, outage, retry, duplicate and late events, complaints, throttling, restart and checked local recovery. External alert observation outstanding.                                                         |
| V22-14 | PASS    | BLOCKED        | BLOCKED    | NOT RUN           | A4, A6. Simulated MFA, refusal without claim, restricted files, no session restore, delegates and sensitive inboxes. Real retention and provider audit review outstanding.                                                |
| V22-15 | BLOCKED | BLOCKED        | BLOCKED    | NOT RUN           | A2, A6. Clean build, upgrade and encrypted restore passed. Protected staging, original projection, host, provider services and rollback owner missing.                                                                    |
| V22-16 | NOT RUN | NOT RUN        | NOT RUN    | NOT RUN           | Three independent human participants need to complete [the guide](OWNER-GUIDE.md).                                                                                                                                        |

## Delegated mailbox proof

Each local cell covers open, change flag, reply, inspect Sent, and match the sender on a separate captured recipient envelope. A5 markers use the column identity and row prefix. Each hosted and production cell is BLOCKED for **both** rights on all named mailboxes. There is no real Dispatch account in scope. No API success is counted as internet delivery.

| Mailbox                                     | SA-1 Leela  | SA-2 Daya   | SA-3 Farah  |
| ------------------------------------------- | ----------- | ----------- | ----------- |
| info                                        | PASS A5-1-I | PASS A5-2-I | PASS A5-3-I |
| sales                                       | PASS A5-1-S | PASS A5-2-S | PASS A5-3-S |
| engineering                                 | PASS A5-1-E | PASS A5-2-E | PASS A5-3-E |
| careers                                     | PASS A5-1-C | PASS A5-2-C | PASS A5-3-C |
| nayak                                       | PASS A5-1-N | PASS A5-2-N | PASS A5-3-N |
| dispatch, temporary sixth registered via UI | PASS A5-1-D | PASS A5-2-D | PASS A5-3-D |

| Address                            | Local evidence                                               | Hosted inbound | Hosted From, reply and inbox |
| ---------------------------------- | ------------------------------------------------------------ | -------------- | ---------------------------- |
| info@vsghindia.com                 | Fixture thread and 3 captured replies                        | BLOCKED        | BLOCKED                      |
| sales@vsghindia.com                | Survey and quotation alerts, thread and 3 captured replies   | BLOCKED        | BLOCKED                      |
| engineering@vsghindia.com          | Internal delivery, attachment, thread and 3 captured replies | BLOCKED        | BLOCKED                      |
| careers@vsghindia.com              | HR visibility, Sales denied and 3 captured replies           | BLOCKED        | BLOCKED                      |
| nayak@vsghindia.com                | Restricted thread and 3 captured replies                     | BLOCKED        | BLOCKED                      |
| notifications@notify.vsghindia.com | Local staff alert and recovery test                          | N/A, send only | BLOCKED                      |
| enquiries@notify.vsghindia.com     | Local acknowledgement with Sales Reply-To                    | N/A, send only | BLOCKED                      |

## Run register

- **A1**. The 6380efd baseline passed 91 unit/integration, 20 browser and 8 accessibility tests, 214 dashboard links and the twelve-step rehearsal. The f9ceb26 full run passed with 104 unit/integration, 20 browser, 8 accessibility, 362 links and two customer organizations. The 50947ce focused run repeated the base suite with 114 unit/integration, 20 browser and 8 accessibility passes, then the twelve-step journey, mailbox, recovery and visual checks. It omits the long dashboard crawl. The later 04e8bfe fixture ran in the disposable environment and was applied to the persistent demo. Final web logic is 93c5eff. These runs do not establish that every action was performed under every possible role.
- **A2**. Approved historical source import twice, one matched partner and asset, zero missing items. 51 canonical production GETs passed. Both fresh and legacy migrations passed. A separate private 2.1 backup restored 33 tables before upgrade. Two migration passes retained 62 documents, 9 enquiries, 8 staff, 3 projects, 5 tickets, 23 existing jobs and homepage revision 1. No administrator was automatically promoted.
- **A3**. [Screens and timings](DESIGN-AND-UX.md). Six screens at seven widths with 12 accessibility scans. The initial empty heading failure was corrected. A temporary clean runtime also caught a streamed 200 for disabled CMS signup. The corrected e0e70c2 target returned 404 for both disabled signup pages.
- **A4**. Private local role and lifecycle receipts, three invitations after dry-run, two applies and reconcile, zero effective seats before MFA in that bootstrap test. Concurrent insert checks and two-owner recovery passed. The three actual named identities remain unknown.
- **A5**. 18 unique received markers in local_delivery, separate registered identities, simulated provider and Graph request contracts. Captured mail has no MX, DKIM, SPF or DMARC proof. Test senders separately following [mail operations](MAIL-OPERATIONS.md).
- **A6**. The current persistent encrypted backup restored and verified all 45 tables with HOLD, 3 seats, 5 drafts and zero sessions. The focused automated restore and checks took 1,325 ms on the Mac. No production recovery time is inferred. A local failure drill was queued through the UI and captured after the first browser closed. The initial test driver failed when opening a second tab. A separate paired browser confirmed delivery. One unprocessed practice failure is intentionally retained for the owner. Production dependency audit reported zero known vulnerabilities. This is not a penetration test.

## Release blockers and retests

| Responsible role                      | Smallest input or action                                                                                       | Evidence and retest                                                                                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner and identity administrator      | Complete the protected Mac roster, named approvers, employee scope, issuer and MFA client                      | Fresh OIDC sign-ins, rejected fourth owner, suspension and independent recovery. Repeat V22-03–06, 14.                                                |
| Exchange administrator                | Supply verified tenant, licenses, mailbox inventory, effective grants, Sent policy and test recipients         | Provider export and observed external return thread for each mailbox. Repeat V22-07–09, 11, 14.                                                       |
| DNS administrator and sender operator | Approve provider-issued record changes and rollback, two senders, signed events and monitored replies          | Authenticated headers, timestamps, trace and real inbox observation. Repeat V22-10–13.                                                                |
| Hosting and database custodians       | Provide protected commercial staging, independent database, gateway, backup key custody and monitoring contact | Run full suite with the original protected snapshot, staging checks, independent alert, fresh restore and route comparison. Repeat V22-01, 02, 12–15. |
| Owner and two employees               | Personally perform changed tasks under three separate roles                                                    | Record results and corrections against V22-16.                                                                                                        |
| Release and recovery owners           | Authorize a window and name the rollback operator after all gates pass                                         | Verify deployment SHA and alias, recheck 51 routes and all live journeys. Record reversible publishing and delivery results.                          |

The local rehearsal involved no external invitation, DNS change, service purchase, Git publication or production write.
