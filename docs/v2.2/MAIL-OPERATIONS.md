# Mail operations

## Identity register

All 3 owners require both Full Access and Send As on **every** company inbox. No service login or password is shared. Additional employees start without mailbox rights. The operator assignments below are proposed boundaries. The named staff in the demo are fictional.

| Address                            | Type and operator                                              | Reply handling                                                   |
| ---------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| info@vsghindia.com                 | Exchange general, reception                                    | Info handles general and partnership replies                     |
| sales@vsghindia.com                | Exchange commercial, sales                                     | Sales owns surveys, quotations and network enquiries             |
| engineering@vsghindia.com          | Exchange technical, engineering                                | Engineering receives technical support                           |
| careers@vsghindia.com              | Exchange recruitment, HR only plus owners                      | Keep correspondence out of the lead list and exports             |
| nayak@vsghindia.com                | Exchange executive, owners and specifically approved delegates | Executive correspondence only                                    |
| notifications@notify.vsghindia.com | Resend service identity                                        | Internal alerts and invitations, reply to a monitored department |
| enquiries@notify.vsghindia.com     | Resend service identity                                        | Customer confirmations, reply to the receiving department        |

Direct inbound mail to the two automation addresses has no configured inbox. Advise senders to use Reply or the named department. Do not promise a bounce or auto-reply. If a receiving inbox is provisioned, add its operator-controlled mapping and the same mandatory three-owner grants before release.

## Exchange and client

Use five separate inboxes. Inventory existing addresses, history, devices, forwarding and delegates first. For each authorized user, verify license, sign-in, Full Access and Send As separately. Enable shared Sent copies with MessageCopyForSentAsEnabled. Inspect the actual external sender for each account. Do not accept on-behalf-of delivery. A new or renamed mailbox needs operator approval, its immutable directory ID and fresh grant checks before activation. Management alone does not grant message access.

Use single-tenant delegated Graph permissions Mail.ReadWrite.Shared and Mail.Send.Shared, the exact callback /mail/callback, PKCE, named MFA sign-in and an independent 32-byte GRAPH_CACHE_KEY. Never use tenant-wide app mail permissions. Bind each Microsoft object ID to the approved staff subject. Keep identity and Graph secrets separate. Check provider denial, revoke sessions and clear the encrypted cache if identity changes. Verify the grant matrix against the actual tenant. Graph performs live bounded reads and retries short throttled reads only. Visible idle inboxes poll once a minute. Refresh manually for message details. Reconnect through Settings. Folder pages are bounded at 20 items, threads at 50 messages. Only plain text .txt attachments up to 500 KB each are supported, with up to four per composition. Review additional types and malware scanning before expanding. Save drafts before leaving. Provider message trace and shared Sent must be checked for ambiguous submissions. Owners can record the checked outcome with its trace reference in Mail administration. There is no automatic second send.

See [Microsoft shared inbox prerequisites](https://learn.microsoft.com/en-us/microsoft-365/admin/email/about-shared-mailboxes), [delegated access](https://learn.microsoft.com/en-us/graph/outlook-share-messages-folders), [Send As](https://learn.microsoft.com/en-us/graph/outlook-send-mail-from-other-user) and [Sent copies](https://learn.microsoft.com/en-us/troubleshoot/exchange/user-and-shared-mailboxes/sent-mail-is-not-saved).

## DNS change sheet · no changes made

29 December public queries against ns1.dns-parking.com returned NOERROR with no MX or TXT answers at the apex. The DMARC name, notify MX/TXT and sampled resend._domainkey.notify TXT returned NXDOMAIN. This is a point-in-time external observation. It cannot establish provider ownership, unused history or a full zone inventory. Recheck both authoritative nameservers and export the controlled zone before any change. The DNS administrator must supply original values, authoritative TTLs and change approval. All proposed record values and TTLs below await the selected providers.

| Owner name                                | Purpose and dependency                                                                                                                                                | Verification and reversal                                                                                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root MX                                   | Exchange operator supplies the exact target after mailbox migration and history checks                                                                                | Test all five inbound routes. Restore the recorded prior set on routing failure and reconcile mail received on both sides.                                                          |
| Root TXT, provider DKIM selectors, _dmarc | DNS administrator preserves legitimate senders, merges a single SPF policy and validates both DKIM selectors. Record current DMARC policy and report recipient first. | Resolve and inspect delivered authentication headers. Revert only changed values to the exported set.                                                                               |
| Provider-issued names beneath notify      | Resend administrator supplies TXT or CNAME DKIM and return-path SPF and MX. Preserve root MX.                                                                         | Check [domain status](https://resend.com/docs/dashboard/domains/introduction), DMARC alignment and two controlled messages. Pause dispatch before reverting these specific records. |
| _dmarc.notify or inherited policy         | Security lead reviews alignment and aggregate reports                                                                                                                 | Restore prior explicit or inherited policy and remeasure                                                                                                                            |

Record the exact proposed and old RDATA and TTL in the approved private ticket. Wait for prior TTLs, query authoritative and independent resolvers and inspect headers. Keep the old mail provider accessible, copy history, compare counts, do a delta sync before and after the switch and retain a reversible routing window. Do the website change separately.

## Transactional delivery

The routing registry selects the mailbox on the server. CONTACT_FROM_EMAIL and CONTACT_TO_EMAIL are legacy fallback settings with workspaces off. Use CONTACT_EMAIL_PROVIDER=resend, server API and webhook secrets, CRON_SECRET, TRANSACTIONAL_DOMAIN_VERIFIED, two verified service senders and a controlled MAIL_TEST_RECIPIENT. Set VERIFIED_PUBLIC_INBOX to Sales and INBOX_RECEIPT_VERIFIED only after observation. Staging overrides recipients with a separately controlled STAGING_RECIPIENT. Keep live intake off until monitoring, privacy, delivery and routing are proven.

- Example staff subject “New quotation request · DEMO-24”. The authenticated link opens the enquiry. Recruitment details belong only in Careers.
- Example customer subject “We received your site survey request · DEMO-25”. The text identifies Sales and the reference, without echoing arbitrary visitor text. The HTML version escapes inserted content.
- Example invitation “You have been invited to VSGH Mail · DEMO-26”. Activate with the verified existing account. Email is an instruction to sign in. Possession of the message alone grants no access.

The worker claims jobs with a lease, skips locked rows, stores the event key, first attempt, envelope and recipient fingerprints and provider ID. It holds stale or changed attempts for review before the [idempotency window](https://resend.com/docs/dashboard/emails/idempotency-keys) closes. Inspect old pending jobs and heartbeat in Mail administration. Signed [callbacks](https://resend.com/docs/webhooks/verify-webhooks-requests) go to /api/mail-events. Preserve raw request bytes. A gateway must pass only this signed endpoint from the approved provider on staging without exposing other private paths. Provider acceptance, mail-server delivery and observed receipt are different milestones. Review delayed events, bounces, complaints and suppressions. Never replay an accepted job. Record provider evidence before a checked retry.

For each controlled test, correlate reference, sender, recipient, From, Reply-To, DKIM, SPF, DMARC, provider ID, observed inbox time, reply, return thread and shared Sent copy. Target under five minutes. Redact addresses of people, content and headers from shared evidence. External delivery and timing remain unmeasured.
