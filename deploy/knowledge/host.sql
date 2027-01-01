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
-- Only the authenticated host can operate on files. The socket reader keeps
-- its original two views and never receives the attachment schema.
CREATE SCHEMA IF NOT EXISTS attachments;
REVOKE ALL ON SCHEMA attachments FROM PUBLIC;
GRANT USAGE ON SCHEMA attachments TO studio_app;
CREATE OR REPLACE VIEW attachments.parents WITH (security_barrier=true) AS
  SELECT "noteId" AS note, raw FROM personal_web.notes;
GRANT SELECT ON attachments.parents TO studio_app;

CREATE TABLE IF NOT EXISTS attachments.files (
  id uuid PRIMARY KEY, note text NOT NULL, name text NOT NULL, mime text NOT NULL,
  size int NOT NULL CHECK (size BETWEEN 1 AND 26214400),
  sha256 text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS files_note ON attachments.files(note);
CREATE TABLE IF NOT EXISTS attachments.content (
  id uuid PRIMARY KEY REFERENCES attachments.files ON DELETE CASCADE,
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 26214400)
);
-- The latest receipt defines the current set version even after a removal.
CREATE TABLE IF NOT EXISTS attachments.receipts (
  actor text NOT NULL, request text NOT NULL, fingerprint text NOT NULL,
  note text NOT NULL, version int NOT NULL, id uuid NOT NULL,
  PRIMARY KEY (actor, request), UNIQUE(note, version)
);
CREATE TABLE IF NOT EXISTS attachments.parts (
  actor text NOT NULL, request text NOT NULL, fingerprint text NOT NULL,
  position int NOT NULL, bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 16384),
  created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor, request, position)
);
CREATE INDEX IF NOT EXISTS parts_created ON attachments.parts(created);
GRANT SELECT, INSERT ON attachments.files, attachments.content, attachments.receipts, attachments.parts TO studio_app;
GRANT DELETE ON attachments.files, attachments.parts TO studio_app;
COMMIT;
