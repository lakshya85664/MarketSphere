# MarketSphere | VS Code walkthrough
Use synthetic evidence only. Keep .env and backups closed.

1. README and docs/architecture.md. “I’m Lakshya Paliwal. MarketSphere separates customer shopping, seller stock management, warehouse fulfillment, support and administration. Nginx routes the storefront and API. PostgreSQL owns inventory and payment records.”
2. services/api/src/commerce.ts. “Checkout locks the customer record and then stock rows in SKU order. It validates every line, creates a reservation and writes stock movements in one transaction. The last-unit test expects a single winner. Payment retries return the existing payment.”
3. services/api/src/extend.ts and database/003.sql. “Callbacks verify HMAC and event identity. The cumulative allocation keeps line refunds equal to the discounted total. Return approval and refund permissions are separate.”
4. services/api/src/retrieval.ts. “The assistant ranks authorized records with deterministic token hashing. The optional model can choose only an offered SKU. The local outage test demonstrates graceful fallback. Return creation requires explicit confirmation.”
5. database/005.sql and integrations/receipts.mjs. “The payment trigger enqueues one receipt. The worker verifies a signed local object and sends synthetic mail to Mailpit. MinIO access failed, so the local simulator is documented.”
6. VS Code terminal. Show the test summaries, restore result and receipt probe. Explain the distinction between the isolated incident test and the separate worker probe. Show Git history and any verified HTTPS or CI evidence. Close with the remaining limitations in docs/assessment-status.md.
