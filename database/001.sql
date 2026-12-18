CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, display_name text NOT NULL,
 role text NOT NULL CHECK(role IN ('customer','seller','warehouse','support','admin')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
 refresh_hash text UNIQUE NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS sellers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid UNIQUE NOT NULL REFERENCES users(id),
 name text NOT NULL, status text NOT NULL CHECK(status IN ('pending','approved','suspended')) DEFAULT 'pending',
 commission_bps int NOT NULL DEFAULT 1000 CHECK(commission_bps BETWEEN 0 AND 10000)
);
CREATE TABLE IF NOT EXISTS warehouses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), seller_id uuid NOT NULL REFERENCES sellers(id),
 name text NOT NULL, description text NOT NULL, category text NOT NULL, visual text NOT NULL DEFAULT 'package',
 active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS skus (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_id uuid NOT NULL REFERENCES products(id),
 code text UNIQUE NOT NULL, variant text NOT NULL, price_cents int NOT NULL CHECK(price_cents > 0),
 UNIQUE(product_id,variant)
);
CREATE TABLE IF NOT EXISTS inventory (
 sku_id uuid NOT NULL REFERENCES skus(id), warehouse_id uuid NOT NULL REFERENCES warehouses(id),
 on_hand integer NOT NULL CHECK(on_hand >= 0), reserved integer NOT NULL DEFAULT 0 CHECK(reserved >= 0 AND reserved <= on_hand),
 PRIMARY KEY(sku_id,warehouse_id)
);
CREATE TABLE IF NOT EXISTS carts (
 user_id uuid NOT NULL REFERENCES users(id), sku_id uuid NOT NULL REFERENCES skus(id),
 qty int NOT NULL CHECK(qty BETWEEN 1 AND 99), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,sku_id)
);
CREATE TABLE IF NOT EXISTS discounts (
 code text PRIMARY KEY, percent int NOT NULL CHECK(percent BETWEEN 1 AND 50),
 max_uses int NOT NULL CHECK(max_uses > 0), uses int NOT NULL DEFAULT 0 CHECK(uses >= 0 AND uses <= max_uses),
 active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
 status text NOT NULL CHECK(status IN ('reserved','paid','partially_shipped','shipped','delivered','expired','cancelled','refunded')),
 subtotal_cents bigint NOT NULL CHECK(subtotal_cents >= 0), discount_cents bigint NOT NULL DEFAULT 0 CHECK(discount_cents >= 0),
 total_cents bigint NOT NULL CHECK(total_cents >= 0), discount_code text REFERENCES discounts(code),
 checkout_key text NOT NULL, request_fingerprint text NOT NULL,
 expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes', created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(customer_id,checkout_key), CHECK(total_cents=subtotal_cents-discount_cents)
);
CREATE TABLE IF NOT EXISTS order_lines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id),
 sku_id uuid NOT NULL REFERENCES skus(id), seller_id uuid NOT NULL REFERENCES sellers(id), warehouse_id uuid NOT NULL REFERENCES warehouses(id),
 qty int NOT NULL CHECK(qty > 0), price_cents int NOT NULL CHECK(price_cents > 0), commission_cents bigint NOT NULL CHECK(commission_cents >= 0),
 shipped_qty int NOT NULL DEFAULT 0 CHECK(shipped_qty BETWEEN 0 AND qty)
);
CREATE TABLE IF NOT EXISTS reservations (
 line_id uuid PRIMARY KEY REFERENCES order_lines(id), status text NOT NULL CHECK(status IN ('held','consumed','released')),
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sku_id uuid NOT NULL REFERENCES skus(id),
 warehouse_id uuid NOT NULL REFERENCES warehouses(id), delta_on_hand int NOT NULL, delta_reserved int NOT NULL,
 reason text NOT NULL, event_key text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid UNIQUE NOT NULL REFERENCES orders(id),
 provider_ref text UNIQUE NOT NULL, amount_cents bigint NOT NULL CHECK(amount_cents>=0),
 status text NOT NULL CHECK(status IN ('paid','refunded')), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS webhook_events (
 provider text NOT NULL, event_id text NOT NULL, payload_hash text NOT NULL, processed_at timestamptz DEFAULT now(),
 PRIMARY KEY(provider,event_id)
);
CREATE TABLE IF NOT EXISTS discount_redemptions (
 order_id uuid PRIMARY KEY REFERENCES orders(id), customer_id uuid NOT NULL REFERENCES users(id), code text NOT NULL REFERENCES discounts(code),
 UNIQUE(customer_id,code)
);
CREATE TABLE IF NOT EXISTS returns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id), line_id uuid NOT NULL UNIQUE REFERENCES order_lines(id),
 reason text NOT NULL, status text NOT NULL CHECK(status IN ('requested','approved','rejected','refunded')),
 created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS refunds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), return_id uuid UNIQUE NOT NULL REFERENCES returns(id),
 provider_ref text UNIQUE NOT NULL, amount_cents bigint NOT NULL CHECK(amount_cents>=0)
);
CREATE TABLE IF NOT EXISTS reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id), product_id uuid NOT NULL REFERENCES products(id),
 rating int NOT NULL CHECK(rating BETWEEN 1 AND 5), body text NOT NULL, UNIQUE(customer_id,product_id)
);
CREATE TABLE IF NOT EXISTS settlements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), line_id uuid UNIQUE NOT NULL REFERENCES order_lines(id), seller_id uuid NOT NULL REFERENCES sellers(id),
 gross_cents bigint NOT NULL, commission_cents bigint NOT NULL, net_cents bigint NOT NULL,
 CHECK(gross_cents=commission_cents+net_cents)
);
CREATE TABLE IF NOT EXISTS audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid REFERENCES users(id), action text NOT NULL,
 resource_id text, request_id text, created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category,active);
CREATE INDEX IF NOT EXISTS products_seller_idx ON products(seller_id);
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id,created_at DESC);
CREATE INDEX IF NOT EXISTS orders_expiry_idx ON orders(expires_at) WHERE status='reserved';
CREATE INDEX IF NOT EXISTS lines_seller_idx ON order_lines(seller_id,order_id);
