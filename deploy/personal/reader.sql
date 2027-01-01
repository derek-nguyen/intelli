-- Run once as administrator after the database migration. Configure LOGIN separately.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'intelli_personal' THEN
    RAISE EXCEPTION 'Wrong database';
  END IF;
END $$;
CREATE ROLE intelli_personal_web NOLOGIN;
GRANT CONNECT ON DATABASE intelli_personal TO intelli_personal_web;
CREATE SCHEMA personal_web;
REVOKE ALL ON SCHEMA personal_web FROM PUBLIC;
GRANT USAGE ON SCHEMA personal_web TO intelli_personal_web;

CREATE VIEW personal_web.collection WITH (security_barrier=true) AS
  SELECT revision FROM public.kb_collections
  WHERE owner='personal' AND collection='personal' AND model='personal-markdown-v1' AND NOT stale;
CREATE VIEW personal_web.notes WITH (security_barrier=true) AS
  SELECT r.id AS "noteId", r.path, r.recorded, r.document->>'title' AS title,
         r.document->>'raw' AS raw, r.document->'library'->>'key' AS key,
         r.document->'library'->>'downloadId' AS id
  FROM public.kb_current c JOIN public.kb_revisions r USING(owner,collection,id,version)
  WHERE c.owner='personal' AND c.collection='personal' AND EXISTS (SELECT FROM personal_web.collection);
GRANT SELECT ON personal_web.collection, personal_web.notes TO intelli_personal_web;
COMMIT;
