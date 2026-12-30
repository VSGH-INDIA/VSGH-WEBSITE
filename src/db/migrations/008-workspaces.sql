-- Empty seats are shown by the three-row register even during disaster recovery.
CREATE TABLE principals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), issuer text NOT NULL, subject text NOT NULL,
 name text NOT NULL, email text NOT NULL, enabled boolean NOT NULL DEFAULT true,
 mail_admin boolean NOT NULL DEFAULT false, settings jsonb NOT NULL DEFAULT '{}',
 last_login timestamptz, graph_id text UNIQUE, graph_cache bytea, sync_at timestamptz,
 UNIQUE(issuer,subject), UNIQUE(issuer,email), CHECK(lower(email)=email)
);
INSERT INTO principals(issuer,subject,name,email)
 SELECT issuer,subject,coalesce(display_name,subject),lower(work_email) FROM staff WHERE active AND verified_at IS NOT NULL AND work_email IS NOT NULL;
CREATE TABLE owner_seats (
 seat smallint PRIMARY KEY CHECK(seat BETWEEN 1 AND 3), principal uuid UNIQUE NOT NULL REFERENCES principals,
 suspended boolean NOT NULL DEFAULT false, replacement uuid UNIQUE REFERENCES principals,
 proposed_by uuid REFERENCES principals, CHECK(replacement<>principal)
);
CREATE VIEW seat_register AS SELECT n AS position,s.* FROM generate_series(1,3) n LEFT JOIN owner_seats s ON s.seat=n;
CREATE TABLE mailboxes (
 id text PRIMARY KEY CHECK(id ~ '^[a-z][a-z0-9._-]{0,62}$'), name text NOT NULL, address text NOT NULL UNIQUE,
 signature text NOT NULL, provider_id text UNIQUE, state text NOT NULL DEFAULT 'Requested' CHECK(state IN ('Requested','Provisioned','Tested','Active','Suspended')),
 CHECK(address=id||'@vsghindia.com')
);
CREATE TABLE delegations (
 principal uuid REFERENCES principals, box text REFERENCES mailboxes, manage boolean NOT NULL, send_as boolean NOT NULL,
 verified_at timestamptz, evidence text, PRIMARY KEY(principal,box)
);
CREATE TABLE access_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace text NOT NULL CHECK(workspace IN ('cms','mail')), issuer text NOT NULL,
 email text NOT NULL, name text NOT NULL, department text NOT NULL, responsibility text NOT NULL, proposed text, verified_subject text,
 approved text, seat smallint CHECK(seat between 1 and 3), state text NOT NULL CHECK(state IN ('Verify','Pending','Provisioning','Failed','Invited','Active','Declined','Expired','Suspended','Revoked')),
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days', created_at timestamptz NOT NULL DEFAULT now(), actor text, evidence text
);
CREATE UNIQUE INDEX pending_workspace ON access_requests(issuer,email,workspace) WHERE state IN ('Verify','Pending','Provisioning','Invited','Failed');
CREATE UNIQUE INDEX pending_seat ON access_requests(seat) WHERE state IN ('Provisioning','Invited','Failed');
CREATE TABLE local_letters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), box text NOT NULL REFERENCES mailboxes, folder text NOT NULL,
 thread text NOT NULL, sender text NOT NULL, recipients text[] NOT NULL, cc text[] NOT NULL DEFAULT '{}', bcc text[] NOT NULL DEFAULT '{}',
 subject text NOT NULL, body text NOT NULL, html text, unread boolean NOT NULL DEFAULT true, flagged boolean NOT NULL DEFAULT false, files jsonb NOT NULL DEFAULT '[]',
 actor uuid REFERENCES principals, reply_to text, parent text, lead uuid REFERENCES enquiries ON DELETE SET NULL,
 version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX local_folder ON local_letters(box,folder,created_at DESC);
CREATE TABLE mail_actions(id uuid PRIMARY KEY, principal uuid NOT NULL REFERENCES principals, box text NOT NULL REFERENCES mailboxes,
 target text, outcome text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE thread_links(box text REFERENCES mailboxes,thread text,lead uuid UNIQUE REFERENCES enquiries ON DELETE CASCADE,PRIMARY KEY(box,thread));
CREATE TABLE service_senders(id text PRIMARY KEY CHECK(id IN ('notifications','enquiries')), footer text NOT NULL, active boolean NOT NULL DEFAULT false, evidence text);
ALTER TABLE outbox DROP CONSTRAINT outbox_event_kind_check, DROP CONSTRAINT outbox_check,
 ADD COLUMN access_request uuid REFERENCES access_requests, ADD COLUMN service_target text,
 ADD CHECK(event_kind IN ('INTAKE','ASSIGNMENT','TICKET','RECEIPT','INVITE','TEST','SECURITY')),
 ADD CHECK((event_kind='TICKET' AND ticket_id IS NOT NULL AND enquiry_id IS NULL) OR
 (event_kind IN ('INTAKE','ASSIGNMENT','RECEIPT') AND enquiry_id IS NOT NULL AND ticket_id IS NULL) OR
 (event_kind='INVITE' AND access_request IS NOT NULL) OR (event_kind IN ('TEST','SECURITY') AND service_target IS NOT NULL));
