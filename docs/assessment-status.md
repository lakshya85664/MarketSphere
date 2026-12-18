# Assessment evidence and remaining work
Local checkpoint after Batch 04. This is a scope map, not evaluator sign-off. Initial failed gateway output is retained for provenance. See evidence/batch01/gateway_repair.json for the successful repair.

| # | Implementation and evidence | Limitation or next proof |
|---|---|---|
|01|Next.js role views, assistant, catalog and checkout in web/app|Browser and accessibility verification pending. Assistant history is per view.|
|02|Express routes in services/api/src, signed callbacks and lifecycle tests|Variant editing and complete disputes experience limited.|
|03|database/001–005, live ownership checks and stock ledger|Small-scale hashed vectors, no learned semantic model.|
|04|JWT rotation, resource scoping, seller isolation and injection cases|No general user upload workflow. Shared demo credential only.|
|05|services/recommendation/main.py pricing and feed normalization|No full resumable Python import or embedding pipeline.|
|06|FastAPI recommendations and fallback, Python tests|Model selection lives in Express. No external provider result claimed.|
|07|Concurrent checkout, approval history, stock release and consumption|Return workflow uses explicit application states with human confirmation.|
|08|integrations, docs/incident04.md, evidence/batch04|Signed local simulator instead of MinIO. Mailpit only. Payment and shipping use synthetic callbacks. No external vendor certification.|
|09|compose.yaml and compose.receipts.yaml|Local Compose only. Separate managed environments pending.|
|10|Git history and PR template|Apply CODEOWNERS, main protection and independent review on GitHub.|
|11|.github/workflows/market.yml|Verify the run. Registry publishing and gated deployment remain outstanding.|
|12|26 API tests, 7 Python tests, 8 assistant cases, separate incident test|Suites ran at different checkpoints. Browser, RTL and coverage evidence pending.|
|13|OpenAPI, Postman, FastAPI auto docs|Review example identifiers and tool contracts before external use.|
|14|Nginx, private database, restore evidence|ngrok provides temporary HTTPS only. Managed hosting, DNS and staging evidence pending.|
|15|docs/incident03.md, docs/incident04.md and test evidence|Small search plan is not a production load benchmark.|

## AI behavior
Version catalog-v1 uses up to three authorized matches, optional model choice, and live record values. Set AI_ENABLED=false to turn off search and proposals. Never submit personal data. MODEL_URL is a trusted chat-completions URL. MODEL_NAME and MODEL_KEY are server-only settings. Inspect assistant metrics through the admin endpoint. See incident03 for rollback. Previous batch notes describe earlier checkpoints and are superseded here.
