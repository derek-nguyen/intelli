-- Run once as the owner of a new dedicated database, after importing. Supply
-- passwords separately using psql's \password. Leave roles disabled until then.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'intelli_personal' THEN
    RAISE EXCEPTION 'Wrong database';
  END IF;
END $$;
CREATE ROLE intelli_personal_read NOLOGIN;
CREATE ROLE intelli_personal_append NOLOGIN;
REVOKE ALL ON DATABASE intelli_personal FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE intelli_personal TO intelli_personal_read,intelli_personal_append;
GRANT USAGE ON SCHEMA public TO intelli_personal_read,intelli_personal_append;
GRANT SELECT ON kb_collections,kb_current,kb_revisions,kb_vectors,kb_grants,kb_requests,kb_journal
  TO intelli_personal_read,intelli_personal_append;
GRANT INSERT ON kb_requests TO intelli_personal_append;
COMMIT;
