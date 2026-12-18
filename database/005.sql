BEGIN;
CREATE TABLE IF NOT EXISTS receipt_queue(
 id uuid primary key, payload jsonb not null, status text not null default 'pending' check(status in ('pending','working','sent','failed','uncertain')),
 attempts int not null default 0, available timestamptz default now(), updated timestamptz default now(), issue text
);
CREATE INDEX IF NOT EXISTS due_receipts ON receipt_queue(available) WHERE status='pending';
CREATE OR REPLACE FUNCTION enqueue_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO receipt_queue(id,payload) VALUES(NEW.id,jsonb_build_object('payment',NEW.id,'order',NEW.order_id,'amount_paise',NEW.amount_cents,'currency','INR','sandbox',true)) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sandbox_receipt ON payments;
CREATE TRIGGER sandbox_receipt AFTER INSERT ON payments FOR EACH ROW EXECUTE FUNCTION enqueue_receipt();
COMMIT;
