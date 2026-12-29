CREATE TABLE accounts (
 id serial PRIMARY KEY, email text UNIQUE NOT NULL, password_hash text NOT NULL,
 verified_at timestamptz, suspended boolean NOT NULL DEFAULT false,
 plan text NOT NULL DEFAULT 'free' CHECK(plan IN ('free','plus','team')),
 created_at timestamptz DEFAULT now()
);
CREATE TABLE profiles(
 id serial PRIMARY KEY, account_id int REFERENCES accounts NOT NULL,
 role text NOT NULL CHECK(role IN ('general','mentor','investor','admin')),
 name text NOT NULL, heading text DEFAULT '', city text DEFAULT '', bio text DEFAULT '',
 skills text[] NOT NULL DEFAULT '{}', interests text[] NOT NULL DEFAULT '{}',
 hours integer DEFAULT 0, available boolean DEFAULT true, focus text DEFAULT '',
 achievements jsonb NOT NULL DEFAULT '[]', certificates jsonb NOT NULL DEFAULT '[]',
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','pending','approved','rejected','revoked')),
 review_note text DEFAULT '', evidence text DEFAULT '', expires_at timestamptz,
 UNIQUE(account_id,role)
);
CREATE VIEW directory AS SELECT p.id,p.account_id,p.role,p.name,p.heading,p.city,p.bio,p.skills,p.interests,p.hours,p.available,p.focus,p.achievements,p.certificates,
 p.status='approved' AND (p.expires_at IS NULL OR p.expires_at>now()) AS approved
 FROM profiles p JOIN accounts a ON a.id=p.account_id
 WHERE NOT a.suspended AND a.verified_at IS NOT NULL AND p.role<>'admin'
 AND (p.role='general' OR p.status='approved' AND (p.expires_at IS NULL OR p.expires_at>now()));
CREATE TABLE sessions(
 id uuid PRIMARY KEY, profile_id int NOT NULL REFERENCES profiles, generation integer NOT NULL DEFAULT 1,
 refresh_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, created_at timestamptz DEFAULT now()
);
CREATE TABLE spent_tokens(token_hash text PRIMARY KEY, session_id uuid REFERENCES sessions ON DELETE CASCADE);
CREATE TABLE email_tokens(digest text PRIMARY KEY, account_id int NOT NULL REFERENCES accounts,
 purpose text NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE categories (name text PRIMARY KEY);
INSERT INTO categories VALUES ('Agriculture'),('Tourism'),('Travel'),('Education'),('Health & fitness'),('Fintech'),('Clean energy'),('Commerce'),('Logistics'),('Software'),('Other');
CREATE TABLE startups(
 id serial PRIMARY KEY,owner_id int NOT NULL REFERENCES profiles,name text NOT NULL, category text REFERENCES categories NOT NULL,
 city text NOT NULL,summary text NOT NULL,solution text NOT NULL,stage text NOT NULL,
 visibility text NOT NULL CHECK(visibility IN ('public','private','invite')),
 audience text[] NOT NULL,showcase boolean NOT NULL DEFAULT false,archived boolean NOT NULL DEFAULT false,
 funding boolean NOT NULL DEFAULT false,goal bigint NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE memberships(startup_id int REFERENCES startups,profile_id int REFERENCES profiles,
 title text NOT NULL, joined_at timestamptz DEFAULT now(),ended_at timestamptz,PRIMARY KEY(startup_id,profile_id));
CREATE TABLE openings(
 id serial PRIMARY KEY, startup_id int NOT NULL REFERENCES startups, title text NOT NULL,
 kind text NOT NULL, pay text NOT NULL, terms text NOT NULL, description text NOT NULL,
 location text NOT NULL, hours int NOT NULL, open boolean NOT NULL DEFAULT true,created_at timestamptz DEFAULT now()
);
CREATE TABLE connections(
 id serial PRIMARY KEY,startup_id int NOT NULL REFERENCES startups,opening_id int REFERENCES openings,
 sender_id int NOT NULL REFERENCES profiles,recipient_id int NOT NULL REFERENCES profiles,
 kind text NOT NULL CHECK(kind IN ('application','invitation','mentoring','investment','access')),
 note text NOT NULL, status text NOT NULL DEFAULT 'pending',
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(sender_id<>recipient_id), CHECK(status IN ('pending','shortlisted','accepted','declined','withdrawn','closed','completed'))
);
CREATE UNIQUE INDEX no_duplicate_requests ON connections(startup_id,coalesce(opening_id,0),
 least(sender_id,recipient_id),greatest(sender_id,recipient_id), (case when opening_id is not null then 'team' else kind end))
 WHERE status in ('pending','shortlisted','accepted');
CREATE TABLE messages(id serial PRIMARY KEY,connection_id int REFERENCES connections NOT NULL,author_id int REFERENCES profiles NOT NULL,
 body text NOT NULL,created_at timestamptz DEFAULT now(),read_at timestamptz);
CREATE TABLE meetings(id serial PRIMARY KEY,connection_id int NOT NULL REFERENCES connections,creator int REFERENCES profiles NOT NULL,
 title text NOT NULL,starts_at timestamptz NOT NULL, url text DEFAULT '',status text NOT NULL DEFAULT 'proposed');
CREATE TABLE reviews(connection_id int PRIMARY KEY REFERENCES connections,mentor_id int REFERENCES profiles,author_id int REFERENCES profiles,
 stars int NOT NULL CHECK(stars BETWEEN 1 AND 5),note text NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE deals(connection_id int PRIMARY KEY REFERENCES connections, founder_npr bigint,investor_npr bigint,
 state text NOT NULL DEFAULT 'reported',reviewed_by int REFERENCES profiles,updated_at timestamptz DEFAULT now());
CREATE TABLE work(
 id serial PRIMARY KEY, startup_id int NOT NULL REFERENCES startups,creator int REFERENCES profiles NOT NULL,assignee int REFERENCES profiles,
 kind text NOT NULL CHECK(kind IN ('milestone','task','validation','update','feedback')),
 title text NOT NULL, body text DEFAULT '',due date, state text DEFAULT 'open',
 proposed_in int REFERENCES connections, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE VIEW progress AS SELECT s.id startup_id,count(w.id)::int total,
 (count(w.id) FILTER(WHERE w.state='done'))::int done,
 round(100.0*count(w.id) FILTER(WHERE w.state='done')/nullif(count(w.id),0))::int percent
 FROM startups s LEFT JOIN work w ON w.startup_id=s.id AND w.kind='milestone' AND w.state IN ('open','done')
 GROUP BY s.id;
CREATE TABLE journey(id serial PRIMARY KEY,startup_id int REFERENCES startups,stage text NOT NULL,reason text NOT NULL,changed_at timestamptz DEFAULT now());
CREATE TABLE documents(id serial PRIMARY KEY,startup_id int REFERENCES startups NOT NULL,owner_id int REFERENCES profiles NOT NULL,
 name text NOT NULL,file_key uuid NOT NULL UNIQUE,created_at timestamptz DEFAULT now());
CREATE TABLE grants(id serial PRIMARY KEY,document_id int REFERENCES documents NOT NULL,connection_id int REFERENCES connections NOT NULL,
 recipient_id int REFERENCES profiles NOT NULL, purpose text NOT NULL,expires_at timestamptz NOT NULL,revoked_at timestamptz);
CREATE TABLE posts(id serial PRIMARY KEY,author_id int NOT NULL REFERENCES profiles,body text NOT NULL,kind text NOT NULL,image_key uuid,
 startup_id int REFERENCES startups,hidden boolean DEFAULT false,created_at timestamptz DEFAULT now());
CREATE TABLE reactions(post_id int REFERENCES posts ON DELETE CASCADE,profile_id int REFERENCES profiles,PRIMARY KEY(post_id,profile_id));
CREATE TABLE comments(id serial PRIMARY KEY,post_id int NOT NULL REFERENCES posts ON DELETE CASCADE,author_id int REFERENCES profiles,
 body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE bookmarks(profile_id int REFERENCES profiles,kind text NOT NULL, target int NOT NULL,PRIMARY KEY(profile_id,kind,target));
CREATE TABLE follows(profile_id int REFERENCES profiles,target int REFERENCES profiles,PRIMARY KEY(profile_id,target));
CREATE TABLE visits(viewer int REFERENCES profiles, kind text NOT NULL,target int NOT NULL,
 day date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kathmandu')::date,PRIMARY KEY(viewer,kind,target,day));
CREATE TABLE todos(id serial PRIMARY KEY,profile_id int NOT NULL REFERENCES profiles,title text NOT NULL,due date NOT NULL,done boolean DEFAULT false);
CREATE TABLE notifications(id serial PRIMARY KEY,recipient_id int NOT NULL REFERENCES profiles,body text NOT NULL,path text NOT NULL,
 created_at timestamptz DEFAULT now(),seen boolean DEFAULT false);
CREATE TABLE reports(id serial PRIMARY KEY,reporter int REFERENCES profiles,post_id int REFERENCES posts ON DELETE SET NULL,
 reason text NOT NULL,state text DEFAULT 'open',created_at timestamptz DEFAULT now());
CREATE TABLE audit(id bigserial PRIMARY KEY,actor int REFERENCES profiles,action text NOT NULL,subject text NOT NULL,created_at timestamptz DEFAULT now());
CREATE INDEX by_sender ON connections(sender_id,created_at DESC);
CREATE INDEX by_recipient ON connections(recipient_id,created_at DESC);
CREATE INDEX by_owner ON startups(owner_id);
CREATE INDEX by_startup ON work(startup_id);
CREATE INDEX by_thread ON messages(connection_id,id DESC);
CREATE INDEX by_post ON comments(post_id,id);
CREATE INDEX by_view ON visits(kind,target,day DESC);
CREATE INDEX by_recipient_time ON notifications(recipient_id,id DESC);
