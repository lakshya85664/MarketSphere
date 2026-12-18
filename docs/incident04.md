# MarketSphere | Integration and recovery
Run python scripts/batch04.py after the base stack starts. Compose overlay compose.receipts.yaml adds two internal network services and a worker from the existing API image. Only these services are started. Always include both compose files for future stack operations. Never remove orphans or volumes. A fresh database needs database/005.sql applied by this script. The synthetic sandbox issues no external payments, shipments or customer email.

## Data flow
A committed payment inserts one queue row using the payment UUID, including purchases from signed callbacks. An independent worker claims pending rows under a database lock. It signs S3 requests, writes and reads a JSON receipt, then asks Mailpit to capture a synthetic email. The storage key is generated in ignored .env. Mail is ephemeral and addressed to a fixed .test inbox. The object volume persists. No public service ports are added. This uses a local MinIO administrative key. Replace it with a bucket-scoped service identity before shared hosting. The worker has no public upload endpoint.

## Verification and recovery
The isolated API test runs against marketsphere_test and checks stock, invalid and corrected callbacks and duplicate events. The separate worker probe sends a synthetic test object and email, then checks both. The probe does not prove end-to-end processing of a live order. After a demo payment check status using:
```cmd
docker compose exec -T postgres psql -U marketsphere -d marketsphere -c "select status,issue,count(*) from receipt_queue group by status,issue"
```
An archive error retries up to four total attempts using the same key. After restoring storage, an operator can requeue a single failed archive row by setting status to pending and attempts to zero using its UUID and a status='failed' guard. Interrupted or uncertain mail stays quarantined. Check Mailpit for the receipt UUID before any manual resend. Never bulk retry uncertain sends.

## Controlled incidents
- Stale cart stock. An intervening inventory update invalidated cart availability. Checkout returned 409 under lock. Restoring supply allowed a new checkout.
- Wrong payment amount. A signed event with a one-paise discrepancy rolled back, including its event ID. Correcting the amount succeeded. Repeated IDs and a new ID for the same payment produced just one receipt queue entry.
- Shipping authentication failure. Invalid signature produced 401 and zero shipped units. The corrected signed retry shipped once. Duplicate delivery prevention uses event IDs and order state.
- Last item and refund race cases are in Batch 02 and 03 commerce tests. Locks serialize inventory and return mutations. A unique return reference prevents duplicate refund rows.
- Substring search evidence includes EXPLAIN ANALYZE over six seed products. The planner chose a sequential scan. The migration supplies trigram indexes for larger datasets. This small sample cannot establish a speedup or a production-scale incident.
- For model outage see docs/incident03.md. Evidence from this workspace lives in evidence/workspace04. The local run records separate results under evidence/batch04.
