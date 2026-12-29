-- 0.1.0 created the following six reserved test users in ONE transaction.
-- Require the complete set with matching timestamps and original roles. Do
-- not make a decision from an email domain, a name or a company name alone.
-- Keep all prior rows and files so an operator can recover any work.
CREATE TEMP TABLE nx_retired ON COMMIT DROP AS
WITH expected(email, role) AS (
  VALUES ('mira@example.test','general'), ('asha@example.test','general'),
         ('anil@example.test','general'), ('mentor@example.test','mentor'),
         ('investor@example.test','investor'), ('admin@example.test','admin')
), candidates AS (
  SELECT a.id,a.created_at FROM accounts a
  JOIN expected e ON e.email=a.email
  JOIN profiles p ON p.account_id=a.id AND p.role=e.role
  WHERE a.verified_at=a.created_at
)
SELECT id FROM candidates WHERE created_at IN (
  SELECT created_at FROM candidates GROUP BY created_at HAVING count(*)=6
);
CREATE TEMP TABLE nx_retired_profiles ON COMMIT DROP AS
  SELECT id FROM profiles WHERE account_id IN (SELECT id FROM nx_retired);

UPDATE accounts SET suspended=true WHERE id IN (SELECT id FROM nx_retired);
UPDATE sessions SET revoked_at=now() WHERE revoked_at IS NULL
  AND profile_id IN (SELECT id FROM nx_retired_profiles);
UPDATE email_tokens SET expires_at=now() WHERE account_id IN (SELECT id FROM nx_retired);
UPDATE startups SET archived=true,showcase=false,funding=false
  WHERE owner_id IN (SELECT id FROM nx_retired_profiles);
UPDATE memberships SET ended_at=now() WHERE ended_at IS NULL AND
  (profile_id IN (SELECT id FROM nx_retired_profiles) OR
   startup_id IN (SELECT id FROM startups WHERE owner_id IN (SELECT id FROM nx_retired_profiles)));
UPDATE connections SET status='closed' WHERE status IN ('pending','shortlisted','accepted')
  AND (sender_id IN (SELECT id FROM nx_retired_profiles) OR
       recipient_id IN (SELECT id FROM nx_retired_profiles));
UPDATE grants SET revoked_at=now() WHERE revoked_at IS NULL AND
  (recipient_id IN (SELECT id FROM nx_retired_profiles) OR
   document_id IN (SELECT id FROM documents WHERE owner_id IN (SELECT id FROM nx_retired_profiles)));

-- Active profiles include admins and applicants waiting for approval.
-- The public member directory has stricter visibility rules.
CREATE VIEW active_profiles AS
 SELECT p.* FROM profiles p JOIN accounts a ON p.account_id=a.id WHERE NOT a.suspended;
