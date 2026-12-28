# Architecture Overview

Carewell HMS follows a modular, feature-sliced **Next.js 15 App Router** architecture with strict separation between routing, domain UI features, design-system primitives, validation, database access, and auth helpers.

## Directory Layout

```text
├── docs/
│   ├── screenshots/               # Live production screenshots rendered in README
│   ├── architecture.md            # System design, ERD, and RBAC reference
│   ├── deployment.md              # Vercel + PostgreSQL deployment checklist
│   └── prototypes/
│       └── carewell-hms.html      # Archived initial static prototype
├── supabase/                      # Cloud PostgreSQL / Supabase deployment files
│   ├── schema.sql
│   └── seed.sql
├── src/
│   ├── app/
│   │   ├── (app)/                 # Server-guarded authenticated routes
│   │   ├── login/                 # Unauthenticated staff sign-in route
│   │   ├── api/                   # REST API route handlers (Zod-validated)
│   │   ├── globals.css
│   │   ├── icon.svg
│   │   └── layout.tsx
│   ├── components/
│   │   ├── ui/                    # Reusable, single-responsibility UI primitives + barrel
│   │   ├── layout/                # Application shell (sidebar, topbar, global search)
│   │   └── features/              # Domain modules (auth, dashboard, patients, ...)
│   ├── config/
│   │   └── navigation.ts          # Central nav registry & demo staff accounts
│   ├── db/                        # Dual-mode PostgreSQL (pg) + SQLite DB layer, DDL & seeding
│   ├── lib/
│   │   ├── auth/                  # Salted scrypt hashing, HMAC sessions & rate limiting
│   │   ├── pdf/                   # jsPDF invoice generator
│   │   ├── utils.ts               # INR currency, date, CSV & formatting helpers
│   │   └── validation.ts          # Zod request/form schemas
│   └── types/
│       └── hms.ts                 # Shared TypeScript domain interfaces
└── README.md
```

## Database Entity Relationships

```mermaid
erDiagram
  DEPARTMENTS ||--o{ DOCTORS : employs
  USERS ||--o| DOCTORS : links
  WARDS ||--o{ ROOMS : contains
  WARDS ||--o{ BEDS : contains
  ROOMS ||--o{ BEDS : houses
  PATIENTS ||--o{ APPOINTMENTS : books
  DOCTORS ||--o{ APPOINTMENTS : conducts
  PATIENTS ||--o{ ADMISSIONS : has
  BEDS ||--o{ ADMISSIONS : allocates
  PATIENTS ||--o{ BILLS : receives
  ADMISSIONS ||--o{ BILLS : generates
  BILLS ||--o{ BILL_ITEMS : itemizes
  BILLS ||--o{ PAYMENTS : settles
```

## Role-Based Access Control (RBAC)

| Capability | Admin | Doctor | Receptionist | Billing |
| :--- | :---: | :---: | :---: | :---: |
| View dashboard, patients, appointments, beds, bills, reports | Yes | Yes | Yes | Yes |
| Register / edit patients, book / reschedule appointments | Yes | Yes | Yes | — |
| Admit / transfer / discharge patients & toggle bed maintenance | Yes | Yes | Yes | — |
| Delete patients or unpaid invoices | Yes | — | — | — |
| Generate bills & record payments | Yes | — | Yes | Yes |
| Manage hospital settings, staff accounts & doctors | Yes | — | — | — |
| Update own account password | Yes | Yes | Yes | Yes |

## Theming (Light & Dark Mode)

- Managed by `ThemeProvider` (`src/components/ui/ThemeProvider.tsx`) with `localStorage` persistence (`carewell_theme`) and `prefers-color-scheme` system default.
- An inline init script in `src/app/layout.tsx` sets `document.documentElement.dataset.theme` before hydration to avoid light-to-dark flash.
- Toggle buttons live in `AppShell`, `LoginForm`, and **Settings → Account Security → Appearance**.
- `@media print` forces light mode styling so invoices and reports always print cleanly on paper.

## Dual-Mode Database & Health Check

- **Production topology:** Deployed on Vercel (`bom1` Mumbai) backed by **Neon PostgreSQL** (`sin1` Singapore) at [hospi-manage-nine.vercel.app](https://hospi-manage-nine.vercel.app).
- **PostgreSQL (`DATABASE_URL` set):** Uses `pg.Pool`, automatically translates `?` placeholders and `CURRENT_TIMESTAMP`, preserves `DATE` strings without UTC drift, runs atomic transactions on a single client, and auto-initializes/seeds on cold start behind a PostgreSQL advisory lock (`pg_advisory_lock`).
- **SQLite (`DATABASE_URL` empty):** Dynamically loads `node:sqlite` (`./data/hms.db`) for zero-setup local development.
- **Health endpoint:** `GET /api/health` verifies live DB connectivity (`SELECT 1`) and returns `{ status, service, database, timestamp }` with `Cache-Control: no-store`.
