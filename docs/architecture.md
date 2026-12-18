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

## Receipt and assistant data flow
```mermaid
flowchart LR
  API --> PG[(PostgreSQL)]
  PG -->|payment trigger| Queue[receipt_queue]
  Queue --> Worker[Receipt worker]
  Worker -->|signed JSON| Store[Local simulator]
  Worker -->|test email| Mailpit
  API -->|authorized catalog| Index[search_chunks]
  Index --> Rank[Token hash ranking]
  Rank -->|optional public shortlist| Model[Configured model]
  Rank --> Response[Verified SKU details]
  Model -->|validated selection| Response
  API -->|customer confirmation| Return[Return request]
  Return -->|support review| Review[Admin refund decision]
```
