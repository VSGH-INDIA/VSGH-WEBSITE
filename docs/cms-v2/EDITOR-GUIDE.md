# Editing and publishing

> Historical 2.0 record. Keep the approved snapshot protected. Use the [2.1 release index](../v2.1/README.md) for current activation, permissions, verification and recovery instructions.

1. Ask the identity administrator to assign your staff role to your provider subject. Sign in at `/admin` using the organization's identity provider and MFA. Initial access requires an operator to run `npm run cms:access -- --subject SUBJECT --role editor --apply` in the correct environment. Use the immutable provider subject.
2. Open Content and select the homepage at `/`. Edit the hero title, description, image description or featured services. Save the draft. The version number changes. A conflict means another person edited the same version. Reload and reapply your intended changes.
3. Open **Preview this revision**. Check the actual page and both calls to action at full width, tablet and mobile sizes. Exit preview to return to the content inventory. The preview link works only for your signed-in session.
4. Select **Submit**. A technical reviewer checks the scope, exclusions and evidence. A different business reviewer checks claims, readiness, rights and coverage. A reviewer may request changes with a note. Editing creates a new revision for review.
5. The publisher opens the approved revision and selects **Publish**. Open the public route in a separate signed-out browser and verify the published copy, links and search metadata. Publishing a service requires eligible readiness. Initial development examples require real owner review before a production release.
6. To roll back, select the document, enter a previously released revision under **Prior revision** and select **Rollback**. To bring prior copy back for editing, choose **Restore** and submit the new draft for review. Check public output after either operation.

![Publisher working with a released homepage revision](../qa/v2-evidence/cms-published.jpg)

Upload supported raster media in Media. Provide reuse rights and an accurate text alternative, then ask a different authorized publisher to review and approve it. Select the approved image in the editor. Use move controls to reorder list entries and blocks. Use the Enquiries area with an operator role to review a lead, assign work, add an internal note or inspect notification state. Handle exports as private customer data.

For a service, industry or project, edit **Canonical path** within the same route family and submit the change for review. Publishing preserves document identity and creates a permanent redirect from the prior path. A withdrawn record removes public access through its old aliases. Open the search preview to inspect the proposed page title, description and canonical address.
