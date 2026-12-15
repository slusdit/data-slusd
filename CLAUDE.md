# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Development
```bash
npm run dev         # Start Next.js development server
npm run host        # Start dev server with network access (0.0.0.0)
npm run build       # Build for production
npm start           # Start production server
npm run lint        # ESLint 9 flat config (eslint.config.mjs); ESLint 10 and TypeScript 7 are blocked by the Next/typescript-eslint toolchain
npm test            # Unit tests (node:test via tsx, lib/*.test.ts)
npx tsc --noEmit    # Type check (must stay clean; the build no longer ignores type errors)
npx tsx <file.ts>   # Execute TypeScript files directly
```

Never run `next dev` or `next build` on the production host: it serves `npm start` from its own
checkout and a build empties `.next` under the running server. Develop on the dev box and deploy
in a maintenance window (see `docs/handoff-2026-09-08-review.md`, Phase 7).

### Database Operations
```bash
npx prisma generate     # Generate Prisma client
npx prisma db push      # Push schema changes to database
npx prisma studio       # Open Prisma Studio GUI
npm run generate:database-doc  # Rebuild docs/DATABASE.md after any schema change
```

Architecture overview (request flow, access control, API routes): `docs/ARCHITECTURE.md`.

## Architecture

### Tech Stack
- **Framework**: Next.js 16 with App Router (Turbopack builds; the request gate is `proxy.ts`, not middleware)
- **Language**: TypeScript with ES modules (`"type": "module"`)
- **Database**: MySQL via Prisma 7 (MariaDB driver adapter in `lib/db.ts`; connection URL for the CLI lives in `prisma.config.ts`) + direct MSSQL for Aeries queries
- **Auth**: NextAuth v5 with Google OAuth
- **UI**: React 19, Radix UI components, Tailwind CSS 4 (JS config still loaded via `@config` in `app/globals.css`)
- **Tables**: AG Grid Enterprise 36 (row selection through `lib/agGridSelection.ts`, licence registered in `AGGridProvider` / `AgChartsSetup`)
- **Charts**: AG-Charts Enterprise (standalone `AgCharts` on the dashboard, integrated charts in the report grid)

### Core Architecture

#### Database Layer
- **Prisma**: Primary ORM for MySQL application database (users, roles, queries, etc.)
- **MSSQL**: Direct connection to Aeries school database via `mssql` package
- **Dual Database Pattern**: App data in MySQL, school/student data in MSSQL Aeries

#### Authentication & Authorization
- Google OAuth via NextAuth in `auth.ts`
- Role-based access control (RBAC): roles are rows in the `Role` table (managed on the admin Roles tab, system roles seeded from `lib/roles.ts`), not a Prisma enum
- Data scope per role (`lib/dataScope.ts`): school-level or classroom-level (own rosters plus `User.caseloadStudents`); unscoped reports run for admins only unless `Query.districtWide`
- Page access per role (`lib/pageAccess.ts`, admin Page access tab)
- School-based access control with `UserSchool` relationships
- User emulation system for admin support

#### Route Structure
- `/app/[sc]/` - School-specific routes (sc = school code)
- `/app/admin/` - Admin panel
- `/app/ai-query/` - AI query builder interface
- `/app/api/` - API routes for data operations
- `/app/gradedistribution/` - Grade distribution analysis
- `/app/interventions/` - Student intervention tracking

#### Key Services
- `lib/aeries.ts` - Aeries database integration
- `lib/signinSync.ts` - User sync with Aeries on login (server-only; runs in the NextAuth signIn event)
- `lib/signinMiddleware.ts` - Server actions for the session user's active school / year
- `lib/fragment-service.ts` - AI query fragment management
- `lib/query-composer.ts` - SQL query composition for AI
- `lib/llm-client.ts` - LLM integration for query generation
- `app/components/ReportDataGrid.tsx` - The one report grid (saved reports, AI and custom query results via `AdHocResultsGrid`)
- `lib/reportGridState.ts` - Per-report saved grid layout (AG Grid state; filters are deliberately not saved)
- `lib/reportViews.ts` / `app/components/ReportViewsMenu.tsx` - Saved report views: a user's own named arrangements of a report (layout plus filters, tab and chart type), one optionally the default the report opens in; stored per user in `ReportView` through `lib/actions/reportViews.ts` (own rows only, report access re-checked, refused while emulating)
- `lib/reportAccess.ts` / `lib/actions/adminAccess.ts` - Admin "who can see what": `describeReportAccess` words the enforced rule (`queryRequiredRoles`) for the Reports tab's "Who can open it" column; `setReportsCategory` and `setCategoryRoleAccess` are the audited one-step edits behind the in-grid category dropdown, "Move to category" and the role access matrix (`app/components/CategoryAccessMatrix.tsx`, the Categories tab's second view). A category with no roles is open to every signed-in user, and the admin UI flags it. `reorderCategories` saves the category order set by dragging rows or the arrow buttons (there is no typed sort number). The admin tabs are grouped People / Reports / System in `AdminTabs.tsx` (`TAB_GROUPS`); the Users tab edits in a side panel (`Sheet`) and shows Admin, Query edit and overrides in one Permissions column
- `lib/dataScope.ts` / `lib/studentScope.ts` - How much student data a user may see. A role's `dataScope` is "inherit", "school" or "classroom"; the session carries the widest one its roles state (`user.dataScope`, via `lib/roleScopes.ts`). Reports fail closed: a non-admin can only run a report whose SQL is limited for them (`reportScopeAllows`, part of `userCanRunQuery`, so always load a report's `query` and `districtWide` before asking) — `@@asc`/`@@sc`/`@@psc` for school-level users, `@@mystudents(alias.ID)` or `@@myclasses(alias.SC, alias.TN)` for classroom-level users (or `alias.TN = @@tn`, the user's own teacher numbers; for admins and school-level users every `@@tn` comparison becomes `1 = 1`) — or one a query editor marked district-wide. "My students" is anyone rostered in the user's classes (elementary `STU.CU`, secondary `SEC` + `MST`) plus the permanent IDs in `User.caseloadStudents` (special ed case managers; typed on the Users tab). Classroom-level users are also kept out of the AI/custom query builders and grade distribution, and the student page and panel only find their own students. Check the roster SQL with `npx tsx scripts/aeries-probe-roster.ts <dbYear> <sc> <tn>`
- `lib/pageAccess.ts` / `lib/pageAccessStore.ts` / `lib/actions/pageAccess.ts` - Which roles open each gated page (grade distribution, interventions, assessment, IEP upload, document upload, AI and custom query). Defaults are in `GATED_PAGES`; a super admin changes them on the admin Page access tab (`app/components/PageAccessMatrix.tsx`), saved in `AppSetting` "pageAccess" and carried on the session as `user.pageRoles`. Gate a page with `userCanOpenPage(user, key)`; admins always may
- `lib/docUpload.ts` / `app/documents/upload/` / `app/api/fastapi/docs-upload` - The universal document upload page: each dropped PDF goes to FastAPI `POST /docs/upload/`, which identifies, splits and files IEP at a Glance, reclassification and RFEP monitoring forms. It has its own Page access row (`doc-upload`, no default roles, so admins only until some are chosen); whoever may open it may file every document type, whatever the IEP and RFEP upload pages allow them. Test runs (Aeries sandbox) are admin only. The route enforces both. `readUploadResponse` reads the answer for any status code; uploads are never retried, because a retry files documents again. Types come from `GET /docs/categories/` (`getDocumentTypes` in `lib/fastapi-server.ts`)
- `lib/docReview.ts` / `lib/docReviewMail.ts` / `lib/mailer.ts` / `lib/actions/docReview.ts` - A file Document Upload finds no known form in (`needsReview`) is emailed, PDF attached, to the addresses a super admin types on the admin Settings tab: one email for a whole drop (the page sends a batch id with each file, the unrecognised ones are held in memory, never on disk, and `app/api/fastapi/docs-upload/finish` sends them; a batch nobody finishes goes after five idle minutes, and one over 17 MB goes in parts) (`AppSetting` "docUploadReviewEmail"; @slusd.us only, since the file can hold student records; empty = off). Mail goes out by SMTP (`SMTP_USER`, `SMTP_PASSWORD`, optional `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`; Gmail by default) and is the app's only email. At most 20 emails an hour per uploader; a failure never fails the upload, the result just says the file was not sent
- `lib/interventions.ts` / `lib/interventionsSql.ts` / `lib/interventionsData.ts` - The Interventions page's live Aeries data: one row per student per term with an F (GRD marks, windows named in GRP), a referral or suspension (ADS/DSP), a tiered intervention record or COST referral (INV), plus the latest STAR level (`SLUSD_RLSTAR`), SPED (CSE) and EL (`STU.LF`). Limited by `@@asc` and `@@mystudents`. Check with `npx tsx scripts/aeries-probe-interventions.ts <dbYear> <sc>`
- `lib/chartOptions.ts` - `buildChartOptions`, the builder for standalone report and dashboard AG Charts options
- `lib/chartTypes.ts` - The chart types a report can use (bar, line, area, pie, donut, heatmap, box plot); `Query.chartTypeKey` is a free string, not the Prisma `CHARTTYPE` enum
- `app/globals.css` - Colour tokens for light and dark: a tinted page (`--background`) under near-white cards (`--card`, lifted by `shadow-card`), a header in the school colour (`--title`) with a line of the second colour (`--trim`). The "School colours" group (`--title`, `--trim`, `--primary`, `--ring`) is what a per-school theme restates. Surfaces that sit on a card (inputs, outline buttons, dialogs, sheets) use `bg-card`, not `bg-background`. Status colours do not follow the school theme: use `notice-info` / `notice-success` / `notice-warning` / `notice-danger` (with `border`) for a tinted block and `ink-success` / `ink-warning` / `text-destructive` for inline text, not fixed Tailwind reds and ambers. Data pages (reports, grade distribution, admin, AI and custom query) run the full width of the page column (`w-full`, not `container`) so wide grids scroll sideways as little as possible. Grids on the report and admin pages sit in `FillHeight` (`app/components/FillHeight.tsx`), which measures the room left in the window so the grid scrolls and the page does not; use it instead of a fixed `calc(100vh - ...)` height. Only the header's tab row stays stuck when scrolling (the layout's sticky wrapper has a negative top the height of the top row); reports keep the Home tab lit
- `app/components/MainHeader.tsx` / `MainNavTabs.tsx` / `ActiveSchool.tsx` - The header bar: the active school is its title (logo, "SLUSD Data" in small print, the school name; a picker when the user has more than one school), then search, year and user menu, and under them the pages the user may open as tabs (`navPagesFor`). The home page has no quick action tiles and no mobile reports sidebar; search and the category cards cover both
- `lib/schoolThemes.ts` - Per-school themes: each school code has two colours (header colour and trim, from its page on www.slusd.us and its logo) and an optional `logoPlate` (what the logo needs behind it to be seen). `schoolTokens` works out the light and dark "School colours" tokens and adjusts them to WCAG AA, and tints the page, cards and borders faintly toward the school colour; the root layout writes the active school's tokens into a `<style>` (`schoolThemeCss`), over the district theme in globals.css. The district (sc 0) and unknown schools use the district theme. To add a school, add one entry; the tests check every theme's contrast
- `lib/agGridTheme.ts` - Shared grid themes (`dataGridTheme`, `adminGridTheme`); every colour is a CSS token (`hsl(var(--card))` and so on), so grids follow the mode and the school theme
- `lib/excelStyles.ts` - Excel export styles; the style ids double as cell class names
- `lib/gradeDistribution.ts` - Grade distribution filter rules (which filters re-query the server, which filter in the browser) and row shaping; `lib/gradeDistributionChart.ts` builds its bar and heatmap charts
- `app/components/gradeDistribution/` - The page's filter hook (`useGradeDistributionFilters`), filter panel and the expandable student list (`StudentGradesDetail`, master/detail)
- `app/components/PageHeader.tsx`, `EmptyState.tsx`, `PageSkeleton.tsx` - The shared page heading (breadcrumb, title, actions), the "nothing to show" block, and the skeletons that `loading.tsx` files render; use these instead of building new ones per page
- `app/reports/` / `app/components/ReportsBrowser.tsx` / `ReportCard.tsx` - The Reports tab: every report the user may open as cards under its category, with a search box that matches like the header search (`searchReports`, favourites first) and shows the matches as cards. Reports and category pages (`/query/...`) keep the Reports tab lit
- `app/components/ReportCardList.tsx` / `lib/reportCards.ts` - Report rows as cards on phone-width screens (`lib/useIsMobile.ts`); the report page offers a Cards/Table switch there, and exports need the Table view
- `app/components/StudentPanel.tsx` - `StudentLink` (use for any link to a student) and the side panel it opens; data from the `getStudentSummary` server action, access rule `userCanViewStudentAt` in `lib/studentSummary.ts` (shared with the student page)
- `app/components/Dashboard.tsx` - The home page: a stack of sections each user arranges for themselves (order, visibility, snapshot cards, favourite order and style, start page) in the Customize panel (`home/HomeCustomizer.tsx`); recently viewed and categories come from `HomeFinder.tsx`, fed only the role-filtered catalogue. The home page has no search box of its own: report search lives in the header (`CommandPalette`, which also lists favourites and categories)
- `lib/homePrefs.ts` - Home sections, snapshot card definitions, who may see each card (`snapshotMetricsFor`), start page resolution, and the normalizers every saved preference passes through; stored per user in `UserPreference` (`lib/userPreferences.ts`, `lib/actions/preferences.ts`; saving is refused while emulating)
- `lib/homeSnapshot.ts` / `lib/snapshotSql.ts` / `lib/snapshotMetrics.ts` - Snapshot card numbers (enrollment, attendance rate, chronic absence, D and F grades): Aeries SQL scoped by `@@asc`, pure summarizers, one streamed server component per card (`home/HomeSnapshot.tsx`). Check a query by hand with `npx tsx scripts/aeries-probe-snapshot.ts <dbYear> <sc>`
- `lib/reportSearch.ts` / `lib/navPages.ts` - Report and page search for the header search box and Ctrl+K palette (`CommandPalette`); they only ever see the role-filtered catalogue and the pages the user's roles allow

#### Data Models
- Multi-tenant with school isolation
- School year tracking (activeDbYear field)
- Complex role hierarchy (teachers, admins, staff, etc.)
- Query system with favorites and categories
- AI fragment system for composable SQL queries

#### Component Architecture
- Server Components by default
- Client Components marked with "use client"
- Providers in `app/components/providers/`
- Shared UI components in `components/ui/`
- Chart components in `app/components/charts/`

## Key Patterns

### Path Imports
- Use `@/` prefix for absolute imports from root
- Example: `import prisma from "@/lib/db"`

### Type Safety
- Strict TypeScript enabled
- Prisma generates types from schema
- Custom types in `types/` (session typing in `types/auth.d.ts`)

### Session Management
- Extended session type `SessionUser` includes schools, roles, classes
- Session available server-side via `auth()` function
- Client-side via SessionProvider

### Error Handling
- API routes return appropriate HTTP status codes
- Use `toast` from sonner for user notifications
- Server actions handle errors with try-catch

## Environment Variables

Critical for operation:
- `DATABASE_URL` - MySQL connection string
- `AUTH_SECRET` / `NEXTAUTH_SECRET` - Auth encryption
- `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` - Google OAuth
- `DB_USER`, `DB_PASSWORD`, `DB_SERVER`, `DB_DATABASE` - MSSQL Aeries connection
- `NEXT_PUBLIC_AG_GRID_LICENSE_KEY` - AG-Grid license
- `SMTP_USER`, `SMTP_PASSWORD` - Outgoing mail (optional; only the unrecognised-document email uses it)

## Development Tips

### Working with Prisma
- Schema changes require `npx prisma db push` 
- Always regenerate client after schema changes
- Use Prisma Studio to inspect data

### TypeScript Execution
- Use `npx tsx` to run TypeScript files directly
- Example: `npx tsx scripts/sync-data.ts`

### Testing Database Queries
- Aeries schema map (every table, column, key, join and code set): `docs/aeries-schema/` — start at `README.md`, then `tables/<TABLE>.md`. Regenerate with `npm run generate:aeries-schema`; improve meanings in `docs/aeries-schema/sources/curated.json`
- Check `lib/aeries.ts` for Aeries query patterns
- Use `lib/db.ts` for Prisma queries
- Test complex queries in isolation first

### Component Development
- Follow existing patterns in `components/ui/`
- Use Radix UI primitives when available
- Apply consistent styling with Tailwind classes