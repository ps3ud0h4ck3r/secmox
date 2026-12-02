-- Console subdomain portal: a tenant's subdomain (its slug) can be switched off
-- without losing it. Off means <slug>.secmox.com redirects to secmox.com and
-- nothing there is tagged as the tenant's lead.
ALTER TABLE orgs ADD COLUMN subdomain_on INTEGER NOT NULL DEFAULT 1;
