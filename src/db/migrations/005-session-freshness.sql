ALTER TABLE sessions ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE reviews ADD CONSTRAINT reviews_unique_reviewer UNIQUE (document_id,version,actor);
CREATE INDEX enquiry_status_date ON enquiries(status,created_at DESC);
CREATE INDEX tickets_by_tenant ON tickets(tenant_id,created_at DESC);
CREATE INDEX actor_sessions ON sessions("userId");
