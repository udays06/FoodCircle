# FoodCircle — Surplus Food Donation & NGO Coordination System

A full-stack web platform connecting **Food Donors**, **Verified NGOs**, **Volunteers**, and **Administrators** to reduce surplus food waste through explainable matching, consent-based live GPS tracking, and single-use QR handover verification.

---

## Key Features

- **Real End-to-End API Integration**: Every active page (Landing, Catalog, Details, Leaderboard, Notifications, Settings, Donor Hub, NGO Portal, Volunteer Dispatch, and Admin Panel) communicates directly with the Express + Prisma backend — no `localStorage` mocks or fabricated counters.
- **Role-Based Auth & Governance**: `DONOR`, `NGO`, `VOLUNTEER`, and `ADMIN` roles with `bcryptjs`, HTTP-only JWT cookies + Bearer token support, **rotating 256-bit refresh tokens** (`POST /auth/refresh`), SHA-256-hashed single-use password reset tokens (`POST /auth/forgot-password`, `POST /auth/reset-password`, optional `EMAIL_WEBHOOK_URL`), CSRF `Origin` validation, permanent-ban enforcement across REST and Socket.IO, rate limiting, and immutable admin audit logs.
- **Database, Backups & Cloud Storage**: Indexed SQLite schema (`backend/prisma/schema.prisma`) for zero-setup dev plus production PostgreSQL blueprint (`backend/prisma/schema.postgresql.prisma`), automated cross-platform backup script (`node backend/scripts/backup-db.js --keep=14`), and **zero-dep signed Cloudinary upload adapter** (`backend/src/utils/storage.js`) with local disk fallback.
- **Food Safety & Donation Lifecycle**: Mandatory 4-point donor safety checklist, assisted food category suggestion (manual confirmation required), allergen notices, recomputed safety warnings, binary magic-byte image validation, transactional request acceptance, destructive-action confirmation dialogs, safety issue reporting, and an automated 60-second expiry job.
- **Volunteer Ratings, CSV Exports & Impact Certificates**: Post-delivery 1–5 star volunteer ratings (`POST /deliveries/:deliveryId/rating`), formula-safe CSV history exports, interactive Food Waste & Environmental Impact Calculator (with explicit assumptions), and downloadable PNG **Digital Impact Certificates** built from verified delivery records.
- **UI/UX, Multilingual & Real Photography**: Warm off-white & forest/fresh green SaaS identity (`Manrope` + `Inter`), crisp inline SVG icon set, authentic editorial photography in `frontend/public/images/` (transparently labeled when illustrative), **English / Kannada / Telugu** switcher, shimmer loading skeletons, global `aria-live` toast notifications, `ErrorBoundary`, drag-and-drop image previews, offline form draft auto-save, favourites, pagination, list/map view toggle, and optional Playwright E2E suite (`frontend/e2e/smoke.spec.js`).
- **Role Dashboards & Monitoring**: Donor (create/edit/bulk publish, requests, pickup QR, ratings, CSV, PNG certificates), NGO (weighted matching, capacity/requirements form, requests, volunteer dispatch, delivery QR, ratings, CSV, PNG certificates), Volunteer (available tasks, consent GPS, OSRM map, camera QR scanner, ratings), Admin (verification queue, account controls, **safety reports moderation**, **delivery monitoring**, audit trail CSV), `X-Response-Time` + slow-request warnings, optional `ERROR_WEBHOOK_URL`, and green GitHub Actions CI.
- **Clean Client-Side Routing & Security**: Zero-dependency History API routing (`/`, `/listings`, `/donations/:id`, `/leaderboard`, `/donor`, `/ngo`, `/volunteer`, `/admin`, `/notifications`, `/settings`, `/login`, `/signup`), HTML escaping in Leaflet popups, CSP/HSTS/Permissions-Policy headers, and strict UUID param validation.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, CSS Variables (Light/Dark + Reduced Motion), Leaflet, `qrcode`, `socket.io-client` |
| **Backend** | Node.js, Express 4, Zod 4, Multer 2, Socket.IO 4 |
| **Database & ORM** | Prisma ORM (`v6.19.3`) — SQLite out of the box for local dev; PostgreSQL-ready for production |
| **Auth & Security** | JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, sliding-window rate limiting |
| **Routing & Maps** | OpenStreetMap / CARTO tiles, Leaflet, OSRM with timeout + straight-line fallback |

---

## Frontend Routes

| Path | View | Access |
| :--- | :--- | :--- |
| `/` | Live Landing Page, KPIs, Active Feed, Verified NGOs | Public |
| `/listings` | Filterable Surplus Catalog | Public |
| `/donations/:id` | Donation Details, Safety Warnings, Request & Report | Public (actions require auth) |
| `/leaderboard` | Live Database Donor Leaderboard | Public |
| `/login` / `/signup` | Authentication & Role Onboarding | Public |
| `/donor` | Donor Hub, Batch Publishing, Requests, Pickup QR | `DONOR` |
| `/ngo` | NGO Portal, Match Scores, Requests, Delivery QR | `NGO` |
| `/volunteer` | Task Dispatch, Consent GPS, Live Map, QR Verification | `VOLUNTEER` |
| `/notifications` | Persistent & Real-Time Alerts | Authenticated |
| `/settings` | Profile Updates, Theme Toggle, Saved Alert Preferences | Authenticated |
| `/admin` | User Management, Verifications, Reports, Audit Trail | `ADMIN` |

---

## Getting Started

### Prerequisites
- **Node.js** `v18+`
- **npm** `v9+`

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment Variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.

Default `backend/.env.example` matches `backend/prisma/schema.prisma` (`provider = "sqlite"`, `DATABASE_URL="file:./dev.db"`) for zero-setup local development.

| Variable | Description | Default / Example |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP port | `5000` |
| `NODE_ENV` | `development`, `test`, or `production` | `development` |
| `CLIENT_URL` | Allowed CORS origin(s), comma-separated | `http://localhost:5173` |
| `ROUTING_API_URL` | OSRM routing endpoint | `https://router.project-osrm.org/route/v1/driving` |
| `DATABASE_URL` | SQLite or PostgreSQL connection string | `file:./dev.db` |
| `JWT_SECRET` | Secret for signing JWTs (use 32+ random bytes in prod) | `change_this_to_a_strong_random_secret` |
| `JWT_EXPIRES_IN` | JWT expiration | `7d` |
| `ADMIN_EMAIL` | Initial admin email (`seed:admin`) | `admin@foodcircle.local` |
| `ADMIN_PASSWORD` | Initial admin password (`seed:admin`) | `ChangeMeStrongAdminPassword123!` |
| `ADMIN_FULL_NAME` | Initial admin display name | `System Administrator` |

### 3. Initialize Database & Seed
```bash
cd backend
npx prisma db push
npx prisma generate
npm run seed:admin
# Optional sample dataset for local testing:
npm run seed:all
```

### 4. Run Locally
From the repository root:
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1/health`

### 5. Run Tests & Build
```bash
npm test
npm run build:frontend
```

---

## Core API Endpoints (`/api/v1`)

- **Health & Public Overview**: `GET /health`, `GET /analytics/impact`, `GET /catalog/overview`
- **Public Catalog (no private street addresses)**: `GET /catalog/donations`, `GET /catalog/donations/:id`, `GET /catalog/ngos`, `GET /catalog/leaderboard`
- **Protected Catalog Views**: `GET /catalog/deliveries`, `GET /catalog/requests` (scoped to `req.user`)
- **Auth (rate-limited)**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`
- **Donations**: `POST /donations`, `GET /donations/my`, `PATCH /donations/:id`, `PATCH /donations/:id/cancel`, `PATCH /donations/requests/:requestId`, `GET /donations`, `POST /donations/:id/requests`, `POST /donations/:id/report`
- **Matching**: `GET /recommendations/donations/:donationId/ngos`, `GET /recommendations/ngos/donations`, `POST /recommendations/actions`
- **Deliveries & Tracking**: `POST /deliveries/donations/:donationId/request-volunteer`, `GET /deliveries/available`, `GET /deliveries/my`, `POST /deliveries/:deliveryId/accept`, `GET /deliveries/:deliveryId`, `GET /deliveries/:deliveryId/route`, `POST /deliveries/:deliveryId/location`, `POST /deliveries/:deliveryId/location/stop`, `POST /deliveries/:deliveryId/confirm-pickup`, `POST /deliveries/:deliveryId/start-transit`, `POST /deliveries/:deliveryId/confirm-delivery`, `PATCH /deliveries/:deliveryId/cancel`
- **Notifications & Dashboards**: `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`, `GET /notifications/preferences`, `PATCH /notifications/preferences`, `GET /dashboards/donor`, `GET /dashboards/ngo`, `GET /dashboards/volunteer`
- **Admin (`ADMIN` only)**: `GET /admin/dashboard`, `GET /admin/users`, `PATCH /admin/users/:userId/status`, `PATCH /admin/users/:userId/block`, `DELETE /admin/users/:userId`, `PATCH /admin/ngos/:ngoId/verify`, `PATCH /admin/donors/:donorId/verify`, `PATCH /admin/volunteers/:volunteerId/verify`, `GET /admin/verifications/history`, `GET /admin/reports`, `PATCH /admin/reports/:reportId`, `GET /admin/donations`, `GET /admin/deliveries`, `GET /admin/audit-logs`

---

## Deployment

- **Frontend (Vercel)**: `frontend/vercel.json` is preconfigured with SPA fallback rewrites and API proxy rewrites targeting the Render backend (`https://foodcircle-s4sq.onrender.com`). Update `destination` if deploying your own backend instance.
- **Backend (Render / Railway / Fly.io)**: Root directory `backend`, build command `npm install && npx prisma generate`, start command `npm start`. For PostgreSQL in production, change `provider = "sqlite"` to `provider = "postgresql"` in `backend/prisma/schema.prisma`, set `DATABASE_URL`, and run `npx prisma migrate deploy` (and consider S3/Cloudinary instead of local disk `/uploads` on ephemeral hosts).

---

## License

MIT
