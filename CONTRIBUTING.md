# Contributing to Carewell HMS

Thank you for contributing! Carewell HMS is a full-stack Hospital Management System built with Next.js 15, TypeScript, Tailwind CSS v4, and a dual-mode PostgreSQL / SQLite database layer.

## Local Development Setup

Requires **Node.js 22+**.

```bash
git clone https://github.com/Shashank-Singh-2008/Hospi_Manage.git
cd Hospi_Manage
npm install
npm run dev
```

Visit `http://localhost:3000`. Without `DATABASE_URL`, a local SQLite database (`./data/hms.db`) is automatically initialized and seeded with fictional sample data.

To test against PostgreSQL locally, copy `.env.example` to `.env.local` and set `DATABASE_URL`.

## Quality Checks

Before opening a pull request, run:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Guidelines

- **Never commit real patient data, `.env` files, API keys, or SQLite database files.**
- Keep changes modular: put reusable primitives in `src/components/ui/`, feature UI in `src/components/features/<module>/`, and Zod schemas in `src/lib/validation.ts`.
- Follow the existing warm off-white / forest-green enterprise aesthetic and ensure new UI supports both light and dark modes (`data-theme="dark"`).
- Write clear [Conventional Commits](https://www.conventionalcommits.org/) messages (e.g., `feat(billing): ...`, `fix(auth): ...`, `docs(readme): ...`).
- Keep `src/db/schema.ts` (`PG_SCHEMA_SQL`) and `supabase/schema.sql` aligned when changing database tables.
