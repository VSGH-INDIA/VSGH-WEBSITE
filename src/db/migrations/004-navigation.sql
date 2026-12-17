CREATE TABLE redirects(source text PRIMARY KEY,destination text NOT NULL,actor text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),CHECK(source<>destination));
CREATE TABLE route_aliases(document_id uuid REFERENCES documents,path text PRIMARY KEY);
