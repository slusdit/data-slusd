# Architecture

How the SLUSD data site is put together: where data comes from, how a request is checked, and
where each feature lives. For setup and deploy see the [top-level README](../README.md); for the
MySQL tables see [DATABASE.md](DATABASE.md); for Aeries tables see
[aeries-schema/](aeries-schema/README.md).

## The two databases

| | MySQL (app) | Aeries SQL Server (school data) |
|---|---|---|
| Holds | Users, roles, schools, class rosters, saved reports, categories, preferences, saved views, settings, audit logs, the grade distribution copy | Students, enrollment, attendance, grades, staff, programs: everything about students |
| Access | Prisma 7 (`lib/db.ts`, MariaDB driver adapter) | `mssql` pools (`lib/aeries-pool.ts`), queries in `lib/aeries.ts` |
| Written by the app | Yes | No; the app only reads |

Aeries keeps one database per school year (`DST25000SLUSD` is 2024-25). Each user has an
`activeDbYear`, and `lib/schoolYear.ts` turns it into a database name; the pool for each year is
created the first time it is used.

## A request, end to end

1. **`proxy.ts`** (Next 16's name for middleware) checks only that a session cookie exists. With
   none, API calls get 401 and pages redirect to `/`. It is a backstop, not the access check.
2. **`auth.ts`** (NextAuth v5, Google provider, Prisma adapter, database sessions). Sign-in is
   allowed only for verified `@slusd.us` Google accounts. The `session` callback loads the user
   with their roles, schools, classes and favourites on every request. When an admin is
   emulating someone, it returns the emulated user's session instead and records who is really
   signed in.
3. **The page or action checks access** with `lib/authGuard.ts` (`requireUser`, `requireAdmin`,
   `requireQueryEditor`) and the pure rules in `lib/authorization.ts`, `lib/dataScope.ts` and
   `lib/pageAccess.ts`.
4. **Data**: Prisma for app data; `lib/aeries.ts` for school data.

### At sign-in

The NextAuth `signIn` event (`lib/signinSync.ts`) looks the person up in Aeries once, then in
parallel refreshes their class rosters (`Class` / `UserClass`) and their schools (`UserSchool`),
and sets the roles that come from their Aeries title. It runs without a session and never blocks
sign-in: a failure is logged and the user keeps yesterday's data.

## Access control

Admins (`User.admin` or the `SUPERADMIN` role) can see everything. Everyone else is limited in
three ways, and each rule has unit tests next to it in `lib/`.

- **Schools.** A user's schools come from Aeries, plus `User.addedSchools`, minus
  `User.blockedSchools`. `resolveSchoolScope` returns the codes that the `@@sc` / `@@asc`
  placeholders use.
- **Roles.** These are rows in the `Role` table, managed on the admin Roles tab. System roles are
  seeded from `lib/roles.ts` and can't be deleted. A user's roles come from their Aeries title,
  plus `addedRoles`, minus `blockedRoles`.
  - A report or category can require roles (`userCanRunQuery` in `lib/authorization-scope.ts`;
    `lib/reportAccess.ts` describes the rule in words for the admin grids).
  - Some pages are gated by role (`lib/pageAccess.ts`). Admins change the defaults on the Page
    access tab, and the result is saved in `AppSetting`.
- **Data scope.** Each role says `school`, `classroom` or nothing (`inherit`), and a user gets
  the widest scope any of their roles states (`lib/dataScope.ts`).
  - Classroom-scoped users see only students on their own class rosters, plus their caseload
    (`User.caseloadStudents`). The `@@mystudents(col)` / `@@myclasses(sc, tn)` placeholders
    enforce this (`lib/studentScope.ts`), as does `col = @@tn` (also `@@tn = col` or
    `col in (@@tn)`), which is the user's own teacher numbers. For admins and school-level users
    all three become `1 = 1`, so they see every teacher's students at their schools.
  - A report whose SQL has no school or student placeholder returns the same rows to everyone.
    So only admins may run it, unless a query editor has marked it `districtWide`
    (`reportScopeAllows`).

Placeholders are always filled from the session, never from what the browser sends
(`applyScopePlaceholders` in `lib/aeries.ts`). An empty scope becomes an impossible school code,
so a misconfigured user gets no rows instead of every row.

## Reports

- **Catalogue.** Reports are `Query` rows in categories (`QueryCategory`). The header search,
  Ctrl+K palette and home page work only from the role-filtered catalogue (`lib/reportCatalogue.ts`,
  `lib/reportSearch.ts`, `lib/navPages.ts`).
- **Running.** `/query/[category]/[id]` loads the report. The browser asks for rows through one
  server action, `runSavedQuery(queryId)` (`lib/actions/runSavedQuery.ts`), which takes an id
  and never SQL text. It re-checks access, fills the placeholders and runs the SQL through
  `lib/aeries.ts`.
  - The SQL must pass `lib/sql-guard.ts` (read-only statements only).
  - Results are capped at 50,000 rows (`lib/reportLimits.ts`) and cached for 5 minutes
    (`lib/queryCache.ts`). The cache key is the SQL after the placeholders are filled, plus the
    database year, so users with the same scope share an entry and users with different scopes
    never do.
  - A transient connection error is retried once.
- **Grid.** `app/components/ReportDataGrid.tsx` is the one report grid (AG Grid Enterprise 36).
  Saved reports, AI query results and custom query results all render in it.
  - Layout is saved per report (`lib/reportGridState.ts`), and named views per user (`ReportView`).
  - Excel export styling is in `lib/excelStyles.ts`; totals footers in `lib/reportTotals.ts`.
  - On phone-width screens rows show as cards (`ReportCardList`).
- **Charts.** These are standalone AG Charts built by `lib/chartOptions.ts`. Chart types are listed
  in `lib/chartTypes.ts`; `Query.chartTypeKey` is a free string, not the old `CHARTTYPE` enum.
- **Students.** `StudentLink` opens a side panel (`StudentPanel`, `getStudentSummary`). It and
  the student page use the same rule, `userCanViewStudentAt` in `lib/studentSummary.ts`.

## Home page

`app/components/Dashboard.tsx` renders sections that each user orders and hides for themselves
(`lib/homePrefs.ts`, stored in `UserPreference`). Snapshot cards (enrollment, attendance rate,
chronic absence, D and F grades) are each a streamed server component. Their SQL is in
`lib/snapshotSql.ts`, the summing in `lib/snapshotMetrics.ts`, and `snapshotMetricsFor`
decides who sees which card.

## Other features

| Feature | Where | Notes |
|---|---|---|
| Grade distribution | `app/gradedistribution/`, `lib/gradeDistribution*.ts`, `app/components/gradeDistribution/` | Reads the `GradeDistribution` copy in MySQL, refreshed by the sync button (`lib/syncGradeDistribution.ts`, which runs the report named by `QUERY_ASSESSMENT_GRADE_PERCENTAGE`) |
| Interventions | `app/interventions/`, `lib/interventions*.ts` | Live Aeries data |
| AI query | `app/ai-query/`, `app/api/ai-query/view-generate`, `lib/ai-query/`, `lib/llm-client.ts` | The LLM writes T-SQL against the Aeries `llm_*` views (whitelist in `lib/ai-query/view-schema.generated.ts`, docs in [llm-views-schema.md](llm-views-schema.md)), then it is validated and run, with up to 4 attempts where each failure is sent back for repair. The response streams as NDJSON with a heartbeat. Provider is set by `LLM_*` env vars (local Ollama, Gemini, OpenAI or Anthropic) |
| Custom query | `app/custom-query/`, `app/api/custom-query/execute` | Same validator and school scoping as the AI query |
| Document upload | `app/documents/upload/`, `lib/docUpload.ts`, `app/api/fastapi/docs-upload` | One drop area for every document type; FastAPI `POST /docs/upload/` identifies, splits and files each student document. Opened by its own row on the Page access tab (admins only by default); whoever may open it may file every type. A file with no known form in it is emailed to the review addresses on the admin Settings tab (`lib/docReviewMail.ts`, SMTP via `lib/mailer.ts`) |
| IEP upload | `app/sped/`, `app/api/fastapi/upload` | Files are sent to the separate FastAPI service; the credentials stay server-side |
| Admin | `app/admin/` | Tabs in three groups: People (Users, Roles, Page access), Reports (Reports, Categories), System (AI Fragments, Settings, Audit). The Reports tab's URL id is still `?tab=queries`. Changes are written to `AdminAuditLog` (`lib/auditLog.ts`); emulation start and stop go to `EmulationLog` |

## API routes

Most server work is done in server actions (`lib/actions/`, `lib/formActions.ts`). These are
the only route handlers:

| Route | Method | Purpose | Guard |
|---|---|---|---|
| `/api/auth/[...nextauth]` | GET, POST | NextAuth | public |
| `/api/admin/emulate` | POST, DELETE | Start and stop emulating a user | admin, rate limited |
| `/api/admin/fragments`, `/api/admin/fragments/[id]` | GET, POST, PUT, DELETE | Legacy AI fragment admin (Fragments tab) | admin |
| `/api/ai-query/view-generate` | POST | AI query | `userCanAccessAI`, rate limited |
| `/api/ai-query/generate` | POST | Retired fragment engine; always returns 410 | none needed |
| `/api/custom-query/execute` | POST | Custom query | `userCanAccessAI`, rate limited |
| `/api/fastapi/upload` | POST | IEP at a Glance uploads to FastAPI | signed in, rate limited |
| `/api/fastapi/docs-upload` | POST | One PDF to FastAPI `/docs/upload/` (any document type) | signed in, may open Document Upload, rate limited |
| `/api/fastapi/docs-upload/finish` | POST | Ends a drop: emails its unrecognised files as one message | signed in, may open Document Upload |

## Legacy code

The fragment-composition AI query was retired for the view-based one. What is left of it: the
`AIFragment`, `AIFragmentCategory`, `AICteQuery` and `AeriesColumnMeta` tables, the Fragments
admin tab and its API, `lib/fragment-service.ts`, `lib/query-composer.ts`, and the 410 route. It
can be removed in one cleanup.

## Conventions

- Server Components by default; `"use client"` only where needed.
- Shared page pieces: `PageHeader`, `EmptyState`, `PageSkeleton` (for `loading.tsx`); UI
  primitives in `components/ui/`; grid themes in `lib/agGridTheme.ts`.
- Access rules are pure functions with `*.test.ts` files next to them (`npm test`); keep them
  free of session, database and Next imports.
- Users get feedback through `toast` (sonner); server actions catch their errors and return them
  rather than throwing to the client.
