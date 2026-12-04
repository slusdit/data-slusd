# SLUSD Data

The San Leandro Unified data site, [data.slusd.us](https://data.slusd.us). Staff sign in with their
district Google account and see reports, charts and student information from Aeries, limited to
their schools, roles and (for classroom staff) their own students.

## What it does

- **Reports**: saved SQL reports against Aeries, shown in an AG Grid table or a chart (bar, line,
  area, pie, donut, heatmap, box plot). Users can filter, group and export to styled Excel, export
  charts as images, and save named views of a report. On phone-width screens rows show as cards.
- **Home page**: each user arranges their own home page: favourites, recently viewed reports,
  categories, and snapshot cards (enrollment, attendance rate, chronic absence, D and F grades)
  for their active school.
- **Search**: the header search box and the Ctrl+K palette find reports and pages the user may open.
- **Students**: any student link opens a side panel with a summary; the full student page lives
  under `/[sc]/student/[id]`.
- **Grade distribution**: grade breakdowns by school, teacher and course, with bar and heatmap
  charts and an expandable student list.
- **Interventions**: live Aeries data on F grades, referrals, suspensions and intervention records.
- **Assessment**: assessment tools (`/assessment`).
- **Uploads**: one document upload page (`/documents/upload`) that identifies IEP at a Glance,
  reclassification and RFEP monitoring forms, plus the older RFEP (`/el`) and IEP (`/sped`) pages,
  all passed to the FastAPI service.
- **AI and custom query**: describe a question in plain English and get SQL against the Aeries
  views (`/ai-query`), or build one with the custom query builder (`/custom-query`).
- **Admin** (`/admin`): users, roles, report categories, reports, page access, the audit log, and
  emulating another user for support.

### Access

Roles live in the `Role` table (managed in the admin Roles tab), not in code. A user's schools and
classes come from Aeries at each sign-in (`lib/signinSync.ts`); admins can add or block schools
and roles per user. Each role has a data scope: `school` sees the whole school, `classroom` sees
only the user's own class rosters plus any caseload students. A report whose SQL has no school or
student placeholder runs for admins only unless it is marked district-wide.

Some pages open only for certain roles: Interventions (`INTERVENTIONS`), Assessment
(`ASSESSMENT`), IEP upload (`SPED`, `IEPUPLOAD`), RFEP upload (`RFEPUPLOAD`), Document upload (no roles until an admin picks them), and AI and custom
query (`AIQUERY`). These are the defaults in `lib/pageAccess.ts`; admins change them in the
Page access tab.

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript 6 · NextAuth v5 (Google OAuth) ·
Prisma 7 with the MariaDB driver adapter (MySQL, app data) · `mssql` (Aeries, school data) ·
AG Grid 36 and AG Charts 14 Enterprise · Tailwind CSS 4 · Radix UI. Node 22.

App data (users, roles, reports, preferences) is in MySQL through Prisma. Student and school data
is read straight from the Aeries SQL Server database. The one exception is the grade distribution
sync, which copies student marks into MySQL.

## Setup (dev box)

```bash
npm install
cp .env.example .env        # then fill it in; every variable is described there
npx prisma generate
npx prisma db push          # only against a dev database
npm run dev                 # or: npm run host (listens on 0.0.0.0)
```

`lib/env.ts` checks the required variables. You need the MySQL URL, Google OAuth client, one of
`AUTH_SECRET` / `NEXTAUTH_SECRET`, the Aeries SQL Server login and the AG Grid licence key. The
Aeries API, FastAPI and LLM settings are needed only for the features that use them. On MySQL 8,
set `DATABASE_RSA_PUBLIC_KEY_PATH` or connections fail after every MySQL restart (see `lib/db.ts`).

> **After every pull that changes `prisma/schema.prisma`, run `npx prisma generate`.** A stale
> client fails the type check and, at runtime, breaks sign-in with "Unknown field" errors.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` / `npm run host` | Development server (dev box only) |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit tests (`node:test` via tsx, `lib/*.test.ts`) |
| `npm run lint` | ESLint 9 flat config |
| `npx tsc --noEmit` | Type check; the build fails on type errors, so keep it clean |
| `npx prisma studio` | Browse the MySQL data |
| `npm run generate:aeries-schema` | Rebuild the Aeries schema map in `docs/aeries-schema/` |
| `npm run generate:view-schema` | Rebuild the view schema the AI query uses |
| `npm run generate:database-doc` | Rebuild `docs/DATABASE.md` from `prisma/schema.prisma` |
| `npm run eval:ai-query` | Run the AI query against its golden prompt set |
| `npm run roles:snapshot` / `roles:migrate` / `roles:verify` | Role catalogue migration helpers |
| `npx tsx scripts/aeries-probe-snapshot.ts <dbYear> <sc>` | Check a snapshot card query by hand |

One-off SQL changes that `db push` cannot make safely live in `prisma/manual-migrations/`.
After a schema change, run `npm run generate:database-doc` so `docs/DATABASE.md` stays current.

## Production

Production runs from `/home/administrator/data-slusd` as the `data-slusd` systemd service
(`data-slusd.service`, `npm start` on port 3000).

**Never run `npm run dev` or `npm run build` on the production host while the site is up.** They
share `.next` with the running server, and a build empties it. Develop on the dev box, merge to
`main`, then deploy in a maintenance window:

```bash
cd /home/administrator/data-slusd
git status --short                  # must be clean
git pull --ff-only
sudo systemctl stop data-slusd
npm ci
npx prisma generate
npx prisma db push                  # only when the release changes the schema
npm run build
sudo systemctl start data-slusd
journalctl -u data-slusd -n 100 --no-pager
```

The full procedure, with rollback and smoke checks, is Phase 7 of
[docs/handoff-2026-09-08-review.md](docs/handoff-2026-09-08-review.md).

## Project layout

| Path | Contents |
|---|---|
| `app/[sc]/` | School pages (`sc` is the Aeries school code), including the student page |
| `app/query/` | Report category pages and report pages (`/query/[category]/[id]`) |
| `app/admin/` | Admin panel |
| `app/ai-query/`, `app/custom-query/` | AI and custom SQL queries |
| `app/gradedistribution/`, `app/interventions/`, `app/assessment/`, `app/el/`, `app/sped/` | Feature pages |
| `app/api/` | API routes (auth, admin, AI query, FastAPI proxy) |
| `app/components/` | App components; `ReportDataGrid.tsx` is the one report grid |
| `components/ui/` | Shared UI primitives |
| `lib/` | Server logic, access rules, Aeries and Prisma helpers, and their tests |
| `prisma/` | Schema and manual migrations |
| `scripts/` | Probes, generators and maintenance scripts (`npx tsx`) |
| `auth.ts`, `proxy.ts` | NextAuth config and the request gate |

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how a request is checked, access control, reports,
  features and every API route
- [docs/DATABASE.md](docs/DATABASE.md): the MySQL tables, generated from the Prisma schema
- [.env.example](.env.example): every environment variable, with comments
- [docs/aeries-schema/README.md](docs/aeries-schema/README.md): every Aeries table, column, key,
  join and code set
- [docs/roles-migration-2026-10.md](docs/roles-migration-2026-10.md): the move from the `ROLE`
  enum to the `Role` table
- [CLAUDE.md](CLAUDE.md) / [AGENTS.md](AGENTS.md): conventions for coding agents, and a quick map
  of the key modules
