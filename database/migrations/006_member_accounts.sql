-- The earliest profile keeps the original login. Preserve every extra profile's
-- id, activity and relationships while it waits for a new verified contact.
ALTER TABLE accounts ALTER COLUMN email DROP NOT NULL,
 ADD COLUMN phone text UNIQUE CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
 ADD COLUMN legacy_owner int REFERENCES accounts;
ALTER TABLE accounts ADD CONSTRAINT one_login CHECK (
 (legacy_owner IS NULL AND num_nonnulls(email,phone)=1) OR
 (legacy_owner IS NOT NULL AND email IS NULL AND phone IS NULL AND suspended AND verified_at IS NULL));
CREATE UNIQUE INDEX accounts_email_ci ON accounts(lower(btrim(email))) WHERE email IS NOT NULL;
DO $$
DECLARE extra record; reserved int;
BEGIN
 FOR extra IN SELECT id,account_id FROM profiles p WHERE EXISTS
    (SELECT 1 FROM profiles first WHERE first.account_id=p.account_id AND first.id<p.id)
 LOOP
   INSERT INTO accounts (legacy_owner,suspended,password_hash) VALUES (extra.account_id,true,'disabled') RETURNING id INTO reserved;
   UPDATE sessions SET revoked_at=now() WHERE profile_id=extra.id AND revoked_at IS NULL;
   UPDATE profiles SET account_id=reserved WHERE id=extra.id;
 END LOOP;
END $$;
ALTER TABLE profiles ADD CONSTRAINT one_profile_per_account UNIQUE(account_id);
CREATE TABLE contact_codes (
 account_id int REFERENCES accounts ON DELETE CASCADE, purpose text NOT NULL,
 destination text NOT NULL, digest text NOT NULL, attempts int NOT NULL DEFAULT 0,
 sent_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 PRIMARY KEY(account_id,purpose));
CREATE INDEX contact_code_time ON contact_codes(expires_at);

-- Private identity images are encrypted with the application file key.
-- These rows are temporary and are never joined to directory or profile APIs.
UPDATE profiles SET status='rejected', evidence='', review_note='Please resubmit with a photo and an identity document.'
 WHERE status='pending' AND role<>'admin';
CREATE TABLE identity_files (
 profile_id int NOT NULL REFERENCES profiles, kind text NOT NULL CHECK(kind IN ('portrait','citizenship','passport','license')),
 content bytea NOT NULL, expires_at timestamptz NOT NULL DEFAULT now()+interval '7 days',
 PRIMARY KEY(profile_id,kind));
CREATE INDEX identity_expiry ON identity_files(expires_at);

CREATE INDEX follow_targets ON follows(target,profile_id);
CREATE TABLE peer_reviews (
 mentor_id int REFERENCES profiles, author_id int REFERENCES profiles,
 stars int NOT NULL CHECK(stars BETWEEN 1 AND 5),note text NOT NULL DEFAULT '',
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(mentor_id,author_id),
 CHECK(mentor_id<>author_id));
-- A completed mentorship takes precedence over a community rating by the same person.
CREATE VIEW mentor_feedback AS
 SELECT DISTINCT ON (mentor_id,author_id) * FROM (
 SELECT mentor_id,author_id,stars,note,created_at,true AS mentored, connection_id FROM reviews
 UNION ALL SELECT mentor_id,author_id,stars,note,created_at,false,NULL FROM peer_reviews
 ) AS feedback ORDER BY mentor_id,author_id,mentored DESC,created_at DESC,connection_id DESC;

-- Personal conversations never grant startup, meeting or document access.
CREATE TABLE direct_chats (
 id serial PRIMARY KEY, sender_id int NOT NULL REFERENCES profiles, recipient_id int NOT NULL REFERENCES profiles,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), CHECK(sender_id<>recipient_id));
CREATE UNIQUE INDEX one_direct_pair ON direct_chats(least(sender_id,recipient_id),greatest(sender_id,recipient_id));
CREATE INDEX direct_incoming ON direct_chats(recipient_id,updated_at DESC);
CREATE INDEX direct_outgoing ON direct_chats(sender_id,updated_at DESC);
CREATE TABLE direct_messages (
 id serial PRIMARY KEY, chat_id int NOT NULL REFERENCES direct_chats, author_id int NOT NULL REFERENCES profiles,
 body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),read_at timestamptz);
CREATE INDEX by_direct_chat ON direct_messages(chat_id,id DESC);
CREATE INDEX direct_unread ON direct_messages(chat_id,author_id) WHERE read_at IS NULL;
CREATE INDEX project_unread ON messages(connection_id,author_id) WHERE read_at IS NULL;
