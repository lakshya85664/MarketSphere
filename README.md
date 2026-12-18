# MarketSphere
Multi-vendor commerce, inventory and orders | Project 04 | Lakshya Paliwal

Educational sandbox using synthetic records, INR in integer paise, simulated payment and shipping callbacks, Mailpit capture and a signed local receipt simulator. No live financial transactions. MinIO registry access failed and the simulator is a partial substitute.

## Start on Windows
Install Docker Desktop with Linux containers, Python 3, Git, and Node 24 for optional browser testing. From the repository root in CMD run:

```cmd
python setup_env.py
docker compose up -d --build --wait
python scripts\batch04.py
```

For an existing running installation skip bootstrap. For an existing database, initialization scripts do not rerun. Use the ordered SQL migrations for missing schema changes only. 002-test.sql creates the isolated test database on first setup. The batch04 script applies 005 and starts the receipt overlay. After setup use both files when restarting the whole stack.

```cmd
docker compose -f compose.yaml -f compose.receipts.yaml up -d --wait
docker compose -f compose.yaml -f compose.receipts.yaml ps
```

Storefront http://127.0.0.1:18084 and API http://127.0.0.1:18084/api/v1. Direct API 4400 and FastAPI 8400 are local only. Choose a profile from the login modal. Use the generated DEMO_PASSWORD privately. All seven demo accounts share that password. Never publish it. Browser sessions stay in memory. Changing .env does not reset existing database hashes.

## Demonstration
Use Customer to filter the catalog, inspect a SKU and reserve a cart. WELCOME10 is one use per customer. Complete sandbox payment or cancel within 15 minutes. Warehouse ships one unit at a time and marks each line delivered after shipping all units. A customer may review and request a whole-line return. Support or admin approves. Admin refunds once and restocks, or settles eligible delivered items. Settlement closes returns. Seller sees owned catalog, stock and line balances. The dashboard shows gross orders before partial refund reconciliation.

## Architecture and contracts
See docs/architecture.md for diagrams, docs/openapi.json and docs/MarketSphere.postman_collection.json for contracts, and docs/operations.md for local variables. PostgreSQL row locks, stock constraints and unique event keys protect checkout. The pg driver keeps the SQL transaction and lock order explicit. The API owns commerce writes. The expiry worker releases held stock and reports its heartbeat to Redis. FastAPI supplies category recommendations, deterministic pricing and feed normalization. PostgreSQL checkout prices are authoritative. The receipt worker archives synthetic JSON on an isolated volume and sends a test email to Mailpit. It retries storage failures and quarantines uncertain sends.

## Verification
Run only in a synthetic demo environment. API tests reset fixture data in marketsphere_test. The separate incident test follows the main suite. Avoid concurrent runs.
```cmd
python verify_batch01.py
python scripts\verify02b.py
python scripts\batch04.py
```
The restore check uses a temporary database and writes a private dump under backups. Run while idle. Browser test on a fresh customer cart:
```cmd
cd web
npm ci
npx playwright install chromium
set MS_E2E_BASE_URL=http://127.0.0.1:18084
set MS_E2E_PASSWORD=YOUR_LOCAL_DEMO_PASSWORD
npm run e2e
set MS_E2E_PASSWORD=
cd ..
```
See docs/assessment-status.md for evidence scope and release gaps. Do not commit secrets, populated API exports or backups.
