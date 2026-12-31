# FoodCircle — Surplus Food Donation & NGO Coordination System

A full-stack web platform connecting **Food Donors**, **Verified NGOs**, **Volunteers**, and **Administrators** to reduce surplus food waste through explainable matching, consent-based live GPS tracking, and single-use QR handover verification.

---

## Key Features

- **Real End-to-End API Integration**: Every active page (Landing, Catalog, Details, Leaderboard, Notifications, Settings, Donor Hub, NGO Portal, Volunteer Dispatch, and Admin Panel) communicates directly with the Express + Prisma backend — no `localStorage` mocks or fabricated counters.
- **Role-Based Auth & Governance**: `DONOR`, `NGO`, `VOLUNTEER`, and `ADMIN` roles with `bcryptjs`, HTTP-only JWT cookies + Bearer token support, SHA-256-hashed single-use password reset tokens (`POST /auth/forgot-password`, `POST /auth/reset-password`, optional `EMAIL_WEBHOOK_URL`), CSRF `Origin` validation for cookie-authenticated mutations, permanent-ban enforcement across REST and Socket.IO, rate limiting, and immutable admin audit logs.
- **Food Safety & Donation Lifecycle**: Mandatory 4-point donor safety checklist, allergen notices, recomputed safety warnings on updates, validated image uploads with **binary magic-byte inspection** (JPEG/PNG/WebP, max 5 MB) and automatic old-image cleanup via `utils/storage.js`, transactional request acceptance, safety issue reporting, and an automated 60-second expiry job.
- **Transparent Donor–NGO Matching**: Deterministic weighted scoring (Distance 30%, Category 20%, Quantity 20%, Urgency 15%, Capacity 15%) with plain-language explanations and accept/ignore feedback.
- **Atomic Dispatch, Live Maps & Single-Use QR Handoffs**: Conditional `updateMany` guards prevent double-claims and concurrent QR replay. 256-bit pickup and delivery QR tokens are verified with `crypto.timingSafeEqual`, rendered with `qrcode`, scannable via native browser camera `BarcodeDetector` (with manual token fallback), and scoped strictly to the Donor/NGO owning each leg.
- **CI & Clean Architecture**: GitHub Actions workflow (`.github/workflows/ci.yml`) runs Prisma validation/generation, backend tests, frontend tests, and production Vite builds on every push and pull request.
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
