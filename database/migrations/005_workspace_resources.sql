-- Team resource notes share the same access rules as team updates.
ALTER TABLE work DROP CONSTRAINT work_kind_check;
ALTER TABLE work ADD CONSTRAINT work_kind_check
 CHECK(kind IN ('milestone','task','validation','update','feedback','resource'));
CREATE INDEX work_assigned_tasks ON work(assignee,due) WHERE kind='task';

-- One unpublished draft per general profile. Never joined to the public directory.
CREATE SEQUENCE startup_draft_versions AS integer;
CREATE TABLE startup_drafts (
 owner_id int PRIMARY KEY REFERENCES profiles,
 draft jsonb NOT NULL, version int NOT NULL DEFAULT nextval('startup_draft_versions')
);
