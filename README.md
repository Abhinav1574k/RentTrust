# RentTrust — Direct Rental Discovery & Digital Verification Platform

RentTrust is a full-stack residential rental platform designed to connect **verified tenants** and **verified property owners** directly while maintaining structured property verification, scheduled property visits, real-time messaging, Gemini-powered rental discovery, and centralized administrative trust & safety oversight.

> **Public Deployment Status:** Configured for production deployment on **Vercel** (frontend) + **Render** (FastAPI backend) + **MongoDB Atlas** (database) + **Cloudinary** (durable private documents & property image storage). Replace placeholder URLs and secrets with live deployment credentials during provisioning.

---

## Problem Statement

Urban rental markets frequently suffer from fake listings, unverified brokers, duplicate deposits, opaque applicant screening, and fragmented communication channels. RentTrust addresses these trust gaps by requiring auditable digital identity/authority verification for both tenants and owners, enforcing independent per-property verification before listing publication, gating direct messaging behind legitimate applications, and equipping administrators with moderation and immutable audit trails—without claiming government certification or guaranteed fraud immunity.

---

## Core Features

1. **Role-Based Authentication & Session Security**
   - Public registration strictly restricted to `tenant` and `owner` roles (`reviewer` and `admin` require server-side provisioning).
   - Argon2id password hashing (`pwdlib[argon2]`), JWT signed with `HS256` inside `HttpOnly` cookies, token revocation list (`revoked_tokens` TTL index), global session invalidation (`token_version`), and CSRF `Origin` validation.
2. **Digital Verification & Private Evidence Review**
   - Separate verification workflows and statuses for Tenants (`tenant_identity`), Owners (`owner_identity`), and individual Properties (`property_verifications`).
   - Private evidence uploads (PDF, JPEG, PNG up to 5 MB) validated via MIME + magic bytes + filename sanitization, stored outside public web roots (`local_private` or `cloudinary` `type=authenticated`), streamed strictly to authorized owners/reviewers/admins.
3. **Property Management & Publication Gate**
   - Multi-image property creation/editing (`MAX_PROPERTY_IMAGES=8`) with server-side enforcement requiring approved owner verification, approved property verification, >=1 image, and valid descriptions prior to listing publication.
4. **Public Discovery, Filtering, Maps & Favorites**
   - Search by city, locality, rent bounds, bedrooms, property type, furnishing, availability, and amenities; interactive **Leaflet + OpenStreetMap** map view; paginated results; tenant Saved Favorites (`favorites`).
5. **Rental Applications & Structured Visit Scheduling**
   - Controlled application lifecycle (`submitted -> under_review -> visit_proposed -> visit_confirmed -> completed / declined / withdrawn`) with unique active-application protection, Asia/Kolkata (IST) slot conflict checks, and lifecycle notifications.
6. **Real-Time Direct Messaging**
   - Authenticated **FastAPI WebSockets** (`wss://.../api/ws/messages`) backed by persistent MongoDB conversations and cursor-paginated messages, typing indicators, read receipts, REST fallback, and eligibility gating (`tenant` <-> `owner` on active/applied properties).
7. **Gemini AI Search & Rental Assistant**
   - Natural-language search filter extraction (`POST /api/ai/search`) grounded against the live `discover_public_properties()` MongoDB pipeline, plus an authenticated RentTrust AI assistant (`POST /api/ai/chat`) with strict rate limits (`AI_RATE_LIMIT_MAX_REQUESTS`) and graceful non-blocking fallbacks if the AI key is missing or throttled.
8. **Admin & Trust Management**
   - Platform overview dashboard, user account restriction/reactivation with immediate session & WebSocket invalidation, listing moderation (`hide` / `suspend` / `restore`), trust & safety user reports with internal notes and resolution summaries, and durable filterable `admin_audit_logs`.

---

## Technology Stack

- **Frontend:** React 18, Vite 6, JavaScript, Tailwind CSS v4, React Router v7, Lucide React, Leaflet + OpenStreetMap
- **Backend:** Python 3.12, FastAPI, Uvicorn, Pydantic v2 (`pydantic-settings`), `PyJWT`, `pwdlib[argon2]`, `httpx`, `google-genai`
- **Database:** MongoDB / MongoDB Atlas (`pymongo` `AsyncClient` + indexed schemas & TTL expiry)
- **Storage:** Cloudinary (recommended production) / Local fallback adapters (`local_private` & `local_public` for dev)
- **AI:** Google Gemini API (backend-only `google-genai` SDK)

---

## Production Deployment Architecture

```text
Browser (HTTPS / WSS)
  ├── Static SPA & Edge Routes ──► Vercel (`frontend/vercel.json`, React + Vite build)
  │
  ├── API Requests (/api/*) ─────► Render Web Service (`render.yaml`, FastAPI + Uvicorn --workers 1)
  └── WebSocket (/api/ws/messages) ─┘       │
                                            ├──► MongoDB Atlas (Primary Operational Data & Indexes)
                                            ├──► Cloudinary (Authenticated Docs & Property Photos)
                                            └──► Google Gemini API (Server-side NL Search & Chat)
```

> **Single-Worker WebSocket Constraint:** `ws_manager` (`backend/app/services/ws_manager.py`) and AI rate limits live in-process. Keep `--workers 1` on Render until Redis Pub/Sub and a shared rate-limit store are added for multi-worker horizontal scaling.

---

## Repository Structure

```text
RentTrust/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/           # auth, users, verifications, admin_verifications, properties,
│   │   │   │                     # favorites, applications, notifications, conversations,
│   │   │   │                     # ws_messages, ai, reports, admin, health
│   │   │   ├── dependencies.py   # Cookie/Bearer JWT extraction, revocation, token_version & RBAC
│   │   │   └── router.py         # /api router registration
│   │   ├── core/
│   │   │   ├── config.py         # Settings, CORS, production validation & origin helper
│   │   │   └── security.py       # Argon2id hashing & PyJWT encode/decode
│   │   ├── database/
│   │   │   └── mongodb.py        # AsyncClient connection & index/TTL initialization
│   │   ├── models/               # MongoDB document builders
│   │   ├── schemas/              # Pydantic v2 request/response contracts
│   │   └── services/             # auth, verification, storage, image_storage, property,
│   │                             # favorite, application, notification, messaging, ws_manager,
│   │                             # ai_service, report_service, moderation_service, admin_service, audit_service
│   ├── scripts/
│   │   └── provision_reviewer.py # CLI to create reviewer/admin accounts safely
│   ├── .env.example
│   ├── main.py                   # FastAPI app factory, CSRF Origin middleware, CORS, lifespan
│   └── requirements.txt
├── frontend/
│   ├── public/properties/        # Static fallback SVG illustrations
│   ├── src/
│   │   ├── components/           # Navbar, Footer, PropertyForm, DocumentUploader, ConversationChatPane,
│   │   │                         # AINaturalSearchBar, AIRentalAssistant, PropertyMap, ReportIssueModal, ui/
│   │   ├── context/AuthContext.jsx
│   │   ├── layouts/MainLayout.jsx
│   │   ├── pages/                # Home, Explore, PropertyDetail, Dashboards, KYC pages,
│   │   │                         # Applications, Messages, Reports, and admin/* pages
│   │   ├── routes/AppRoutes.jsx
│   │   └── services/api.js       # Credentialed fetch wrapper + WS URL builder
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vercel.json               # SPA fallback rewrite for nested client-side routes
│   └── vite.config.js
├── .gitignore
├── render.yaml                   # Render Web Service deployment blueprint
└── README.md
```

---

## Local Development Setup

### Prerequisites
- Python **3.11+**
- Node.js **18+** & `npm`
- Local MongoDB (`mongod` on `localhost:27017`) or MongoDB Atlas URI

### 1. Backend Setup
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit backend/.env and set a strong JWT_SECRET_KEY (and optional GEMINI_API_KEY)
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
Verify: `GET http://localhost:8000/api/health` returns `{"status": "ok", ..., "database": "connected"}`.

Provision an initial Reviewer or Admin account (public registration blocks elevated roles):
```bash
cd backend
.venv/bin/python -m scripts.provision_reviewer \
  --email admin@renttrust.example \
  --name "RentTrust Admin" \
  --role admin
```

### 2. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
# Defaults to VITE_API_BASE_URL=http://localhost:8000/api in Vite dev mode
npm run dev
```
Open `http://localhost:5173`.

---

## Environment Variables Reference

### Backend (`backend/.env.example`)
| Variable | Purpose | Production Requirement |
|---|---|---|
| `APP_ENV` | `development` or `production` | Must be `production` (disables `/docs`, enforces secret checks) |
| `MONGODB_URI` | MongoDB connection URI | MongoDB Atlas SRV URI (`mongodb+srv://...`) |
| `MONGODB_DB_NAME` | Database name | e.g. `renttrust` |
| `CORS_ORIGINS` | Allowed frontend origins (comma-separated) | Exact HTTPS frontend origin(s), never `*` |
| `JWT_SECRET_KEY` | HS256 signing secret | Strong 32+ char random secret (`openssl rand -hex 32`) |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | Session TTL (minutes) | Default `60` |
| `COOKIE_SECURE` | `HttpOnly` cookie `Secure` flag | `true` over HTTPS |
| `COOKIE_SAMESITE` | `lax`, `strict`, or `none` | `lax` if same registrable domain / reverse proxy; `none` (with `COOKIE_SECURE=true`) if cross-site `*.vercel.app` ↔ `*.onrender.com` |
| `COOKIE_DOMAIN` | Optional shared domain | Leave empty for host-only cookies, or set `.yourdomain.com` for shared subdomain cookies |
| `DOCUMENT_STORAGE_BACKEND` | Private KYC doc storage | `cloudinary` (`local_private` is non-durable on ephemeral PaaS) |
| `PROPERTY_IMAGE_STORAGE_BACKEND` | Property image storage | `cloudinary` (`local_public` is non-durable on ephemeral PaaS) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cloudinary backend-only credentials | Required when using `cloudinary` storage |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Backend-only Gemini API credentials | Set valid key & supported model (`gemini-2.5-flash`) |

### Frontend (`frontend/.env.example`)
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Public backend API base URL (e.g., `https://renttrust-api.onrender.com/api`, or `/api` when using a same-origin proxy). Never put secrets here. |
| `VITE_WS_BASE_URL` | Optional explicit WebSocket base URL if REST uses a proxy while WS connects directly (`https://renttrust-api.onrender.com/api` or `wss://...`). |
| `VITE_APP_NAME` | Application brand name (`RentTrust`). |

---

## Cloud Production Setup Guide

### 1. MongoDB Atlas Setup
1. Create an Atlas cluster and a dedicated least-privilege database user (`readWrite` on the `renttrust` database only — never commit credentials).
2. Configure Network Access allowlist (or Render static outbound IPs / temporary `0.0.0.0/0` with TLS + SCRAM auth while validating).
3. Copy the `mongodb+srv://...` URI into `MONGODB_URI` on Render. FastAPI startup (`mongodb.connect()`) initializes all indexes and TTL indexes (`revoked_tokens.expires_at`) idempotently.

### 2. Render Backend Deployment
1. Push the repository to GitHub (confirm `.gitignore` excludes `.env`, `private_storage/`, `property_images/`).
2. Connect the repository in Render using [`render.yaml`](file:///home/cypher/abhinavs/Main/PACKAGE/PLACEMENT/PROJECTS/Major%20Projects/RentTrust/render.yaml):
   - Root Directory: `backend`
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips='*' --workers 1`
   - Health Check Path: `/api/health`
3. Configure all secret environment variables in Render Dashboard (`MONGODB_URI`, `CORS_ORIGINS`, `JWT_SECRET_KEY`, `CLOUDINARY_*`, `GEMINI_API_KEY`), set `COOKIE_SECURE=true`, and provision an Admin/Reviewer account via Render Shell using `python -m scripts.provision_reviewer`.

### 3. Vercel Frontend Deployment
1. Import the repository into Vercel with Root Directory set to `frontend` (Framework Preset: Vite, Output Directory: `dist`).
2. [`frontend/vercel.json`](file:///home/cypher/abhinavs/Main/PACKAGE/PLACEMENT/PROJECTS/Major%20Projects/RentTrust/frontend/vercel.json) provides SPA fallback rewrites so nested React Router paths never 404 on browser refresh.
3. Set `VITE_API_BASE_URL` to your deployed Render API URL (`https://<your-service>.onrender.com/api`).
4. **Cross-Site Cookie Architecture Note:**
   - **Preferred:** Use custom subdomains under one registrable domain (e.g., `app.yourdomain.com` on Vercel and `api.yourdomain.com` on Render) with `COOKIE_SAMESITE=lax`, `COOKIE_SECURE=true`, and `COOKIE_DOMAIN=.yourdomain.com`. First-party cookies work reliably across Chrome, Firefox, and Safari ITP for both REST and `wss://` WebSockets.
   - **Alternative (`*.vercel.app` ↔ `*.onrender.com`):** Set `COOKIE_SAMESITE=none` + `COOKIE_SECURE=true` + exact `CORS_ORIGINS=https://<your-app>.vercel.app`. Note that browsers with strict third-party cookie blocking (e.g., Safari ITP / Incognito) may block cross-site cookies without a shared parent domain.

---

## Known Limitations & Security Considerations

- **Single-Worker Realtime & Rate Limiting:** WebSocket connections (`ConnectionManager`) and AI per-user sliding-window limits run in memory; scaling beyond `--workers 1` requires Redis Pub/Sub and a shared Redis counter.
- **No Automated Email Reset/Verification SMTP:** Account verification links and self-service password reset emails are not integrated in this release.
- **Verification Scope Disclaimer:** RentTrust platform verification evaluates uploaded supporting documents to establish accountability; it is not a government registry check and does not legally certify title or guarantee a fraud-free transaction.
- **Ephemeral Filesystem Protection:** Local `private_storage/` and `property_images/` adapters are intended strictly for local development and are non-durable on PaaS deployments unless Cloudinary or a persistent disk is configured.

---

## Final Demonstration Checklist

Use controlled test accounts only (never real government IDs or production secrets):

1. **Landing Page** — Visit `/` on desktop and mobile; verify layout, hero, trust sections, and footer live health badge (`API & Database Connected`).
2. **Tenant Registration & Login** — Register a Tenant via `/register` -> lands on `/dashboard/tenant`; refresh page to verify persisted `HttpOnly` cookie session.
3. **Tenant Verification** — Complete `/verification/tenant` steps, upload a sample PDF/PNG document, and submit for review.
4. **Owner Registration & Verification** — Register an Owner in a separate browser/incognito window -> complete `/verification/owner` -> submit evidence.
5. **Property Creation & Publication** — Create a listing via `/owner/properties/new`, upload property photos and ownership proof, confirm publication is blocked until approvals complete.
6. **Verification Review** — Sign in as Reviewer at `/login` -> approve Tenant, Owner, and Property verification in `/admin/verifications` -> Owner publishes listing.
7. **Property Discovery & AI Search** — Browse `/properties` (filters, sort, Leaflet map) and run a query in the Gemini **AI Natural Language Search** bar.
8. **Property Details & Favorites** — Open `/properties/:propertyId`, inspect trust badges, owner/property verification indicators, gallery images, and toggle **Save Property**.
9. **Rental Application** — Submit a rental application as Tenant with move-in details.
10. **Visit Scheduling** — Owner moves application to Review and proposes IST visit slots (`/owner/applications/:id`); Tenant confirms a slot (`/tenant/applications/:id`).
11. **Real-Time Messaging** — Open `/owner/messages` and `/tenant/messages` side by side; send messages and verify instant WebSocket delivery without page reload.
12. **Gemini Rental Assistant** — Open the **RentTrust AI** drawer, ask a platform or property search question, and confirm grounded database responses.
13. **User Reporting** — Submit a concern via the Report dialog and verify status visibility at `/reports`.
14. **Admin Dashboard** — Sign in as Admin -> inspect live MongoDB metrics at `/admin/dashboard`.
15. **Property Moderation & User Management** — Hide/restore a listing on `/admin/properties`, resolve a report on `/admin/reports`, and test account restriction/reactivation on `/admin/users`.
16. **Audit Logs** — Verify every administrative, moderation, and verification review action is recorded cleanly in `/admin/audit-logs`.

