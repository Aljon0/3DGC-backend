# 3DGC Backend (Double Seven API)

REST API backend for **Double Seven** — a 3D garment customization platform. Handles user profiles, order checkout, inventory, design assets, customer support chat, business settings, and admin reporting. Built with Express and [Supabase](https://supabase.com) for authentication, PostgreSQL, and file storage.

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (ES modules) |
| Framework | Express 5 |
| Database & Auth | Supabase (PostgreSQL + Auth) |
| File Storage | Supabase Storage |
| Security | Helmet, CORS, JWT verification |
| Uploads | Multer (in-memory) |

## Features

- **Users** — Profile sync, self-service profile updates, admin user management and bans
- **Orders** — Customer checkout with 3D canvas snapshots, walk-in orders, status updates, payment receipt uploads
- **Inventory** — Admin CRUD for stock items and low-stock alerts
- **Designs** — Customizer elements and templates (read for customers, manage for admins)
- **Chat** — Customer–admin messaging with image attachments and unread counts
- **Settings** — Business info, pricing rules, and price validation
- **Reports** — Dashboard stats, monthly revenue, transactions, and summaries (admin only)

## Project Structure

```
3DGC-backend/
├── app.js                  # Express app setup, middleware, route mounting
├── server.js               # Startup, Supabase connectivity check
├── preload.cjs             # TLS workaround loaded before the app
├── config/
│   └── supabase.js         # Supabase anon + service-role clients
├── controllers/            # Request handlers
├── services/               # Business logic and Supabase queries
├── routes/                 # Route definitions
├── middleware/
│   ├── auth.middleware.js  # JWT verification via Supabase Auth
│   ├── rbac.middleware.js  # Role and account-status guards
│   └── upload.middleware.js
└── .env.example            # Environment variable template
```

## Prerequisites

- **Node.js** 18+ (recommended)
- A **Supabase** project with the required tables, RLS policies, and storage buckets configured
- A **React frontend** (or any client) that obtains Supabase JWTs and sends them as `Authorization: Bearer <token>`

## Getting Started

### 1. Clone and install

```bash
git clone <repository-url>
cd 3DGC-backend
npm install
```

### 2. Configure environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Project URL from Supabase Dashboard → Settings → API |
| `SUPABASE_ANON_KEY` | Public anon key (used for JWT verification) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key — **server only, never expose to the client** |
| `PORT` | Server port (default: `5000`) |
| `NODE_ENV` | `development` or `production` |
| `CORS_ORIGIN` | Allowed frontend origin (e.g. `http://localhost:5173`) |
| `BUCKET_SNAPSHOTS` | Storage bucket for order canvas snapshots |
| `BUCKET_RECEIPTS` | Storage bucket for payment receipts |
| `BUCKET_ASSETS` | Storage bucket for design element/template assets |
| `BUCKET_AVATARS` | Storage bucket for user avatars |

### 3. Create Supabase Storage buckets

Create buckets in Supabase Storage matching the names in your `.env` (defaults: `order-snapshots`, `payment-receipts`, `design-assets`, `avatars`).

### 4. Run the server

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start
```

On startup, the server pings the `settings` table to confirm Supabase connectivity before accepting traffic.

## API Overview

Base URL: `http://localhost:5000` (or your deployed host).

### Health

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | — | Liveness check for deployment platforms |

### Users

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/users/sync` | Customer | Sync auth user to `profiles` table |
| `GET` | `/api/users/me` | Customer | Get current profile |
| `PATCH` | `/api/users/me` | Customer | Update current profile |
| `GET` | `/api/admin/users` | Admin | List all users |
| `PATCH` | `/api/admin/users/:id/ban` | Admin | Ban or unban a user |

### Orders

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/orders/checkout` | Customer | Place order (`multipart/form-data`: `snapshot` + `orderData`) |
| `POST` | `/api/orders/walk-in` | Admin | Create walk-in order (JSON) |
| `GET` | `/api/orders` | Customer / Admin | List orders (scoped by role) |
| `GET` | `/api/orders/:id` | Customer / Admin | Order detail |
| `PATCH` | `/api/orders/:id/status` | Admin | Update order status |
| `POST` | `/api/orders/:id/receipt` | Customer | Upload payment receipt (`multipart/form-data`) |

### Inventory (admin only)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/inventory` | List all items |
| `GET` | `/api/inventory/low-stock` | Low-stock items |
| `GET` | `/api/inventory/:id` | Single item |
| `POST` | `/api/inventory` | Create item |
| `PATCH` | `/api/inventory/:id` | Update item |
| `DELETE` | `/api/inventory/:id` | Delete item |

### Designs

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/designs/elements` | Authenticated | List customizer elements |
| `POST` | `/api/designs/elements` | Admin | Create element (`asset` file) |
| `DELETE` | `/api/designs/elements/:id` | Admin | Delete element |
| `GET` | `/api/designs/templates` | Authenticated | List published templates |
| `GET` | `/api/designs/templates/:id` | Authenticated | Template detail |
| `POST` | `/api/designs/templates` | Admin | Create template |
| `PATCH` | `/api/designs/templates/:id` | Admin | Update template |
| `DELETE` | `/api/designs/templates/:id` | Admin | Delete template |

### Chat

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/chat/conversations` | Customer / Admin | List conversations |
| `GET` | `/api/chat/conversations/:id/messages` | Customer / Admin | Paginated messages |
| `POST` | `/api/chat/send` | Customer / Admin | Send message (`text` and/or `image`) |
| `PATCH` | `/api/chat/conversations/:id/read` | Customer / Admin | Mark thread as read |
| `GET` | `/api/chat/unread` | Admin | Unread message count |

### Settings

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/settings` | Authenticated | Get pricing and business settings |
| `PATCH` | `/api/settings` | Admin | Update settings |
| `POST` | `/api/settings/validate-price` | Authenticated | Validate and preview a configuration price |

### Reports (admin only)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/reports/dashboard` | Dashboard stat cards |
| `GET` | `/api/reports/monthly-revenue` | Monthly revenue vs supply cost |
| `GET` | `/api/reports/transactions` | Transaction list / export data |
| `GET` | `/api/reports/summary` | Report header totals |

## Authentication

Protected routes require a Supabase access token:

```
Authorization: Bearer <supabase_access_token>
```

The `verifyToken` middleware validates the JWT with Supabase Auth, loads (or auto-creates) the user's `profiles` row, and attaches it to `req.user`. Banned accounts receive `403 Account suspended`.

**Roles:** `customer` (default) and `admin`. Admin-only routes use the `requireAdmin` middleware.

## File Uploads

Uploads are handled in memory via Multer and streamed to Supabase Storage — nothing is written to the server disk.

| Upload | Field name | Max size | Allowed types |
|---|---|---|---|
| Order snapshot | `snapshot` | 8 MB | JPEG, PNG, WebP |
| Payment receipt | `receipt` | 5 MB | JPEG, PNG, WebP |
| Design asset | `asset` | 10 MB | JPEG, PNG, WebP |
| Chat image | `image` | 5 MB | JPEG, PNG, WebP |

## CORS

By default, requests are allowed from:

- `CORS_ORIGIN` (from `.env`)
- `http://localhost:3000`
- `http://localhost:5173` (Vite)
- `http://localhost:4173` (Vite preview)

Requests with no `Origin` header (e.g. Postman, curl) are also permitted.

## Deployment

The `/health` endpoint returns a JSON status payload suitable for Railway, Render, and similar platforms. Set `NODE_ENV=production` in your deployment environment and configure all required Supabase variables.

## License

ISC
