ALTER TABLE staff ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
 ADD COLUMN display_name text, ADD COLUMN work_email text, ADD COLUMN verified_at timestamptz;
CREATE UNIQUE INDEX staff_email ON staff(issuer,lower(work_email)) WHERE work_email IS NOT NULL;
CREATE TABLE invitations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),issuer text NOT NULL,email text NOT NULL,display_name text NOT NULL,
 role text CHECK(role IN ('administrator','editor','technical','business','publisher','operator','auditor')), tenant_id uuid REFERENCES tenants, manager boolean NOT NULL DEFAULT false,
 actor text NOT NULL, expires timestamptz NOT NULL DEFAULT now()+interval '72 hours',CHECK((role IS NULL)<>(tenant_id IS NULL)));
CREATE UNIQUE INDEX pending_invite ON invitations(issuer,lower(email),tenant_id) NULLS NOT DISTINCT;
ALTER TABLE enquiries ADD COLUMN employee uuid REFERENCES staff(id), ADD COLUMN version integer NOT NULL DEFAULT 1,
 ADD COLUMN source_id uuid REFERENCES documents, ADD COLUMN source_title text, ADD COLUMN loss_reason text;
CREATE INDEX work_queue ON enquiries(employee,follow_up,status);
ALTER TABLE enquiry_events ADD COLUMN previous_owner uuid REFERENCES staff(id), ADD COLUMN new_owner uuid REFERENCES staff(id), ADD COLUMN due date;
ALTER TABLE customer_projects ADD COLUMN lead uuid UNIQUE REFERENCES enquiries, ADD COLUMN owner_id uuid REFERENCES staff(id),
 ADD COLUMN stage text NOT NULL DEFAULT 'PLANNED' CHECK(stage IN ('PLANNED','ACTIVE','ON_HOLD','COMPLETE')),
 ADD COLUMN starts date, ADD COLUMN ends date, ADD COLUMN milestones text[] NOT NULL DEFAULT '{}',
 ADD COLUMN next_step text, ADD COLUMN completion text, ADD COLUMN version int NOT NULL DEFAULT 1, ADD CHECK(ends>=starts);
ALTER TABLE tenants ADD COLUMN contact text;
CREATE INDEX tenant_by_name ON tenants(lower(trim(name)));
ALTER TABLE agreements ADD COLUMN owner_id uuid REFERENCES staff(id);
ALTER TABLE tickets ADD COLUMN owner_id uuid REFERENCES staff(id), ADD COLUMN priority text NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL','HIGH','URGENT')), ADD COLUMN resolution text, ADD COLUMN version int NOT NULL DEFAULT 1;
ALTER TABLE ticket_messages ADD COLUMN internal boolean NOT NULL DEFAULT false;
CREATE TABLE handovers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),project_id uuid NOT NULL REFERENCES customer_projects,version integer NOT NULL,filename text NOT NULL,bytes bytea NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),state text NOT NULL CHECK(state IN ('QUARANTINED','RELEASED','WITHDRAWN')), UNIQUE(project_id,version));
CREATE UNIQUE INDEX handover_current ON handovers(project_id) WHERE state='RELEASED';
INSERT INTO handovers(project_id,version,filename,bytes,actor,state) SELECT id,1,coalesce(document_name,'handover.txt'),document_bytes,'migration','RELEASED' FROM customer_projects WHERE document_bytes IS NOT NULL;
ALTER TABLE outbox DROP CONSTRAINT outbox_enquiry_id_key, ALTER COLUMN enquiry_id DROP NOT NULL,
 ADD COLUMN ticket_id uuid REFERENCES tickets, ADD COLUMN event_kind text NOT NULL DEFAULT 'INTAKE' CHECK(event_kind IN ('INTAKE','ASSIGNMENT','TICKET')),
 ADD COLUMN employee uuid REFERENCES staff(id), ADD COLUMN event_key text, ADD COLUMN provider_id text UNIQUE,
 ADD COLUMN accepted_at timestamptz, ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN failure text,
 ADD COLUMN first_attempt timestamptz, ADD COLUMN envelope_hash text,
 ADD CHECK((event_kind='TICKET' AND ticket_id IS NOT NULL AND enquiry_id IS NULL) OR (event_kind<>'TICKET' AND enquiry_id IS NOT NULL AND ticket_id IS NULL));
UPDATE outbox SET event_key='intake:'||enquiry_id, first_attempt=CASE WHEN attempts>0 THEN created_at END,
 state=CASE WHEN state='DELIVERED' THEN 'LEGACY_UNVERIFIED' ELSE state END;
ALTER TABLE outbox ALTER COLUMN event_key SET NOT NULL, ADD UNIQUE(event_key);
CREATE UNIQUE INDEX one_intake ON outbox(enquiry_id) WHERE event_kind='INTAKE';
CREATE TABLE mail_events(event_id text PRIMARY KEY,provider_id text NOT NULL,event_type text NOT NULL,occurred_at timestamptz NOT NULL,received_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX provider_events ON mail_events(provider_id);
CREATE TABLE suppressions(address_hash text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE operations(key text PRIMARY KEY,updated_at timestamptz NOT NULL DEFAULT now(),status text NOT NULL);
CREATE TABLE publication_checks(release_id uuid PRIMARY KEY REFERENCES releases, path text NOT NULL,refreshed_at timestamptz);
CREATE TABLE dependencies(document_id uuid REFERENCES documents, target uuid REFERENCES documents, PRIMARY KEY(document_id,target));
CREATE TABLE media_sizes(media_id uuid REFERENCES media,width integer NOT NULL, bytes bytea NOT NULL, PRIMARY KEY(media_id,width));
ALTER TABLE memberships ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
ALTER TABLE reviews ADD COLUMN reviewer_staff uuid REFERENCES staff(id);
ALTER TABLE outbox ADD COLUMN recipient_hash text;
