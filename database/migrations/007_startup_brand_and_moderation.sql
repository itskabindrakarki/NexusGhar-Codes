-- A removed startup can only be released by staff. The owner's archive
-- control is independent and cannot revive a moderated listing.
ALTER TABLE startups ADD COLUMN problem text NOT NULL DEFAULT '',
 ADD COLUMN removed_at timestamptz,
 ADD CONSTRAINT removed_inactive CHECK (removed_at IS NULL OR (archived AND NOT showcase AND NOT funding));
ALTER TABLE accounts ADD COLUMN staff_suspended boolean NOT NULL DEFAULT false CHECK (NOT staff_suspended OR (suspended AND legacy_owner IS NULL));
ALTER TABLE audit ADD COLUMN reason text;
CREATE INDEX audit_subject ON audit(subject,id DESC);
CREATE SEQUENCE startup_logo_versions;
CREATE TABLE startup_logos (
 startup_id int PRIMARY KEY REFERENCES startups ON DELETE CASCADE,
 version bigint NOT NULL DEFAULT nextval('startup_logo_versions'),
 content bytea NOT NULL
);
ALTER TABLE startup_drafts ADD COLUMN logo bytea;
CREATE INDEX connections_incoming ON connections(recipient_id,status,updated_at DESC);
CREATE INDEX connections_outgoing ON connections(sender_id,status,updated_at DESC);
