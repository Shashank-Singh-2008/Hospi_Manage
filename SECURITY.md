# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Carewell HMS**, please **do not** open a public GitHub issue.

Instead, report it privately via GitHub Security Advisories on this repository (**Security → Advisories → Report a vulnerability**) or contact the maintainer (`sh4shank2008@gmail.com`) with:

- A clear description of the issue and affected endpoint/file.
- Steps to reproduce or a minimal proof of concept.
- Potential impact assessment.

You can expect an initial response within 72 hours.

## Supported Versions

Only the latest commit on `main` is actively maintained.

## Production Security Checklist

Before using Carewell HMS with any real patient or financial data:

1. **Rotate or remove demo accounts** (`admin@carewell.in`, `doctor@carewell.in`, `reception@carewell.in`, `billing@carewell.in`) and remove the quick-fill demo credential buttons on `/login`.
2. **Set a strong `SESSION_SECRET`** (32+ random bytes) in your hosting environment.
3. **Never commit secrets or data files** — keep `.env*` (except `.env.example`), `data/`, `*.db*`, and exported CSV/XLSX files out of Git.
4. **Enforce HTTPS and SSL** for both web traffic and PostgreSQL (`sslmode=require`).
5. **Review regulatory requirements** (e.g., DPDP Act, HIPAA, or local healthcare privacy laws), audit logging, and automated encrypted database backups.
6. **Upgrade rate limiting** from the built-in in-memory limiter (`src/lib/auth/rate-limit.ts`) to a shared store (e.g., Redis) if deploying across multiple instances.
