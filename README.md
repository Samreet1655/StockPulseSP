# StockPulse

Wholesale commerce with warehouse-aware, rule-based smart inventory.
React + Vite + Tailwind, Express, MongoDB/Mongoose, JWT, optional Redis, Docker, GitHub Actions.

Roles: **retailer** (buys), **supplier** (manages own products, orders and replenishment), **admin** (everything).

## Quick start (local)
Needs Node 18+ and MongoDB (local or Atlas). Redis is optional.
```bash
npm install                                  # root tooling (npm-run-all)
npm run install:all
cp backend/.env.example backend/.env         # set JWT_SECRET and MONGODB_URI
cp frontend/.env.example frontend/.env
npm run seed
npm run dev                                  # API :5000, web :5173
```
Windows PowerShell: use `copy` instead of `cp`.

### Demo accounts (created only by `npm run seed`)
| Role | Email | Default password |
|---|---|---|
| Admin | admin@stockpulse.dev | Admin@12345 |
| Retailer | retailer@stockpulse.dev | Retail@12345 |
| Supplier (food) | supplier@stockpulse.dev | Supply@12345 |
| Supplier (home/office) | supplier2@stockpulse.dev | Supply@12345 |
| Pending supplier application | applicant@stockpulse.dev | Supply@12345 |

The seed is for development only. Passwords can be changed via `SEED_*_PASSWORD` in `backend/.env`.

## Accounts on a real (non-demo) site
- **Retailers** sign up at `/register`.
- **Suppliers** apply at `/register/supplier` (company, tax ID, phone, address). The account starts as *pending*: the supplier can log in and see their status, but cannot create products, see orders or use any supplier feature until an admin approves them at **Admin > Suppliers**. Admins can approve, reject (reason required), suspend (hides the supplier's products from the storefront) and reinstate. Every decision emails the supplier. The approval check reads the database on every request, so a suspension takes effect immediately even for logged-in suppliers.
- **Admins** cannot be created from the website. Create the first one on your production database with:
  ```bash
  cd backend
  NEW_USER_PASSWORD='a-strong-password' node scripts/create-user.js "Your Name" you@company.com admin
  ```
  (PowerShell: `$env:NEW_USER_PASSWORD='a-strong-password'; node scripts/create-user.js "Your Name" you@company.com admin`)
- Everyone has a **profile page** (details, password change) and a **Forgot password** link on the login page.

## Docker
```bash
cp .env.example .env                  # set JWT_SECRET
docker compose up --build             # web http://localhost:8080, API http://localhost:5000
docker compose run --rm -e ALLOW_SEED=true backend node src/seed.js
```
Mongo and Redis run as containers with health checks; MongoDB data and uploads use named volumes. The frontend's API URL is a build argument (`VITE_API_URL`).

## Architecture
```mermaid
flowchart LR
  B[Browser: React SPA] -->|Axios, JWT| API[Express API]
  API --> M[(MongoDB)]
  API -.optional.-> R[(Redis cache)]
  API --> U[/uploads/ images/]
  API --> L[Winston JSON logs]
```
Backend layers: `routes` (auth, validation, role checks) → `controllers` → `services` (inventory, recommendations, cache) → `models`.

## Data model
| Collection | Purpose |
|---|---|
| User | name, email (unique), passwordHash, role (retailer/supplier/admin) |
| Product | catalogue data, bulk tiers, `supplier` ref, thresholds, `stockQuantity` = **sum of warehouse stock** (denormalised for fast reads) |
| Warehouse | name, location, active |
| Inventory | product × warehouse quantity (unique pair). Source of truth for where stock is |
| StockMovement | append-only audit trail: order, cancellation, adjustment, restock; who, when, why |
| Order | retailer ref, item snapshots (name, SKU, price, supplier, warehouse allocations), totals, delivery, status + history |
| ReplenishmentRequest | product, supplier, warehouse, quantity, status flow, reason snapshot |

References are used where data is shared and changes independently (users, warehouses). Embedding is used for order items and tiers, which belong to one parent and must stay historically frozen.

## Key behaviours
- **Order placement**: server recomputes prices, takes stock from warehouses with atomic conditional decrements (`quantity >= take`), and reverses earlier deductions if any line fails. A `clientRequestId` plus a unique partial index stops duplicate submissions. Movements are logged for every allocation.
- **Order lifecycle**: pending → confirmed → shipped → delivered; cancel allowed before shipping and returns stock to the warehouses it came from. Status changes use compare-and-set, so concurrent cancels restore stock only once.
- **Replenishment flow**: admin requests → supplier approves/rejects → supplier ships → admin marks received, which adds stock to the chosen warehouse and logs a restock movement.
- **Restock recommendations** (`/inventory/recommendations`): purely rules, no forecasting model. Demand = units sold in the last `DEMAND_WINDOW_DAYS` (default 30) ÷ days. A product is flagged when stock ≤ its threshold, or ≤ daily demand × (lead time + safety days). Suggested quantity = the larger of (target − stock) and (demand over lead time + cover days − stock). Each result lists its reasons in plain language.
- **Analytics** (`/analytics`): MongoDB aggregation pipelines for inventory valuation by category, daily sales, and top products; suppliers see only their own products.
- **Uploads**: Multer, JPEG/PNG/WebP only, 2 MB max, random filenames, magic-byte check. Stored on local disk under `backend/uploads`. For production use object storage (S3, Cloudinary): replace `middleware/upload.js` and keep returning a URL.
- **Validation**: Zod schemas (`utils/schemas.js`) on all write endpoints, unknown fields stripped. `$`-prefixed keys removed from bodies and queries.
- **Caching**: set `REDIS_URL` to cache product lists (60 s), categories (120 s), dashboard summary (30 s) and analytics (60 s). Keys embed a version counter that is bumped on any product, order or stock change, so stale data is never served after a write. If Redis is down, requests fall back to MongoDB.
- **Email** (Nodemailer): application received / new application (to admins), approval, rejection, suspension, welcome, order received (retailer) and new order (suppliers), order status changes, restock requests and updates, password reset and password-changed notices. Failures are logged and never break the action that triggered them. Set `SMTP_*`, `EMAIL_FROM` and `APP_URL` in `backend/.env` (Gmail: `smtp.gmail.com`, port 587, an App Password; Brevo and others work the same way). With no SMTP configured, development prints each email in the terminal (so reset links still work) and production skips sending with a warning.
- **Password reset**: single-use link valid for 1 hour; only a hash of the token is stored; the response is identical whether or not the email exists. Auth endpoints are rate limited (30 requests per 15 minutes per IP).
- **Logging**: Winston JSON logs (HTTP requests, stock movements, order events, failed logins, errors). Passwords, tokens and secrets are redacted.

## API summary
Base `/api`. All responses: `{ success, data, meta?, message?, errors? }`.
| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/register-supplier`, `POST /auth/login`, `GET /auth/me`, `PUT /auth/profile`, `PUT /auth/password`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/suppliers` (admin, approved only) |
| Suppliers | `GET /suppliers?status=`, `PATCH /suppliers/:id/status` (admin) |
| Products | `GET /products?q&category&sort&page&limit`, `GET /products/categories`, `GET /products/:idOrSlug`; `POST/PUT/DELETE` (admin, supplier for own) |
| Inventory | `GET /inventory/summary`, `/low-stock`, `/products`, `/recommendations` (admin, supplier scoped); `GET /inventory/movements`, `GET /inventory/products/:id/stock`, `PUT /inventory/products/:id/warehouses/:wid` (admin) |
| Orders | `POST /orders` (retailer), `GET /orders/mine`, `GET /orders` (admin, supplier scoped), `GET /orders/:id`, `PATCH /orders/:id/status` |
| Warehouses | `GET/POST /warehouses`, `PUT /warehouses/:id` (admin) |
| Replenishment | `GET /replenishments`, `POST` (admin), `PATCH /replenishments/:id/status` |
| Analytics | `GET /analytics?days=30` |
| Uploads | `POST /uploads` (multipart field `image`; admin, supplier) |
| Health | `GET /health` |

Example:
```bash
TOKEN=$(curl -s -X POST localhost:5000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"admin@stockpulse.dev","password":"Admin@12345"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.token')
curl localhost:5000/api/inventory/recommendations -H "Authorization: Bearer $TOKEN"
```

## Tests
```bash
npm test --prefix backend
```
- `tests/security.test.js` (no database, 23 tests): authentication, role matrix, pending/suspended supplier blocking, validation, operator-injection stripping.
- `tests/integration.test.js` (in-memory MongoDB, downloads a MongoDB binary on first run): ordering and tier pricing, insufficient stock, below-minimum quantity, concurrent orders never oversell, duplicate request IDs, cancel-once stock restore, lifecycle rules, order privacy, supplier scoping, replenishment flow, supplier application/approval/suspension, password reset, email notifications, recommendations, analytics.

## Measuring cache impact
```bash
npm run bench --prefix backend            # Redis off: note avg/p95
# set REDIS_URL, restart the API, run again, and compare
```
Results depend on your machine and data size, so record your own numbers rather than assuming a gain.

## CI/CD and deployment
- `.github/workflows/ci.yml`: install, lint, test, frontend build, Docker image builds.
- `.github/workflows/deploy.yml`: after CI passes on `main`, triggers a Render deploy hook, waits for `/api/health`, then builds the frontend and publishes to Netlify. Required secrets: `RENDER_DEPLOY_HOOK_URL`, `BACKEND_URL`, `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID`.
- Suggested hosting: MongoDB Atlas (database), Render web service from `backend/` (set `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL` = your frontend URL, optional `REDIS_URL`), Netlify or Vercel for `frontend/` (set `VITE_API_URL=https://<api-host>/api`). SPA rewrites are included (`_redirects`, `vercel.json`).
- Render's disk is ephemeral by default: attach a persistent disk or move uploads to object storage before relying on them.
- Never run the seed against a production database. It refuses when `NODE_ENV=production` unless `ALLOW_SEED=true`.
- **Rollback**: redeploy the previous commit from Render/Netlify. Schema changes in this release are additive, so rolling back the app does not require a database rollback.

## Status and limitations
Implemented across CE-1, CE-2 and ETE: everything above. Be aware of:
- **Not verified end to end by the author**: the build environment had no MongoDB, Redis, Docker or SMTP server. The frontend builds, lint passes, and the 23 security tests pass there. The integration tests, real email delivery, Docker setup, CI workflows and deployment workflow have not been executed, so run them and fix anything that surfaces.
- **Transactions**: stock updates use atomic conditional updates with compensation rather than multi-document transactions (which need a MongoDB replica set). A server crash between steps could leave stock reserved without an order; the audit trail makes this detectable.
- **Roles live in the JWT**, so a role change takes effect at next login (supplier approval status is the exception: it is checked in the database on every request). Changing a password does not sign out other sessions. Tokens are kept in localStorage; httpOnly cookies would be stronger.
- **Seed history** (40 sample orders) does not deduct stock.
- Product images in the seed come from a keyword image service and need internet access.
- No payments, supplier document uploads (only a tax ID is collected) or real-time updates. Email addresses are not verified at signup. Forecasting is a transparent rule, not a prediction model.
