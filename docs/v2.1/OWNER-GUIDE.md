# Owner guide

This walkthrough uses fictional local records. The current public website still shows correspondence options. Staff and customer sign-in, online forms and mail must be activated separately. Never use a real person's information for practice.

## Your team

| Person                           | Authority                                                                                                                                                       |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrator                    | Invite and revoke people, edit, publish approved releases, manage leads, customer work and queue exceptions. Use a second administrator for your own access.    |
| Editor                           | Draft, preview, upload, submit and restore a revision as a new draft.                                                                                           |
| Technical and business reviewers | Each evaluates the exact revision from their own account. They can request changes and add a note. They must be different people and neither can be the author. |
| Publisher                        | Approve another person's media, publish reviewed revisions, withdraw or roll back.                                                                              |
| Operator                         | Read assigned enquiries, update follow-ups, assigned projects and support conversations. A reassigned record leaves the former queue.                           |
| Auditor                          | Check audit history. No editorial, lead or customer authority.                                                                                                  |
| Customer and manager             | Use only their organisation's portal. A manager can authorize a verified member and maintain permitted customer records. Staff access is separate.              |

## Twelve tasks for acceptance

AC01 covers steps 1 and 12. AC02 and AC03 cover steps 2–3 and 5. AC04 covers steps 4–5, AC05 step 6, AC06 step 7 and AC07 step 8. AC08 covers steps 9–10 and AC09 step 11. AC10 requires the whole walkthrough by a non-developer. On staging use the approved isolated mailbox for step 7. Only an authorized live test can prove company receipt.

[Phone dashboard](images/phone.jpg) · [Phone editor](images/phone-editor.jpg) · [Editing limits and protected settings](README.md#what-the-owner-can-change)

**1. Sign in.** Use the company-provided address ending in /admin. Select **Continue with company sign-in**, choose the company identity and complete MFA. Check your role and environment. Use only protected staging for this exercise. If access is denied, check the invited address and ask a second administrator to verify access. Recover a lost factor with the identity provider. Sign out and sign in again for a fresh access change or export.

![Staff dashboard with publishing and operations shortcuts](images/dashboard.jpg)

Open **Staff access** and invite the two assigned employees using their verified addresses. Select operator and share the normal staff sign-in link through the company channel. Invitations expire after 72 hours. Cancel an incorrect invitation. Check both users have signed in and are active before assigning. To offboard, remove Active and choose **Update access and revoke sessions**. Recover open leads from Unassigned and check outstanding projects, tickets and agreements.

**2. Upload an image.** Open **Upload media**. Search first. Supply a new single-frame JPEG, PNG, WebP or AVIF under 850 KB and 16 megapixels, source and permission details, and alternative text describing its purpose. Save. The quarantined image needs a second publisher or administrator to check the derivative and rights and save approval. A rejected upload may need resizing or re-encoding. Correct quarantined details before approval. Keep originals private.

![Approved synthetic network image and usage history](images/media.jpg)

**3. Edit privately.** Select **Edit homepage**. Compare the draft and published numbers. Keep Enterprise Networking and IT Infrastructure visible. Change Summary, choose the approved Image, check Alt and adjust Focus X and Y as percentages. Other uses keep their previous image. Set Primary Label and retain the survey destination. Use the secondary page selector for the other action. Save and wait for the revision number. Unsaved edits also try to save after 12 seconds. If another person saved first, keep a private copy of your change, reload the newest version, compare and reapply only what is missing.

Choose **Preview this revision**, try Full width, Tablet and Mobile and check the crop, labels and next section. Use **Exit preview**. In a signed-out window verify the old page is still public. Preview links are private and expire. Return through Website if the preview expires.

![Mobile preview of an unpublished change](images/preview-mobile.jpg)

**4. Add a service.** Select **Add service** or **Services → New service**. On staging enter “VSGH UAT – Office Network Setup” and a unique lowercase slug with hyphens. Enter summary, scope, deliverables and exclusions, one item per line. Create the draft. Open it to add questions and answers, relevant industries, related services, enquiry action, image, owner, evidence and search text. Duplicate as draft is available for similar work. Keep Enquiry only unless approved coverage, owner and evidence support Available. Planned and unavailable entries stay private.

![Staging service form before draft creation](images/service.jpg)

**5. Review and publish.** Save, preview and submit the service. Give the named technical and business reviewers the document and revision number. They open **Review changes**, review the same revision and approve or request changes. A change needs new decisions. The administrator or publisher checks both approvals, ticks **Confirm public change** and chooses **Publish**. Check the direct URL and service listing signed out.

Return to the homepage. In Featured, filter by the service name and select it. Keep at most eight entries and move the preferred entries up using the keyboard or pointer. Services must immediately follow the hero. Repeat both reviews and publication. Check both screen sizes signed out. If a refresh is pending, use **Retry refresh** in Version history before declaring success. Changing Page slug after publication creates a redirect. Before withdrawing a service, first publish replacements for its links. Confirm the previous and current URLs after restoration.

**6. Test intake.** On the approved service page choose **Request a Site Survey**. Check the service and type, add controlled business details, review the privacy notice and consent, then submit. Save the displayed reference. On a transport error retry unchanged. Use **Start a new enquiry** for changed details. Repeat through **Request a Quote**. Expect different references. No receipt means storage has not been confirmed. Never provide secrets or private network drawings.

**7. Check the actual inbox.** Close admin. Open the delegated company inbox. Check each reference has one intake message with the correct type, service and staff link. Record arrival time and spam placement. Open the link, authenticate and match the reference. Compose from the company identity to the authorized test contact, check From and To, send one approved response and confirm arrival. Do not forward the internal link or private notes. This human step is outstanding.

If either message is missing, check **Notifications** and search the inbox and quarantine by reference. Check worker time and the provider reference. An accepted alert can still bounce. Escalate missing or delayed alerts through the independent contact channel. Only requeue after the provider check described in [Mail setup](MAIL-SETUP.md).

![Synthetic queue with worker state and delivery stages](images/health.jpg)

**8. Assign and follow up.** Open **Open enquiries**, search by reference, then open the record. Check consent, service, history and delivery. Choose Assigned, find employee A by name, set tomorrow's follow-up in IST, add an internal reason and save. Check A's My work. Reassign to B with a reason, update the stage and check A's old link no longer reveals it. Review Activity. Use Due today and Overdue each morning. A loss or reopening requires a note. An approved support request can close without a quotation.

![Lead detail with a named employee, due date and internal note](images/lead.jpg)

**9. Convert once.** Open **Customers**, search for the organisation before creating it and record its nominated contact. Authorize the approved customer email. Grant manager status only by agreement. Return to the qualified or won enquiry, choose organisation and active owner, enter only agreed customer-facing scope, dates and next step, then **Create project**. The lead now links to the project. Update progress and add a milestone. Use the completion summary when finishing. Case studies are separate public records.

![Private project progress and handover controls](images/project.jpg)

On the project upload a plain PDF or UTF-8 text file up to 800 KB. A different administrator checks, scans and releases the version. Verify the customer can download it. New uploads remain private pending release. Withdrawing the active file removes access. Record agreed maintenance coverage and dates in Customers. Visit entries are customer-visible.

**10. Resolve a ticket.** An approved portal member opens the ticket. In **Support**, filter by status or search, assign the responsible person and set priority. Use **Internal note** for triage. Choose **Reply to customer**, review the message and confirm its audience before sending. Use Waiting for requested information. Resolve with a public explanation. Close or reopen when appropriate. Check the customer sees the resolution, never the private note, and a second customer cannot open the first organisation's records. Revoke a test member and revisit the link.

![Separate staff notes and customer conversation](images/ticket.jpg)

**11. Recover the homepage.** In **Version history** check dates, editor, fields, images, release and review information. Preview the earlier revision. **Restore** copies a version to a new draft for editing and fresh approval. For immediate reversal select a previously published Prior revision, confirm and choose **Rollback**. Check the old photo, links and text signed out. Return to the newer version the same way. If a dependency is missing or expired, repair and approve it before retrying. Verify both enquiries, the project and ticket still exist. Database restoration belongs to operations.

![Homepage revision controls, review decisions and image history](images/history.jpg)

**12. Sign out.** Confirm sign-out and reopen a private link. Expect sign-in. Record the actual environment, date, each step's outcome, any assistance needed and unresolved problems in protected evidence. A non-developer must repeat the exercise independently. [Acceptance](ACCEPTANCE.md) distinguishes the local role rehearsal from human sign-off.
