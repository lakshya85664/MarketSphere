BEGIN;
CREATE TABLE IF NOT EXISTS search_chunks(
 sku uuid references skus on delete cascade,
 tenant uuid not null references sellers,
 scope text not null check(scope in ('public','seller')),
 part int not null check(part>=0), source text not null,
 version text not null, fingerprint text not null,
 embedding real[] not null check(cardinality(embedding)=256),
 expires timestamptz not null, revoked boolean not null default false,
 primary key(sku,scope,part)
);
CREATE INDEX IF NOT EXISTS search_scope ON search_chunks(tenant,scope,expires);
CREATE TABLE IF NOT EXISTS agent_history(
 run uuid default gen_random_uuid() primary key, actor uuid references users,
 line_id uuid references order_lines, state text not null, tool text not null,
 request_id text not null, recorded timestamptz default now()
);
CREATE INDEX IF NOT EXISTS history_line ON agent_history(actor,line_id);
ALTER TABLE assistant_log ADD COLUMN IF NOT EXISTS request_id text;
ALTER TABLE assistant_log ADD COLUMN IF NOT EXISTS candidates int;
ALTER TABLE assistant_log ADD COLUMN IF NOT EXISTS tokens int;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS product_search_name ON products USING gin(name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS product_search_description ON products USING gin(description gin_trgm_ops);
COMMIT;
