# Local owner demonstration on macOS

Use the browser opened by the launcher. Start at [Staff sign-in](http://127.0.0.1:4210/admin/login), choose **Continue with company sign-in**, choose **VSGH single sign-on**, then choose **Leela Rao**. This account is a fictional administrator. No real password, MFA prompt or external account is needed. The signed test issuer simulates MFA. Never enter real customer details, keys or production passwords.

Open the [12-step walkthrough](http://127.0.0.1:4210/demo) in another tab. Each task opens the working screen. Expand its rehearsal image to compare the result. Only you can record human acceptance. The capture inbox cannot send or receive external mail.

## Start, reopen and stop

From the repository on this Mac, use Node 24 with npm, OpenSSL and Python 3. Leave local environment files out of the checkout. The launcher installs missing application and verification dependencies using their lockfiles. An initial start needs network access for any uncached packages. Allow the build and database to finish before opening a second instance.

| Command               | Behaviour                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run demo:start`  | Starts or reopens the demo in your default browser. A macOS user service runs separately from the shell.                                                            |
| `npm run demo:open`   | Pairs the current default browser and opens the login screen again. Use after clearing cookies or seeing a pairing notice.                                          |
| `npm run demo:status` | Reports whether the local service is responding.                                                                                                                    |
| `npm run demo:stop`   | Stops the web app, capture worker, test issuer and PostgreSQL, then unloads this demo service. Saves the database, recorded practice changes and messages.          |
| `npm run demo:check`  | Runs a separate Chromium session for dashboard navigation and identity checks. Requires Playwright Chromium. Uses the running demo and writes normal access audits. |

Closing a tab or terminal does not stop the demo. A logout or restart of macOS ends the current login session. Run the start command again to resume. A restart invalidates staff sessions and rotates the local pairing key. A second start while already running reopens the current build. Stop and start if you need a new build.

This demo stores private files in the current Mac account's Library → Application Support → VSGH → owner-demo-21 directory, outside Git. Keep that directory private. The launcher opens **Open VSGH.html**, which pairs the browser by posting a local access key. To pair a different browser, open this same file in it. Do not share the file, the cookies or the directory. A paired browser can choose any test role and read the local inbox even after CMS sign-out. Stop the demo when leaving a shared Mac. The public pages and fictional forms are reachable from other processes on this Mac. All network listeners bind to 127.0.0.1. Browser access uses port 4210. Ports 4211, 4212 and 54219 are reserved for the internal app, signed issuer and database.

## Switch accounts

Save your work, choose [Sign out](http://127.0.0.1:4210/api/auth/signout) and confirm. Reopen the staff or customer sign-in link below. Tabs in one browser profile share the active sign-in. Reload other tabs after changing accounts. To compare roles side by side use separate paired browser profiles.

| Account                    | What to try                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Leela Rao                  | Owner. Save, submit, publish reviewed work, manage staff, assign leads, convert a project and roll back.                   |
| Ravi Menon                 | Approve a photo uploaded by someone else.                                                                                  |
| Vikram Nair and Meera Shah | Approve the same submitted revision as technical and business reviewers respectively. A new edit requires fresh approvals. |
| Ananya Iyer and Kabir Sen  | Check assigned enquiries and projects before and after reassignment.                                                       |
| Tara Das and Ishaan Ghosh  | Compare editor and auditor permissions.                                                                                    |
| Nisha Varma and Amar Roy   | Sign in through the portal to compare Orchid Looms and Prism Cartons. Each sees only the corresponding organisation.       |

## Local links

- [Public website](http://127.0.0.1:4210/) · [IT solutions](http://127.0.0.1:4210/it-solutions) · [Industries](http://127.0.0.1:4210/industries) · [Site survey](http://127.0.0.1:4210/contact?enquiry=network-site-survey) · [Quotation](http://127.0.0.1:4210/contact?enquiry=network-rfq) · [Technical support](http://127.0.0.1:4210/contact?enquiry=technical-support)
- [Staff login](http://127.0.0.1:4210/admin/login) · [Dashboard](http://127.0.0.1:4210/admin) · [Website records](http://127.0.0.1:4210/admin/content) · [Homepage editor](http://127.0.0.1:4210/admin/edit?path=%2F) · [Version history](http://127.0.0.1:4210/admin/edit?path=%2F#history)
- [Services](http://127.0.0.1:4210/admin/services) · [New service](http://127.0.0.1:4210/admin/services?create=1#new-service) · [Business divisions](http://127.0.0.1:4210/admin/divisions) · [Industries](http://127.0.0.1:4210/admin/industries) · [Case studies](http://127.0.0.1:4210/admin/projects) · [Partners](http://127.0.0.1:4210/admin/partners) · [Insights](http://127.0.0.1:4210/admin/insights) · [Careers](http://127.0.0.1:4210/admin/careers)
- [Media](http://127.0.0.1:4210/admin/media) · [Navigation](http://127.0.0.1:4210/admin/navigation) · [SEO](http://127.0.0.1:4210/admin/seo) · [Reviews](http://127.0.0.1:4210/admin/content?state=IN_REVIEW) · [Publishing](http://127.0.0.1:4210/admin/publishing) · [Site settings](http://127.0.0.1:4210/admin/settings)
- [Enquiries](http://127.0.0.1:4210/admin/enquiries) · [Customers and agreements](http://127.0.0.1:4210/admin/customers) · [Private projects](http://127.0.0.1:4210/admin/work) · [Support tickets](http://127.0.0.1:4210/admin/support) · [Customer portal](http://127.0.0.1:4210/portal)
- [Local inbox](http://127.0.0.1:4210/demo/inbox) · [Worker and queue](http://127.0.0.1:4210/admin/notifications) · [Staff access](http://127.0.0.1:4210/admin/users) · [Audit history](http://127.0.0.1:4210/admin/audit)

## Practice notes

Use a unique service slug each time. To practice replacement without a new upload, select the approved campus-switch image from the rehearsal. The original release is revision 1. After rollback, the latest working draft may still show the replacement. Check the public site and the published revision number to see what visitors see. Save a new revision before submitting changes. Choose **Rollback** to reinstate an earlier published version or **Restore** to create an editable draft.

For enquiries, use a fictional address such as visitor@example.invalid. Wait a few seconds and refresh the local inbox. Open the matching message to reach the staff record. The local worker uses the ordinary outbox and a file capture transport. PROVIDER_ACCEPTED with a local reference means a file was captured. This does not demonstrate external delivery. Normal rate limits apply. If throttled, wait for the ten-minute window to reset.

The automated rehearsal is a one-time **writing** check on a fresh local release. It publishes fictional content, performs both submissions, creates a project and ticket and restores the original homepage. Do not repeat it over manual edits. Normal startup does not run it. Store any personal acceptance notes separately from the automated screenshots.

## What was verified on this Mac

On 23 December 2026 the browser rehearsal completed all twelve steps using the local test accounts. The published homepage went from revision 1 to 3 and back to 1. The demonstration service remained published locally. Both enquiry references, the ticket identifier and the revision numbers are recorded in `journey.json` in the private demo directory. The twelve screenshots are visible in the paired browser under **View the completed rehearsal step**.

The separate isolated regression run passed 91 unit and integration tests, 20 desktop and mobile browser tests and 8 accessibility tests. It checked 51 routes at six viewport sizes and verified restoration of 33 database tables. The local verification log is kept in the private demo directory under `evidence/log`.

The repeatable navigation check uses a separate browser context for each account. It clicks each visible staff dashboard link, checks the target and verifies that a new tab requires authentication after sign-out. This includes both sidebar links and quick actions with the same destination. The private `navigation*.json` files list the links exercised for each staff account. The two portal accounts are checked against their fictional organisations.

These records describe automated checks. Owner acceptance, external email delivery and production release remain outstanding.
