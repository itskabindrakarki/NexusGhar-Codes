-- Voluntary profile content only. Existing accounts keep their photo and all other fields.
ALTER TABLE profiles ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(details) = 'object');
CREATE TABLE profile_features (
  profile_id integer NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  startup_id integer NOT NULL REFERENCES startups(id) ON DELETE CASCADE,
  PRIMARY KEY (profile_id, startup_id)
);
CREATE INDEX profile_features_startup_idx ON profile_features(startup_id);
CREATE INDEX follows_target_idx ON follows(target);
