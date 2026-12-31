-- Existing records remain startups. Companies share listing IDs, logos, jobs and
-- application threads, but have no venture pitch, funding or startup stage.
ALTER TABLE startups ADD COLUMN is_company boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT company_hiring_only CHECK (
   NOT is_company OR (
     stage='' AND solution='' AND problem='' AND visibility='public'
     AND NOT funding AND goal=0 AND NOT showcase AND 'general'=ANY(audience)
   )
 );
CREATE INDEX owner_listings ON startups(owner_id, is_company, id DESC) WHERE removed_at IS NULL;
