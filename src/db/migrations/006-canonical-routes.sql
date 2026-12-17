CREATE VIEW published_paths AS
  SELECT path, path AS canonical, id FROM documents WHERE published IS NOT NULL AND path LIKE '/%'
  UNION ALL
  SELECT a.path, d.path, d.id FROM route_aliases a JOIN documents d ON d.id=a.document_id WHERE d.published IS NOT NULL;

CREATE FUNCTION reserve_document_path() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.path, 64011));
  IF EXISTS (SELECT 1 FROM route_aliases WHERE path=NEW.path AND document_id<>NEW.id)
     OR EXISTS (SELECT 1 FROM redirects WHERE source=NEW.path) THEN
    RAISE EXCEPTION 'Path is reserved';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reserve_document_path BEFORE INSERT OR UPDATE OF path ON documents
FOR EACH ROW EXECUTE FUNCTION reserve_document_path();
