# MarketSphere coverage map
Source: Project 04 MarketSphere v1.0 learner project handbook (all 15 assessments and AI extensions).

| Assessment | Batch 01 implementation | Remaining |
|---|---|---|
| 01 Marketplace storefront and seller UI | Discover, search/filter/detail, cart/checkout, order list, seller/warehouse inventory, admin views, recommendation panel | AI assistant progressive output/history/cancel/feedback; shipment/return flows; Playwright/RTL |
| 02 Commerce backend APIs | Catalog, seller enrollment/approval, cart, checkout, discount, sandbox pay, list/cancel orders | Variants/edit, shipping, returns/refunds, reviews, settlements, configurable LLM boundary |
| 03 Commerce database model | Users, sellers, products/SKUs, warehouses/inventory, ledger, reservations, carts/orders, discounts, payments, returns/refunds, reviews, settlements, audit | AI document/chunk/embeddings metadata, ingestion/reindex, retrieval isolation |
| 04 Marketplace security | JWT, refresh/revocation, role and resource checks, login limits, validation, safe errors | Safe uploads, AI redaction/tool controls/injection and approval tests |
| 05 Python pricing/feed engine | Integer pricing, commission, normalized feed and deduplication, typed validation | Reproducible knowledge pipeline, partial failure handling, benchmark, AI ingestion |
| 06 FastAPI recommendations | Typed recommendation API, stock/category fallback, internal API key, gateway timeout | Provider/retriever abstraction, AI concurrency, retries/metrics |
| 07 Inventory engine | Transactional reservations, expiry/release, cancellation, atomic pay, ledger & race tests | Signed webhook path, fulfillment, durable approval agent workflow |
| 08 Integrations | Internal sandbox payment only | Payment/shipping signature verification, email/object store, dedup/retry, MCP-compatible tools |
| 09 Docker | Frontend, API, Python, DB, Redis, expiry worker, Nginx and health checks; isolated persistent resources | Production-like overlays and limits, AI runtime configuration |
| 10 Git collaboration | Git-ready layout and ignores | Feature branches, PR template, CODEOWNERS, review/protection, prompts versioning |
| 11 CI/CD | Executable grouped verification | Actions quality/static scans, image publishing, gated staging/production and rollback |
| 12 Tests | 19 API integration checks, 7 Python checks, isolated DB | RTL/Playwright, additional edge cases, AI golden eval suite, coverage |
| 13 API docs | FastAPI auto OpenAPI, initial usage | Full OpenAPI and Postman; tool schema and AI sequence |
| 14 Deployment | Local proxy, asset caching, private DB, loopback HTTP | ngrok TLS, backups/restore, monitoring, separate config and AI flags |
| 15 Incident simulation | Last-item race and duplicate sandbox payment regression tests | Stale stock, payment mismatch, slow search, shipping failures, refund duplicates, AI outage RCA and evidence |

## Architecture
```mermaid
flowchart LR
  Browser --> Nginx
  Nginx --> Next["Next.js storefront & portals"]
  Nginx --> Express["Express REST API"]
  Express --> PostgreSQL
  Express --> FastAPI["FastAPI pricing / recommendations"]
  Worker["Expiry worker"] --> PostgreSQL
  Worker --> Redis["Redis heartbeat"]
```
## Checkout sequence
```mermaid
sequenceDiagram
  Customer->>API: Checkout + unique key
  API->>DB: BEGIN; lock customer and stock rows
  API->>DB: Verify stock, promo; save order, reservation, ledger
  API->>DB: COMMIT
  API-->>Customer: Reserved order (15 min)
  Customer->>API: Sandbox payment
  API->>DB: Lock order; consume held stock; unique payment
  API-->>Customer: Paid (replay returns existing payment)
```

## Logical ER relationship overview
```mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o| SELLERS : owns
  SELLERS ||--o{ PRODUCTS : lists
  PRODUCTS ||--o{ SKUS : varies
  SKUS ||--o{ INVENTORY : has
  WAREHOUSES ||--o{ INVENTORY : stores
  USERS ||--o{ CARTS : holds
  SKUS ||--o{ CARTS : selected
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_LINES : contains
  ORDER_LINES ||--|| RESERVATIONS : holds
  ORDERS ||--o| PAYMENTS : receives
  ORDERS ||--o{ RETURNS : requests
  RETURNS ||--o| REFUNDS : authorizes
  ORDER_LINES ||--o| SETTLEMENTS : settles
  INVENTORY ||--o{ STOCK_LEDGER : records
```
