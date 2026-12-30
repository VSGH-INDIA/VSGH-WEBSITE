-- Only the loopback adapter writes envelope copies. Hosted mail stays with the provider.
CREATE TABLE local_delivery(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id uuid NOT NULL, recipient text NOT NULL,
 sender text NOT NULL, subject text NOT NULL, body text NOT NULL, thread text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), unique(message_id,recipient)
);
ALTER TABLE local_letters ADD COLUMN parent_version int;
CREATE TABLE mail_sync (principal uuid REFERENCES principals,box text REFERENCES mailboxes,checked timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(principal,box));
CREATE TABLE mail_state (principal uuid PRIMARY KEY REFERENCES principals,workspace text NOT NULL CHECK(workspace IN ('cms','mail')));
CREATE UNIQUE INDEX one_open_send ON mail_actions(box,target) WHERE outcome='Checking' AND target<>'';
