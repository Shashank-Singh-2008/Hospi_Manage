# Carewell HMS — Hospital Management System

[![Live Demo](https://img.shields.io/badge/Live%20Demo-hospi--manage--nine.vercel.app-1B4D3E?style=flat-square&logo=vercel&logoColor=white)](https://hospi-manage-nine.vercel.app)
[![Next.js](https://img.shields.io/badge/Next.js-15-111827?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-2F6F5E?style=flat-square&logo=postgresql&logoColor=white)](https://neon.tech/)
[![Production Status](https://img.shields.io/badge/Status-Production%20Live-22863A?style=flat-square)](https://hospi-manage-nine.vercel.app/api/health)
[![CI](https://github.com/Shashank-Singh-2008/Hospi_Manage/actions/workflows/ci.yml/badge.svg)](https://github.com/Shashank-Singh-2008/Hospi_Manage/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

A full-stack, enterprise-style Hospital Management System built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Lucide React**, **Recharts**, **jsPDF**, and a **dual-mode database layer**:

- **Production / Vercel:** **PostgreSQL** (`pg`) hosted on **Neon** — works with **Neon**, **Supabase**, Railway, or any Postgres provider via `DATABASE_URL` (auto-creates schema and seeds demo data safely on first request using a PostgreSQL advisory lock).
- **Local Zero-Setup Dev:** **SQLite** (`node:sqlite`) automatically when `DATABASE_URL` is unset (`./data/hms.db`).

### Live Application

- **App URL:** [https://hospi-manage-nine.vercel.app](https://hospi-manage-nine.vercel.app)
- **Staff Login:** [https://hospi-manage-nine.vercel.app/login](https://hospi-manage-nine.vercel.app/login)
- **Health Endpoint:** [https://hospi-manage-nine.vercel.app/api/health](https://hospi-manage-nine.vercel.app/api/health)

![Carewell HMS Admin Dashboard (Light Mode)](docs/screenshots/dashboard-light.png)

## Live Screenshots

All screenshots below are captured directly from the live production deployment ([hospi-manage-nine.vercel.app](https://hospi-manage-nine.vercel.app)) backed by Neon PostgreSQL.

### Dark Mode Dashboard & Staff Login

| Admin Dashboard (Dark Mode) | Staff Login Portal |
| :---: | :---: |
| ![Admin Dashboard Dark Mode](docs/screenshots/dashboard-dark.png) | ![Staff Login Portal](docs/screenshots/login.png) |

### Core Administrative Modules

| Patient Registration & Directory (`/patients`) | Appointment Scheduling (`/appointments`) |
| :---: | :---: |
| ![Patient Registry](docs/screenshots/patients.png) | ![Appointment Scheduling](docs/screenshots/appointments.png) |

| Admissions & Bed Allocation (`/admissions`) | Billing & Payments (`/billing`) |
| :---: | :---: |
| ![Admissions and Bed Allocation](docs/screenshots/admissions.png) | ![Billing and Payments](docs/screenshots/billing.png) |

### Reports & Analytics (`/reports`)

![Reports and Analytics](docs/screenshots/reports.png)

## Deploying to Vercel (Frontend + Backend Together)

No separate backend server is needed — all API routes (`src/app/api/**`) and `src/middleware.ts` deploy automatically as Vercel Functions.

1. **Create a free PostgreSQL database** (either **Neon Postgres** from the Vercel Marketplace/Storage tab, or **Supabase** → Project Settings → Database → Connection string).
2. **Import your GitHub repository** (`Shashank-Singh-2008/Hospi_Manage`) on [Vercel](https://vercel.com/new).
3. **Add Environment Variables** in Vercel → **Settings → Environment Variables**:
   - `DATABASE_URL` — your PostgreSQL connection string (e.g., `postgresql://user:pass@host:5432/dbname?sslmode=require`)
   - `SESSION_SECRET` — a random 32+ character secret string (e.g., generated with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
4. **Deploy!** On the first request, Carewell HMS automatically runs `PG_SCHEMA_SQL` and seeds the sample hospital dataset safely inside a transaction. *(Optional: you can also run [supabase/schema.sql](supabase/schema.sql) manually.)*
5. **Verify:** Check `GET /api/health` (live example: [hospi-manage-nine.vercel.app/api/health](https://hospi-manage-nine.vercel.app/api/health)) returns `{"status":"ok","service":"carewell-hms","database":"postgres"}`.

## Modules

1. **Login / Authentication** (`/login`) — Staff sign-in with salted `scrypt` password hashing, HMAC-SHA256 signed HTTP-only cookies, rate limiting, CSRF origin checks, remember me, show/hide password, and role-based access control.
2. **Admin Dashboard** (`/`) — 7 live database-backed KPIs, Quick Actions, Revenue Overview chart (7D / 14D / 30D / 90D), ward-by-ward Bed Occupancy bars, Today's Appointments table, Recent Registrations, and Audit Activity Feed.
3. **Patient Registration** (`/patients`) — Auto-generated unique IDs (`PT-XXXX`), duplicate name+phone prevention on create & update, validation, search/filter/sort/pagination, full profile modal with appointments/admissions/billing history, edit, admin-guarded delete confirmation, and CSV export.
4. **Appointment Booking** (`/appointments`) — Department-filtered active doctors, live slot conflict checking preventing double-booking (for both doctors and patients), Table view & interactive monthly Calendar view, rescheduling, cancellation, and status tracking.
5. **Admissions & Bed Allocation** (`/admissions`) — Ward & Room visual bed grid + Table toggle, live occupancy counters, atomic bed allocation, Maintenance mode toggle, Bed Transfers, Discharges (automatically freeing beds), and Discharge History.
6. **Billing & Payments** (`/billing`) — Auto-calculated totals in **INR (₹)**, admission-linked room charge estimation, discounts, tax rates, unique invoice numbers (`INV-YYYY-XXXX`), Cash / UPI / Card / Bank Transfer payments, partial/full settlement tracking, printable invoices, and downloadable PDF receipts (`jsPDF`).
7. **Reports & Analytics** (`/reports`) — 5 database-driven reports (Patient Registration, Appointments, Admissions & Discharges, Bed Occupancy, Revenue & Billing) with date range, department, and doctor filters, Recharts charts, CSV export, and printable layout.
8. **Settings & Administration** (`/settings`) — Hospital profile configuration, staff user management (admin-only RBAC), doctor directory, password update, explicit Light / Dark mode selector, and system audit log.
9. **Light & Dark Mode** — Forest-charcoal dark theme synced via `localStorage` and OS preference, toggleable from the login screen, top navigation bar, and Settings. Invoices and reports always print cleanly in light mode.
10. **Health Monitoring** (`/api/health`) — Public uptime endpoint checking live database connectivity (`postgres` or `sqlite`) with `Cache-Control: no-store`.

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript |
| Styling & Icons | Tailwind CSS v4, Lucide React, Inter / IBM Plex Mono |
| Charts & PDFs | Recharts, `jsPDF`, `jspdf-autotable` |
| Validation | Zod (shared client & server schemas) |
| Database (Prod) | PostgreSQL (`pg`) on **Neon** (`sin1` Singapore) |
| Database (Local) | `node:sqlite` (`./data/hms.db` automatic fallback) |
| Hosting & Region | Vercel Functions (`bom1` Mumbai) |

## Security Highlights

- **Password hashing:** Salted `scrypt` per user (never plaintext).
- **Session cookies:** HMAC-SHA256 signed HTTP-only cookies with `SameSite=Lax` and dynamic `Secure` flag over HTTPS.
- **Request protection:** CSRF Origin validation middleware on state-changing `/api/*` requests (`src/middleware.ts`), sliding-window rate limiting on login/password endpoints, and HTTP security headers (CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).
- **RBAC:** Server-side role checks across destructive, billing, and administrative routes.

## Quick Start (Local)

Requires **Node.js 22+** (verified on **Node.js v24.21.0**).

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Without `DATABASE_URL`, a local SQLite database (`./data/hms.db`) is automatically created and seeded with realistic fictional demo data (24 patients, 10 doctors, 7 departments, 4 wards, 34 beds, 26 appointments, 12 admissions, 16 invoices, and payment records).

To test against PostgreSQL locally, copy `.env.example` to `.env.local` and set `DATABASE_URL`.

## Demo Staff Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@carewell.in` | `Admin@123` |
| Doctor | `doctor@carewell.in` | `Doctor@123` |
| Receptionist | `reception@carewell.in` | `Staff@123` |
| Billing Officer | `billing@carewell.in` | `Bill@123` |

## Project Structure

```text
├── docs/
│   ├── screenshots/       # Live production UI screenshots used in README
│   ├── architecture.md    # System design, ERD, and RBAC reference
│   ├── deployment.md      # Vercel + PostgreSQL deployment checklist
│   └── prototypes/        # Archived initial static prototype
├── supabase/              # PostgreSQL / Supabase DDL & seed SQL
├── vercel.json            # Next.js framework & bom1 region configuration
├── src/
│   ├── app/               # Next.js App Router pages & REST API route handlers
│   ├── components/
│   │   ├── ui/            # Focused design-system primitives (Button, Card, Modal, ...)
│   │   ├── layout/        # Shared AppShell (collapsible sidebar, top bar, search)
│   │   └── features/      # Feature modules (dashboard, patients, appointments, ...)
│   ├── config/            # Navigation metadata & app constants
│   ├── db/                # Dual-mode PostgreSQL (pg) + SQLite database layer
│   ├── lib/
│   │   ├── auth/          # scrypt hashing, HMAC sessions & rate limiting
│   │   ├── pdf/           # Downloadable PDF invoice generation (jsPDF)
│   │   ├── utils.ts       # INR, date, CSV & formatting helpers
│   │   └── validation.ts  # Zod validation schemas
│   └── types/             # Shared TypeScript interfaces
```

See [docs/architecture.md](docs/architecture.md) for the entity-relationship diagram and RBAC matrix, and [docs/deployment.md](docs/deployment.md) for the Vercel + PostgreSQL checklist.

## Contributing, Security & License

- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for local setup, lint/build checks, and commit conventions.
- **Security:** Report vulnerabilities privately following [SECURITY.md](SECURITY.md).
- **License:** Released under the [MIT License](LICENSE).
