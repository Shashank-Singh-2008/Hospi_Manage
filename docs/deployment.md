# Deployment Checklist (Vercel + PostgreSQL)

Carewell HMS runs its Next.js UI and REST API routes together on Vercel — no separate backend server is required.

> **Live Production Deployment:** [https://hospi-manage-nine.vercel.app](https://hospi-manage-nine.vercel.app)  
> **Hosting:** Vercel (`bom1` Mumbai, Node `22.x`) + **Neon PostgreSQL** (`sin1` Singapore, Free tier)  
> **Health Check:** [https://hospi-manage-nine.vercel.app/api/health](https://hospi-manage-nine.vercel.app/api/health)

## 1. Provision PostgreSQL

Create a managed PostgreSQL database using either:
- **Neon Postgres** (Vercel Dashboard → Storage → Create Database → Neon)
- **Supabase Postgres** (Supabase Project → Settings → Database → Connection string / URI)

## 2. Configure Vercel Environment Variables

In **Vercel → Project Settings → Environment Variables**, add:

| Variable | Value |
| :--- | :--- |
| `DATABASE_URL` | Your PostgreSQL connection string (`postgresql://...`) |
| `SESSION_SECRET` | Random 32+ char string (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) |

> Never commit real `.env` files, database dumps, or production credentials to Git.

## 3. Deploy & Verify

1. Import `Shashank-Singh-2008/Hospi_Manage` on Vercel (`framework: nextjs`, region `bom1` via `vercel.json`).
2. Deploy `main`. On the first request, the app automatically creates tables and seeds demo data safely behind a PostgreSQL advisory lock.
3. Confirm database connectivity by opening:
   ```text
   https://<your-vercel-domain>/api/health
   ```
   Expected response: `{ "status": "ok", "database": "postgres" }`.

## 4. Before Production Use with Real Data

- Rotate or remove demo staff accounts (`Admin@123`, `Doctor@123`, `Staff@123`, `Bill@123`) and remove quick-fill demo buttons on `/login`.
- Enable encrypted daily backups and SSL-enforced connections on your PostgreSQL provider.
- Replace the in-memory login rate limiter with a shared store (e.g., Upstash Redis) if scaling across multiple regions.
- Migrate monetary columns (`daily_rate`, `subtotal`, `tax_amount`, `total_amount`, `amount_paid`, `balance_amount`, `amount`) from `DOUBLE PRECISION` to `NUMERIC(12,2)` for exact decimal accounting.
- Keep the GitHub Actions CI workflow (`.github/workflows/ci.yml`) green on `main` (`tsc --noEmit`, `npm run lint`, and `npm run build`).
