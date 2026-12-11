# AP Chilli Storage Network

**Find Storage. Check Availability. Compare Prices. Store Chilli Safely.**

An independent full-stack agricultural technology platform connecting Andhra Pradesh chilli farmers with admin-verified cold storage facilities, warehouses, and godowns across all **26 official districts** of Andhra Pradesh (`State → District → Mandal → Village → Storage`).

---

## Core Architecture

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router v7 + bilingual **English & Telugu (`తెలుగు`)** UI switcher.
- **Backend Server (`server.ts`)**: Express server serving Vite middleware in development and `dist/` in production on port `3000`, hosting:
  - `GET /api/health` — runtime health check
  - `POST /api/assistant/chat` — server-side bilingual Gemini AI Storage Assistant (`@google/genai`) grounded strictly in verified Firestore records
  - `POST /api/maps/geocode` — server-side Google Maps Geocoding REST proxy (keeps REST geocoding server-side)
- **Database & Auth**: Dedicated Firebase project (`firebase-applet-config.json`) with Firebase Authentication (Google Sign-In), Cloud Firestore (real-time listeners + atomic `runTransaction` bag reservations), Firebase Storage (photo & verification document uploads), and hardened `firestore.rules` + `storage.rules`.
- **Maps & Routing**: Modern Google Maps Platform integration via `@vis.gl/react-google-maps`, `AdvancedMarker`, Places API (New) `AutocompleteSuggestion`, and Routes API `Route.computeRoutes`.

---

## Three Independent Role-Based Portals

1. **Farmer Portal (`/farmer-portal`)**
   - Farmer profile registration (Full Name, Mobile, Email, AP District/Mandal/Village, Language).
   - Search & filter verified facilities by District, Mandal, Village, PIN code, Storage Type, Available Bags, Max Daily Rent, and GPS proximity.
   - Live availability indicators (`Available Bags = Total Capacity - Occupied Bags - Reserved Bags` with Green/Yellow/Red/Grey status labels).
   - Transparent Rent Calculator (`Bags × Daily Price × Days + Loading + Unloading + Additional`).
   - Booking request submission, live booking history, arrival/departure tracking, notifications, reviews, and support complaints.
2. **Storage Owner Portal (`/owner-portal`)**
   - Owner registration with business details and verification document uploads.
   - Add and manage multiple cold storages, warehouses, or godowns with GPS coordinates (or address lookup), photographs, capacity, and transparent pricing.
   - Live capacity dashboard, estimated revenue, and atomic booking management:
     - Accept booking → atomically reserves bags (`reservedBags += bags`, `availableBags -= bags`)
     - Record actual arrival → converts reserved bags to occupied bags (`reservedBags -= booked`, `occupiedBags += actual`)
     - Record departure → frees occupied bags back to available
     - Cancel / Expire accepted booking → releases reserved bags back to available
3. **Admin Portal (`/admin-portal`)**
   - Strictly protected by server-enforced `firestore.rules` (users can never self-assign admin roles).
   - Verify storage owners, approve or reject facility listings before public display, manage farmers/owners/listings, add AP mandals/villages, review complaints, inspect audit logs, and export CSV analytics.
   - Optional clearly-labelled `[SAMPLE TEST]` facility generator for testing workflows (never added automatically; every test record is explicitly tagged `isSample: true` and removable).

---

## Environment Configuration

Copy `.env.example` to `.env` (or configure secrets in your hosting environment):

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
VITE_GOOGLE_MAPS_API_KEY="MY_GOOGLE_MAPS_API_KEY"
APP_URL="http://localhost:3000"
```

- `GEMINI_API_KEY` is used **only on the server** (`server.ts`) and never exposed to client code.
- `VITE_GOOGLE_MAPS_API_KEY` is used for interactive Maps JS, Places (New), and Routes in the browser (and read server-side by `/api/maps/geocode`). Restrict your key by HTTP referrer and API allowlist in Google Cloud Console before public production use.

---

## Local Development & Deployment

```bash
# Install dependencies
npm install

# Run security rules linter
npm run lint:rules

# Start full-stack dev server (Express + Vite on port 3000)
npm run dev

# Type-check and build production bundle
npm run lint
npm run build

# Start production server (serves dist/ + /api/* on port 3000)
npm start
```

### Firebase Rules Deployment

- Firestore security rules live in `/firestore.rules` (validated against `/eslint.config.mjs` using `@firebase/eslint-plugin-security-rules` and schema documented in `/firebase-blueprint.json`).
- Storage security rules live in `/storage.rules`.
- Review and tighten both rule files in the Firebase Console before launching publicly.

---

## Security & Verification Report

- **RBAC & Privilege Escalation Prevention**: `firestore.rules` enforces default-deny, requires verified auth tokens for admin access, forbids clients from writing `role: "admin"` or modifying `admins` documents without existing admin authorization, and restricts `approvalStatus` / `verificationStatus` transitions to admins.
- **PII Isolation**: Farmer and owner private records (`farmers`, `storage_owners`, `users`, `notifications`, `complaints`, `storage_payments`) are readable only by the owning user or an admin.
- **Atomic Capacity Integrity**: All booking acceptance, arrival, departure, and cancellation transitions run inside Firestore `runTransaction` and validate `availableBags == totalCapacity - occupiedBags - reservedBags` both in application logic and in `firestore.rules`.
- **Data Integrity**: Platform statistics on the homepage and portals compute strictly from live Firestore records; zero fake facilities, phone numbers, or prices are hardcoded.
