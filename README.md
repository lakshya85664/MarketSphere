# MarketSphere — Project 04, Batch 01

MarketSphere is an educational multi-vendor commerce system, built with the required Next.js App Router, React, TypeScript, Tailwind, TanStack Query, Zod, Express, FastAPI, PostgreSQL, Redis and Docker Compose stack.

**Status:** Batch 01 implementation; not a completed submission. All purchases and data are synthetic. Product visuals are illustrative icons, not photos of real merchandise. The sandbox payment endpoint is an internal simulation. Real sandbox webhooks, refunds, shipping, reviews, settlements, RAG/model/agent, CI, deployment and final evidence belong to the next batches.

## Run (Windows CMD, from project folder)
```cmd
python setup_env.py
git init
docker compose up -d --build --wait
python verify_batch01.py
```
Open http://localhost:18084. API port 4400, recommendation port 8400; all host interfaces bind loopback only. DB and Redis remain on the isolated Compose network. The compose project name is marketsphere with its own volumes. Do not run global prune or down -v.

The setup script generates a local password and random credentials; it preserves an existing .env. The login modal includes seven synthetic accounts, each with the generated demo password:
- customer@marketsphere.demo, customer2@marketsphere.demo
- seller@marketsphere.demo, vendor@marketsphere.demo
- warehouse@marketsphere.demo, support@marketsphere.demo, admin@marketsphere.demo

No real payment information is accepted. Sessions use expiring signed JWTs and server-side session revocation; opaque refresh tokens are stored hashed. Browser tokens stay in memory and login is needed after reload. API direct ports are loopback-only.

## Demo
1. Browse, search, filter, and inspect product details. Open login and choose Customer.
2. Add items to cart, change quantities, try WELCOME10, reserve, then Pay sandbox or Cancel in Orders.
3. Switch to Seller. Publish a product and adjust stock. A second seller cannot modify the first seller's records.
4. Switch to Admin to view metrics, inventory and seller approvals.
5. Warehouse and support accounts show role-appropriate operations. Recommendation panel uses current category and stock; failures fall back to ordinary catalog.

## Design
Postgres is the system of record. The API owns business writes. Checkout acquires customer row then inventory rows ordered by SKU; verifies stock under row locks, increments reserved balances, inserts order lines/reservations/ledger in one transaction. Inventory CHECK constraints prevent negative balances and over-reservation. The user/idempotency-key unique constraint and session/discount ownership rules prevent duplicate operations. Pay sandbox locks order; one payment per order and unique stock movement keys prevent repeat consumption. The expiry worker operates on one order per transaction using SKIP LOCKED. Python pricing is a deterministic calculation service; the authoritative checkout currently computes integer price and discount under DB transaction. No network roundtrip under checkout locks. FastAPI recommendations use synthetic browsing category and available catalog.

Tests use dedicated marketsphere_test database seeded independently; fixture reset is explicitly guarded and never targets the live database. The verification script captures logs in evidence/batch01.

See docs/coverage.md for planned requirement coverage. Current known limitations are explicit; partial modules must not be represented as complete.

## Optional browser regression (clean, synthetic demo environment)
Windows CMD commands (after Compose is running):
```cmd
cd web
npm ci
npx playwright install chromium
set MS_E2E_PASSWORD=YOUR_GENERATED_DEMO_PASSWORD
npm run e2e
cd ..
```
This test signs in as the synthetic customer, filters the catalog, views a product, adds it to the cart, reserves stock and cancels the reservation. Use a fresh synthetic demo database/cart; it intentionally exercises real API mutations and leaves an audit/order history. The separate API integration suite is isolated even if run against an existing local Compose deployment.

## Workspace validation
The ZIP contains local build/test logs under evidence/workspace_validation. API tests ran against an isolated PostgreSQL instance in the development workspace; Docker Compose runtime still requires verification on Windows. Python and web type checks/build were executed locally, using the same package lockfiles.
