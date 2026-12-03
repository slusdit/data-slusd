# App database (MySQL)

> Generated from `prisma/schema.prisma` by `npm run generate:database-doc`. Do not edit by hand:
> change the schema's comments and regenerate.

This is the application's own database: users, roles, saved reports, preferences, settings and
audit logs. Student and school data is not here. It is read live from the Aeries SQL Server
database (`lib/aeries.ts`; its tables are mapped in [aeries-schema/](aeries-schema/README.md)).
The one exception is `GradeDistribution`, a copy of student marks made by the grade sync.

## Connecting

- **Prisma 7** with the `prisma-client-js` generator and the MariaDB driver adapter
  (`@prisma/adapter-mariadb`, set up in `lib/db.ts`). The CLI's connection URL comes from
  `DATABASE_URL` through `prisma.config.ts`, not from the schema.
- **MySQL 8 restarts**: the MariaDB driver will not fetch the server's RSA key for
  `caching_sha2_password`, so the first connection after a MySQL restart fails unless
  `DATABASE_RSA_PUBLIC_KEY_PATH` points at a copy of it (`mysql-rsa-public-key.pem`). See `lib/db.ts`.

## Changing the schema

1. Edit `prisma/schema.prisma`.
2. `npx prisma generate`, so the client and types match. Skipping this after a pull fails the type
   check, and at runtime breaks sign-in with "Unknown field" errors.
3. `npx prisma db push` against the dev database. In production this runs in the deploy window
   (see the top-level README).
4. Changes `db push` cannot make safely (data moves, renames) go in `prisma/manual-migrations/`
   as a dated SQL file. `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
   shows what still differs between a database and the schema.
5. `npm run generate:database-doc` to refresh this page.

Comma-separated text columns (`User.addedSchools`, `User.caseloadStudents`, `Query.hiddenCols`, ...)
are parsed and normalized in `lib/`; edit them through the admin UI rather than by hand.

## Tables (24)

- **Users and access**: [User](#user), [Role](#role), [UserRole](#userrole), [SchoolInfo](#schoolinfo), [UserSchool](#userschool), [Class](#class), [UserClass](#userclass)
- **Auth.js**: [Account](#account), [Session](#session), [VerificationToken](#verificationtoken), [Authenticator](#authenticator)
- **Reports**: [Query](#query), [QueryCategory](#querycategory), [Chart](#chart), [ReportView](#reportview)
- **User preferences**: [UserPreference](#userpreference)
- **Grade distribution**: [GradeDistribution](#gradedistribution)
- **Admin, settings and audit**: [AppSetting](#appsetting), [AdminAuditLog](#adminauditlog), [EmulationLog](#emulationlog)
- **AI query (legacy fragment engine)**: [AIFragment](#aifragment), [AIFragmentCategory](#aifragmentcategory), [AICteQuery](#aictequery), [AeriesColumnMeta](#aeriescolumnmeta)
- **Enums**: [CHARTTYPE](#charttype), [FragmentType](#fragmenttype)

## Users and access

Who can sign in and what they may see. Schools and classes are refreshed from Aeries at every sign-in (`lib/signinSync.ts`); the `added*` / `blocked*` fields on `User` are an admin's manual overrides on top.

### User

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `name` | String |  |  |  |
| `email` | String |  | `@unique` |  |
| `image` | String | yes |  |  |
| `admin` | Boolean |  | `@default(false)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |
| `lastLogin` | DateTime | yes |  |  |
| `queryEdit` | Boolean |  | `@default(false)` |  |
| `primaryRole` | String |  | `@default("USER")` | Machine name of a Role row. Written by the Aeries title sync for staff and by an admin for everyone else; the FK keeps it pointing at a real role. |
| `emailVerified` | DateTime | yes |  |  |
| `primarySchool` | Int | yes |  |  |
| `psl` | Int | yes | `@unique` |  |
| `activeSchool` | Int |  | `@default(0)` |  |
| `activeDbYear` | Int |  | `@default(25)` | Aeries DB year (e.g., 25 = DST25000SLUSD for 2024-25) |
| `manualSchool` | Int | yes |  |  |
| `emulatingId` | String | yes |  | ID of user being emulated (null = not emulating) |
| `blockedSchools` | String (Text) | yes |  | Manual overrides for access control. Comma-separated school codes to block (overrides Aeries) |
| `addedSchools` | String (Text) | yes |  | Comma-separated school codes to add (supplements Aeries) |
| `blockedRoles` | String (Text) | yes |  | Comma-separated roles to block |
| `addedRoles` | String (Text) | yes |  | Comma-separated roles to add |
| `caseloadStudents` | String (Text) | yes |  | Permanent IDs of the students on this person's caseload (special ed case managers), comma-separated. Counted as "their students" alongside their class rosters (lib/studentScope.ts) |

Relations:

- `primaryRoleRef`: Role, via `primaryRole` → `role`, on delete Restrict
- `favorites`: many Query
- `Account`: optional Account
- `Authenticator`: many Authenticator
- `Session`: many Session
- `UserClass`: many UserClass
- `UserRole`: many UserRole
- `UserSchool`: many UserSchool
- `school`: many SchoolInfo
- `preference`: optional UserPreference
- `reportViews`: many ReportView

Keys and indexes:

- `@@index([emulatingId])`: For checking who is being emulated
- `@@index([admin])`: For filtering admin users
- `@@index([primaryRole])`: For role-based access control

### Role

Role catalogue. One row per role; `role` is the machine name the code and the session compare against (e.g. "SUPERADMIN"). System roles are seeded from lib/roles.ts and cannot be deleted; everything else is created by a super admin on the admin Roles tab (board members, outside partners, ...).

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `role` | String |  | `@unique` |  |
| `label` | String |  | `@default("")` |  |
| `description` | String (Text) | yes |  |  |
| `isSystem` | Boolean |  | `@default(false)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@default(now())` `@updatedAt` |  |
| `startPage` | String (VarChar(40)) | yes |  | Nav page key (lib/navPages) that users with this primary role open first; null = home |
| `dataScope` | String (VarChar(20)) |  | `@default("inherit")` | How much student data the role gives: "inherit" (says nothing), "school" or "classroom" (lib/dataScope.ts) |

Relations:

- `UserRole`: many UserRole
- `QueryCategory`: many QueryCategory
- `queries`: many Query
- `primaryUsers`: many User

### UserRole

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `userId` | String |  |  |  |
| `roleId` | String |  |  |  |

Relations:

- `role`: Role, via `roleId` → `id`
- `user`: User, via `userId` → `id`, on delete Cascade

Keys and indexes:

- `@@id([userId, roleId])`
- `@@index([roleId], map: "UserRole_roleId_fkey")`

### SchoolInfo

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `sc` | String |  | `@unique` |  |
| `name` | String |  |  |  |
| `logo` | String | yes |  |  |

Relations:

- `UserSchool`: many UserSchool
- `users`: many User

### UserSchool

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `userId` | String |  |  |  |
| `schoolSc` | String |  |  |  |

Relations:

- `school`: SchoolInfo, via `schoolSc` → `id`
- `user`: User, via `userId` → `id`, on delete Cascade

Keys and indexes:

- `@@id([userId, schoolSc])`
- `@@index([schoolSc], map: "UserSchool_schoolSc_fkey")`

### Class

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `sc` | Int |  |  |  |
| `tn` | Int |  |  |  |
| `psl` | Int |  |  |  |
| `email` | String | yes |  |  |
| `StaffID2` | Int | yes |  |  |
| `StaffID3` | Int | yes |  |  |
| `activeOverride` | Boolean |  | `@default(false)` |  |

Relations:

- `UserClass`: many UserClass

Keys and indexes:

- `@@unique([sc, tn, psl])`: Prevent duplicate class rows on concurrent teacher sync
- `@@index([email])`: For looking up classes by teacher email
- `@@index([sc, tn])`: For composite lookups by school and teacher number

### UserClass

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `classId` | String |  |  |  |
| `userId` | String |  |  |  |

Relations:

- `class`: Class, via `classId` → `id`, on delete Cascade
- `user`: User, via `userId` → `id`, on delete Cascade

Keys and indexes:

- `@@id([userId, classId])`
- `@@index([classId], map: "UserClass_classId_fkey")`

## Auth.js

Managed by the NextAuth Prisma adapter. Sessions are database sessions, looked up on every request.

### Account

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `userId` | String |  | `@unique` |  |
| `type` | String |  |  |  |
| `provider` | String |  |  |  |
| `providerAccountId` | String |  |  |  |
| `refresh_token` | String (Text) | yes |  |  |
| `access_token` | String (Text) | yes |  |  |
| `expires_at` | Int | yes |  |  |
| `token_type` | String | yes |  |  |
| `scope` | String | yes |  |  |
| `id_token` | String (Text) | yes |  |  |
| `session_state` | String | yes |  |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `refresh_token_expires_in` | Int | yes |  |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `user`: User, via `userId` → `id`

Keys and indexes:

- `@@unique([provider, providerAccountId])`
- `@@index([userId])`

### Session

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `sessionToken` | String |  | `@unique` |  |
| `userId` | String |  |  |  |
| `expires` | DateTime |  |  |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `user`: User, via `userId` → `id`

Keys and indexes:

- `@@index([userId])`
- `@@index([expires])`: For cleaning up expired sessions

### VerificationToken

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `identifier` | String |  |  |  |
| `token` | String |  |  |  |
| `expires` | DateTime |  |  |  |

Keys and indexes:

- `@@unique([identifier, token])`

### Authenticator

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `credentialID` | String |  | `@unique` |  |
| `userId` | String |  |  |  |
| `providerAccountId` | String |  |  |  |
| `credentialPublicKey` | String |  |  |  |
| `counter` | Int |  |  |  |
| `credentialDeviceType` | String |  |  |  |
| `credentialBackedUp` | Boolean |  |  |  |
| `transports` | String | yes |  |  |

Relations:

- `user`: User, via `userId` → `id`

Keys and indexes:

- `@@id([userId, credentialID])`

## Reports

Saved SQL reports and their categories. The SQL runs against Aeries, not MySQL; see `lib/aeries.ts` for the `@@sc` / `@@asc` / `@@psc` / `@@mystudents(...)` / `@@myclasses(...)` placeholders.

### Query

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `query` | String (Text) |  |  |  |
| `name` | String |  |  |  |
| `label` | String |  | `@unique` |  |
| `createdBy` | String |  |  |  |
| `description` | String (Text) |  |  |  |
| `publicQuery` | Boolean |  | `@default(false)` |  |
| `districtWide` | Boolean |  | `@default(false)` | Marked on purpose as the same for everyone who may open it. Without this, a report whose SQL has no school or student placeholder runs for admins only (lib/dataScope.ts reportScopeAllows) |
| `categoryId` | String | yes |  |  |
| `hiddenCols` | String |  | `@default("")` |  |
| `totalColumns` | String (Text) | yes |  | Phase 3: comma-separated totals footer spec, e.g. "# UPP, Total, UPP %:ratio(# UPP,Total)" (see lib/reportTotals.ts) |
| `chart` | Boolean |  | `@default(false)` |  |
| `chartXKey` | String | yes |  |  |
| `chartYKey` | String | yes |  |  |
| `chartTypeKey` | String | yes |  |  |
| `chartStackKey` | Boolean |  | `@default(false)` |  |
| `widgetLinkOverride` | String | yes |  |  |
| `chartSeriesOverride` | String | yes |  |  |

Relations:

- `Chart`: many Chart
- `category`: optional QueryCategory, via `categoryId` → `id`
- `roles`: many Role
- `User`: many User
- `reportViews`: many ReportView

Keys and indexes:

- `@@index([categoryId], map: "Query_categoryId_fkey")`
- `@@index([publicQuery])`: For filtering public/private queries
- `@@index([chart])`: For filtering chart queries

### QueryCategory

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `label` | String |  | `@unique` |  |
| `value` | String |  | `@unique` |  |
| `sort` | Int |  | `@default(0)` |  |

Relations:

- `queries`: many Query
- `roles`: many Role

### Chart

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `type` | [CHARTTYPE](#charttype) |  |  |  |
| `title` | String |  |  |  |
| `chartConfig` | Json |  |  |  |
| `queryId` | String |  |  |  |

Relations:

- `query`: Query, via `queryId` → `id`

Keys and indexes:

- `@@index([queryId], map: "Chart_queryId_fkey")`

### ReportView

A named way of looking at one report, saved by one user: grid layout, filters, tab and chart type (lib/reportViews.ts). Private to its owner.

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `userId` | String |  |  |  |
| `queryId` | String |  |  |  |
| `name` | String (VarChar(80)) |  |  |  |
| `state` | Json |  |  |  |
| `isDefault` | Boolean |  | `@default(false)` | Applied when the user opens the report; at most one per user and report (kept by the save action) |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `user`: User, via `userId` → `id`, on delete Cascade
- `query`: Query, via `queryId` → `id`, on delete Cascade

Keys and indexes:

- `@@unique([userId, queryId, name])`
- `@@index([queryId])`

## User preferences

Each user's own choices. Saving is refused while an admin is emulating someone.

### UserPreference

What one user has chosen for themselves: how their home page is laid out, the order of their favourite reports and the page they start on. One row per user, made the first time they change something; every field falls back to a default when null.

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `userId` | String |  | `@id` |  |
| `home` | Json | yes |  | Home page layout (lib/homePrefs.ts): section order and visibility, snapshot cards |
| `favoriteOrder` | Json | yes |  | Report ids in the order the user arranged their favourites |
| `startPage` | String (VarChar(40)) | yes |  | Nav page key (lib/navPages) to open first; null = the role default, then home |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `user`: User, via `userId` → `id`, on delete Cascade

## Grade distribution

### GradeDistribution

Grade Distribution: one row per student mark, copied from Aeries by the sync on the grade distribution page (lib/syncGradeDistribution.ts).

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `source` | String | yes |  |  |
| `schoolYear` | String (VarChar(50)) |  |  |  |
| `sc` | Int |  |  | School Code |
| `studentId` | String (VarChar(50)) |  |  | Student ID |
| `studentNumber` | String |  |  | Student Number (SN) |
| `grade` | String | yes |  | GR |
| `gender` | String | yes |  | GE |
| `period` | String (VarChar(10)) | yes |  | PD |
| `departmentCode` | String | yes |  | DEPT_CODE |
| `course` | String | yes |  | CO (Not used) |
| `divisionCode` | String | yes |  | DC |
| `courseNumber` | String | yes |  | CN |
| `courseTitle` | String (VarChar(100)) | yes |  | CO |
| `teacherNumber` | String (VarChar(20)) |  |  | TN |
| `section` | String (VarChar(10)) | yes |  | SE |
| `term` | String (VarChar(10)) |  |  |  |
| `mark` | String |  |  |  |
| `teacherName` | String |  |  | TE |
| `specialEd` | String | yes |  |  |
| `ell` | String | yes |  | English Language Learner |
| `ard` | String | yes |  | American Race/Ethnicity |
| `dli` | String | yes |  | Dual Language Student |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Keys and indexes:

- `@@unique([studentId, sc, term, courseTitle, section, period, teacherNumber])`: Unique constraint to prevent duplicate enrollments A student can only have one grade per unique combination of these fields
- `@@index([sc, teacherNumber, term, mark])`: Indexes for faster queries
- `@@index([schoolYear, sc])`
- `@@index([studentId, term])`
- `@@index([sc, ell, term])`: Smaller composite indexes for demographic filter queries
- `@@index([sc, specialEd, term])`
- `@@index([sc, ard, term])`
- `@@index([sc, gender, term])`
- `@@index([sc, term, courseTitle])`: Index for course-based queries
- `@@index([sc, term, departmentCode])`: Index for department-based queries

## Admin, settings and audit

### AppSetting

Application-wide settings (key-value store)

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `key` | String |  | `@id` | e.g., "defaultDbYear", "maintenanceMode" |
| `value` | String (Text) |  |  | JSON-encoded value; Text because the page access setting outgrows VARCHAR(191) |
| `label` | String | yes |  | Human-readable label for admin UI |
| `updatedAt` | DateTime |  | `@updatedAt` |  |
| `updatedBy` | String | yes |  | User ID who last updated |

### AdminAuditLog

Phase 5 (finding U8): who changed what through the admin tools. Written by lib/auditLog.ts; read on the Audit tab (super admins).

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `actorId` | String |  |  |  |
| `actorEmail` | String | yes |  |  |
| `action` | String |  |  | e.g. "query.update", "user.delete" |
| `entity` | String |  |  | "Query" \| "QueryCategory" \| "User" \| "AIFragment" |
| `entityId` | String | yes |  |  |
| `before` | Json | yes |  |  |
| `after` | Json | yes |  |  |

Keys and indexes:

- `@@index([createdAt])`
- `@@index([entity, entityId])`
- `@@index([actorId])`

### EmulationLog

Audit trail for admin user-emulation actions (compliance requirement for a student-data system). One row per start/stop event.

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `action` | String |  |  | "start" \| "stop" |
| `realUserId` | String |  |  | the admin performing the action |
| `realUserEmail` | String | yes |  |  |
| `targetUserId` | String | yes |  | the user being emulated (null on stop) |
| `targetUserEmail` | String | yes |  |  |

Keys and indexes:

- `@@index([realUserId])`
- `@@index([targetUserId])`
- `@@index([createdAt])`

## AI query (legacy fragment engine)

Data for the retired fragment-composition AI query. `/api/ai-query/generate` now returns 410; the live AI query writes T-SQL against the Aeries `llm_*` views instead (`lib/ai-query/`, `docs/llm-views-schema.md`). The tables and the admin Fragments grid remain until a cleanup removes them.

### AIFragment

AI Query Builder Fragment Models

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `fragmentId` | String |  | `@unique` | e.g., "students_base", "school_jefferson" |
| `name` | String |  |  | Display name |
| `description` | String (Text) |  |  |  |
| `snippet` | String (Text) |  |  | SQL snippet |
| `type` | [FragmentType](#fragmenttype) |  |  | base, filter, join, aggregation, order, column |
| `categoryId` | String |  |  |  |
| `subcategory` | String |  |  |  |
| `tables` | String |  | `@default("[]")` | JSON array of table names |
| `dependencies` | String |  | `@default("[]")` | JSON array of fragment IDs this depends on |
| `conflicts` | String |  | `@default("[]")` | JSON array of fragment IDs this conflicts with |
| `parameters` | String |  | `@default("[]")` | JSON array of parameter definitions |
| `outputColumns` | String |  | `@default("[]")` | JSON array of output column names |
| `tags` | String |  | `@default("[]")` | JSON array of search tags |
| `isActive` | Boolean |  | `@default(true)` |  |
| `sortOrder` | Int |  | `@default(0)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `category`: AIFragmentCategory, via `categoryId` → `id`

Keys and indexes:

- `@@index([categoryId])`
- `@@index([type])`
- `@@index([isActive])`

### AIFragmentCategory

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `name` | String |  | `@unique` | e.g., "base_queries", "school_filters" |
| `displayName` | String |  |  | e.g., "Base Queries", "School Filters" |
| `description` | String (Text) | yes |  |  |
| `sortOrder` | Int |  | `@default(0)` |  |
| `isActive` | Boolean |  | `@default(true)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Relations:

- `fragments`: many AIFragment

Keys and indexes:

- `@@index([isActive])`: For filtering active categories

### AICteQuery

CTE (Common Table Expression) queries for AI Query Builder These are reusable WITH clauses that can be joined to main queries

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `cteId` | String |  | `@unique` | e.g., "sped_students", "ell_current" |
| `name` | String |  |  | Display name e.g., "Special Education Students" |
| `description` | String (Text) |  |  | English description of what this CTE returns |
| `cteSql` | String (Text) |  |  | The actual CTE SQL (WITH clause content) |
| `joinColumn` | String |  |  | Column to join on, e.g., "ID" (student ID) |
| `outputColumns` | String (Text) |  |  | JSON array of column definitions with names and descriptions |
| `tables` | String |  | `@default("[]")` | JSON array of Aeries tables used |
| `tags` | String |  | `@default("[]")` | JSON array for search/categorization |
| `isActive` | Boolean |  | `@default(true)` |  |
| `sortOrder` | Int |  | `@default(0)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Keys and indexes:

- `@@index([isActive])`

### AeriesColumnMeta

Column metadata for documenting Aeries tables

| Column | Type | Null | Attributes | Notes |
|---|---|---|---|---|
| `id` | String |  | `@id` `@default(cuid())` |  |
| `tableName` | String |  |  | e.g., "STU", "CSE", "PGM" |
| `columnName` | String |  |  | e.g., "SC", "GR", "SP" |
| `displayName` | String |  |  | e.g., "School Code", "Grade", "Special Ed Flag" |
| `description` | String (Text) | yes |  | Longer description |
| `dataType` | String | yes |  | e.g., "INT", "VARCHAR", "DATE" |
| `exampleValues` | String | yes |  | e.g., "Y, N" or "2, 3, 4 (school codes)" |
| `isActive` | Boolean |  | `@default(true)` |  |
| `createdAt` | DateTime |  | `@default(now())` |  |
| `updatedAt` | DateTime |  | `@updatedAt` |  |

Keys and indexes:

- `@@unique([tableName, columnName])`
- `@@index([tableName])`

## Enums

### CHARTTYPE

Values: `BAR`, `LINE`, `AREA`, `SCATTER`, `BUBBLE`, `PIE`, `DONUT`

### FragmentType

Values: `base`, `filter`, `join`, `aggregation`, `order`, `column`
