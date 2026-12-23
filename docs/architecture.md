# Architecture Overview

Carewell HMS follows a modular, feature-sliced **Next.js 15 App Router** architecture with strict separation between routing, domain UI features, design-system primitives, validation, database access, and auth helpers.

## Directory Layout

```text
├── docs/
│   ├── architecture.md            # System design, ERD, and RBAC reference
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
│   ├── db/                        # Local SQLite database engine, DDL & seeding
│   ├── lib/
│   │   ├── auth/                  # Salted scrypt hashing & HMAC session cookies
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
