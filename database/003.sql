BEGIN;
CREATE TABLE IF NOT EXISTS shipments(line_id uuid primary key references order_lines, tracking text unique not null, delivered boolean default false);
CREATE TABLE IF NOT EXISTS proposals(id uuid primary key default gen_random_uuid(), owner uuid not null references users, line_id uuid not null references order_lines, state text not null check(state in ('pending','approved','declined')), created_at timestamptz default now(), unique(owner,line_id));
CREATE TABLE IF NOT EXISTS assistant_log(id uuid primary key default gen_random_uuid(), owner uuid references users, source text, mode text, ms int, feedback text, created_at timestamptz default now());
CREATE OR REPLACE VIEW line_values AS
WITH sums AS (SELECT l.*,o.total_cents,o.subtotal_cents,sum(l.qty::bigint*l.price_cents) over(partition by order_id order by l.id) running FROM order_lines l JOIN orders o ON o.id=l.order_id)
SELECT *, (floor(running*total_cents::numeric/subtotal_cents)-floor((running-qty::bigint*price_cents)*total_cents::numeric/subtotal_cents))::bigint AS payable FROM sums;
COMMIT;
