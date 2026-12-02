-- Institute subdomains (craw.secmox.com): a signup or a Score taken on a
-- company's subdomain is tagged with that company, so it shows up in the
-- company's leads list. NULL means it came through secmox.com itself.
ALTER TABLE users ADD COLUMN source_org_id TEXT;
ALTER TABLE score_results ADD COLUMN source_org_id TEXT;
CREATE INDEX IF NOT EXISTS idx_users_source_org ON users(source_org_id);
CREATE INDEX IF NOT EXISTS idx_scoreresults_source_org ON score_results(source_org_id, created_at);
