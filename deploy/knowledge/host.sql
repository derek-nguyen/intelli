BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO intelli_personal_read,intelli_personal_append,studio_app;
GRANT SELECT ON kb_collections,kb_current,kb_revisions,kb_vectors,kb_grants,kb_requests,kb_journal
  TO intelli_personal_read,intelli_personal_append;
GRANT INSERT ON kb_requests TO intelli_personal_append;

CREATE TABLE IF NOT EXISTS agent_tokens (
  id text PRIMARY KEY, name text NOT NULL, hash text UNIQUE NOT NULL,
  writable boolean NOT NULL, expires_at timestamptz NOT NULL
);
GRANT SELECT, INSERT, DELETE ON agent_tokens,kb_grants TO studio_app;
CREATE SCHEMA IF NOT EXISTS personal_web;
REVOKE ALL ON SCHEMA personal_web FROM PUBLIC;
GRANT USAGE ON SCHEMA personal_web TO intelli_personal_web;

CREATE OR REPLACE VIEW personal_web.collection WITH (security_barrier=true) AS
  SELECT revision FROM public.kb_collections
  WHERE owner='personal' AND collection='personal' AND model='personal-markdown-v1' AND NOT stale;
CREATE OR REPLACE VIEW personal_web.notes WITH (security_barrier=true) AS
  SELECT r.id AS "noteId", r.path, r.recorded, r.document->>'title' AS title,
         r.document->>'raw' AS raw, r.document->'library'->>'key' AS key,
         r.document->'library'->>'downloadId' AS id
  FROM public.kb_current c JOIN public.kb_revisions r USING(owner,collection,id,version)
  WHERE c.owner='personal' AND c.collection='personal' AND EXISTS (SELECT FROM personal_web.collection);
GRANT SELECT ON personal_web.collection, personal_web.notes TO intelli_personal_web;
COMMIT;
