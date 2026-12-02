# Obelisk Frontend — System Design

> **Status:** All **41 canonical manual forms** have routed edit and filed-submission views backed by one shared layout registry. Inbox and audit links open the owning form route with `?submission=<id>`; filed manuals render only the cross-reference document under a compact status/approval header, and the dedicated `/submissions/[id]` route is removed. Legacy instruments are separated into Tools and Supporting Records. Remaining gaps: source-data hydration and rollup edge cases in bespoke forms, PDF/export, archives content, and dashboard atom wiring (see §7).

**Stack:** Next.js 16 (App Router, server components by default — proxy renamed from middleware) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · react-hook-form + Zod (auth screens only) · @tanstack/react-table · evilcharts · echarts · base-ui/react · dnd-kit · motion · Jotai (client state). Backend: Elysia at `api/v1` (see `../backend/SYSTEM-DESIGN.md`).

---

## 1. Current State

| Route                                                                                                                                                    | File                                                                 | Purpose                                                                                                                                                        | Guard                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `/`                                                                                                                                                      | `app/page.tsx`                                                       | Redirects to `/dashboard`                                                                                                                                      | —                                                                                                      |
| `/login`                                                                                                                                                 | `app/(auth)/login/page.tsx` + `components/auth/login-form.tsx`       | Sign-in (better-auth email/password + Google)                                                                                                                  | `requireGuest`                                                                                         |
| `/register`                                                                                                                                              | `app/(auth)/register/page.tsx` + `components/auth/register-form.tsx` | Google-only account creation (org-restricted provider; email/password sign-up disabled)                                                                        | `requireGuest`                                                                                         |
| `/onboarding`                                                                                                                                            | `app/onboarding/page.tsx`                                            | Role picker / role-request status for `user`-role accounts                                                                                                     | `requireUser` (outside `(app)`)                                                                        |
| `/dashboard`                                                                                                                                             | `app/(app)/dashboard/page.tsx`                                       | **Single adaptive home** → `dashboard/role-dashboard.tsx` renders the role's scoped dashboard                                                                  | `(app)` shell                                                                                          |
| `/forms`                                                                                                                                                 | `app/(app)/forms/page.tsx`                                           | Canonical 41-form manual index, filtered by role                                                                                                               | `(app)` shell                                                                                          |
| `/forms/clo-raw-data`                                                                                                                                    | `app/(app)/forms/clo-raw-data/`                                      | Class-record upload panel + per-student entry (absorbed old `/faculty`)                                                                                        | `layout.tsx` + `page.tsx` → `requireRole(CLASS_RECORD_SCREEN_ROLES)` (**faculty + system_admin only**) |
| `/forms/course-assessment-report`                                                                                                                        | `app/(app)/forms/course-assessment-report/`                          | Shared seven-part CAR layout editor                                                                                                                            | `(app)` shell (nav-filtered)                                                                           |
| `/forms/manual/[code]`                                                                                                                                   | `app/(app)/forms/manual/[code]/page.tsx`                             | Generic edit screen for canonical forms without a bespoke computed UI; `?submission=<id>` opens the inline filed view                                          | `requireRole(formRoles(code))` + backend visibility/unit gate                                          |
| `/forms/attainment/{clo-attainment-summary,plo-attainment-summary,cohort-tracking}`                                                                      | `app/(app)/forms/attainment/…`                                       | Roll-up chain generate + display                                                                                                                               | `(app)` shell                                                                                          |
| `/forms/cqi/{plo-gap-analysis,cqi-action-plan,closing-the-loop,annual-program-report}`                                                                   | `app/(app)/forms/cqi/…`                                              | CQI / ACT loop                                                                                                                                                 | `(app)` shell                                                                                          |
| `/forms/plan/{curriculum-map,assessment-calendar,target-setting-matrix,assessment-budget}`                                                               | `app/(app)/forms/plan/…`                                             | Canonical PLAN forms plus legacy Supporting Records (`target-setting-matrix`, `assessment-budget`)                                                             | `(app)` shell                                                                                          |
| `/forms/check/{mid-cycle-attainment,peer-observation,exhibition-feedback,clo-perception-survey,student-exit-survey,portfolio-assessment,capstone-panel}` | `app/(app)/forms/check/…`                                            | Canonical CHECK forms plus legacy Supporting Records (`peer-observation`, `exhibition-feedback`)                                                               | `(app)` shell                                                                                          |
| `/submissions`                                                                                                                                           | `app/(app)/submissions/page.tsx`                                     | "My Submissions" inbox (`GET /forms?scope=mine`, filtered client-side to approval-bound forms — Setup/Record-tagged codes are dropped, see `lib/form-tags.ts`) | `requireRole(MY_SUBMISSIONS_ROLES)` in page (every role but `vpaa`, which never prepares submissions)  |
| `/all-submissions`                                                                                                                                       | `app/(app)/all-submissions/page.tsx`                                 | "Submissions" — institution-wide inbox (`GET /forms?scope=all`), status filter defaulting to **approved** + inline Archive action (the VPAA's archive queue)   | `requireRole(ARCHIVE_ROLES)` in page                                                                   |
| `/approvals`                                                                                                                                             | `app/(app)/approvals/page.tsx`                                       | "Pending Approvals" inbox (`GET /forms?scope=pending`)                                                                                                         | `requireRole(APPROVER_ROLES)` in page                                                                  |
| `/plo-management`                                                                                                                                        | `app/(app)/plo-management/`                                          | PLO entity CRUD (auto-sequenced codes)                                                                                                                         | `layout.tsx` → `requireRole(PLO_MANAGEMENT_ROLES)` (program_chair, dean)                               |
| `/plo-management/connections`                                                                                                                            | `app/(app)/plo-management/connections/`                              | CLO × PLO connection matrix (weight, I-P-D stage, coverage gaps)                                                                                               | inherits `plo-management` layout (program_chair, dean)                                                 |
| `/archives`                                                                                                                                              | `app/(app)/archives/page.tsx`                                        | Cluster list (read-only, placeholder content)                                                                                                                  | `layout.tsx` → `requireRole(ARCHIVE_VIEW_ROLES)`                                                       |
| `/archives/[clusterId]`                                                                                                                                  | `app/(app)/archives/[clusterId]/page.tsx`                            | Read-only per-student snapshot (placeholder content) + **Confirm cluster** for `open` clusters (AQAU/System Admin → `server/actions/archive.ts`)               | inherits archives layout                                                                               |
| `/audit-logs`                                                                                                                                            | `app/(app)/audit-logs/page.tsx`                                      | Role-hierarchy audit waterfall (`GET /audit/logs`; self-scoped rows below vpaa/system_admin)                                                                   | `requireUser` in page + backend scoping                                                                |
| `/faculty`                                                                                                                                               | `app/faculty/page.tsx`                                               | **Legacy redirect** → `/forms/clo-raw-data`                                                                                                                    | —                                                                                                      |

Supporting: `proxy.ts` (coarse auth gate), `app/(app)/layout.tsx` + `components/layout/app-shell.tsx` (auth gate + shell), `components/layout/app-sidebar.tsx` (registry-driven), `lib/role-access.ts`, `lib/roles.ts`, `config/navigation.ts`, `lib/api-client.ts`, `server/api-client.ts`, `server/auth.ts`, `server/actions/`, `utils/env.ts` (shim → `@obelisk/env/client`), `utils/app-info.ts` (shim → `@obelisk/app-info`).

Every canonical manual form has a routed edit view: bespoke computed screens keep their existing URLs, while catalog forms without a bespoke screen use `/forms/manual/[code]`. Filed submissions open on that same form route with `?submission=<id>`; there is no dedicated submission-detail route. Legacy non-xref instruments remain separate Supporting Records.

## 2. Architecture

### 2.1 Routing (App Router)

- `app/(auth)/login`, `app/(auth)/register` — guest-only auth screens (`requireGuest`).
- `app/onboarding` — post-login role picker for accounts still at role `user`.
- `app/(app)/` — authenticated area behind a layout that checks the session and renders the app shell (sidebar + header). Accounts with `role === "user"` are **redirected to `/onboarding`** — they never see the shell.
  - `dashboard` — **single adaptive route** rendering the authenticated role's dashboard via a registry (`app/(app)/dashboard/role-dashboard.tsx`).
  - `forms/...` — one route per canonical manual form, keyed by **stable form code**; title-based navigation groups keep paired survey/summary instruments separate.
  - `submissions`, `approvals` — the two inboxes; rows open the owning form route with `?submission=<id>`, where `FormDocument` renders the filed record and approval workflow inline.
  - `plo-management` — PLO proposals (chair) + approval/direct authoring (dean); `plo-management/connections` — the CLO × PLO matrix view.
  - `archives` — read-only **graduation-cluster archives**, gated to `aqau`/`vpaa`/`dean`/`system_admin`.

Form routes key off the stable snake_case codes (see `../backend/SYSTEM-DESIGN.md` §5). UI labels and section headings use the manual's form titles, never its provisional `F##` numbers.

### 2.2 Role-gating & authorization (proxy + server layouts)

The frontend uses **both** layers, each doing what it does best — the backend remains the source of truth for enforcement (the client only hides/navigates):

- **`proxy.ts`** (Next 16 `proxy`, formerly middleware) — the **coarse** gate. It only covers `/dashboard`, `/forms`, `/archives` (`PROTECTED_PREFIXES` + `matcher`): it checks for the better-auth session cookie prefix (`obelisk-app.session`, or `__Secure-obelisk-app.session` in production — better-auth adds the prefix when it falls back to `isProduction` for secure-cookie naming) and redirects unauthenticated requests to `/login?next=…`. It never authorizes — reading a cookie is all it does. The newer routes (`/submissions`, `/all-submissions`, `/approvals`, `/plo-management`, `/onboarding`, `/audit-logs`) are **not** in the proxy matcher; they rely entirely on `requireUser`/`requireRole` below.
- **`app/(app)/layout.tsx`** (Server Component) — real session validation via `server/auth.requireUser()` → `GET /auth/me`; redirects to `/login` when invalid, and to `/onboarding` for role-less `user` accounts.
- **Role-restricted routes** call `requireRole([...])` — either in a nested `layout.tsx` (`forms/clo-raw-data`, `archives`, `plo-management`) or directly in the **page** (`approvals`). Unauthorized roles are redirected to `/dashboard`.
- **`lib/role-access.ts`** — **central role → feature/form access map**: `USER_ROLES`, `FEATURE_ACCESS` (allow-lists: `captureClassRecords`, `archive`, `viewArchives`, `approveForms`, `managePlos`, `manageRoleRequests`, `confirmClusterCompile`, `generateAiInsights`, `viewAiInsights`, `viewAllAuditLogs`), `FORM_ACCESS` (per-form preparers + chain + filing roles), helpers `formRoles(code)` (route gate: preparers ∪ chain ∪ filing roles ∪ admin) / `screenRoles(code)` (same gate, with the per-screen override for screens gated **narrower** than their form — `clo_raw_data`) / `preparerRoles(code)` (nav visibility: preparers only) / `featureRoles` / `canAccess`, plus the **frontend-only rendering gate `CLASS_RECORD_SCREEN_ROLES`** (`faculty` + `system_admin`) for the class-record upload screen. Pure data (no imports); `FEATURE_ACCESS`/`FORM_ACCESS` mirror `apps/backend/lib/role-access.ts` + `apps/backend/lib/forms/approval-routes.ts`, drift-guarded by `apps/backend/test/unit/role-access-sync.test.ts` — `CLASS_RECORD_SCREEN_ROLES` sits deliberately outside both, because the backend keeps the broader `captureClassRecords` list for its `/ingest/*` reads.
- **`lib/form-tags.ts`** — the **manual's tag legend** (`FORM_TAGS`: every stable code → `setup`/`record`/`submit`/`live`; `formNeedsApproval(code)`), mirroring `apps/backend/lib/forms/form-tags.ts` and drift-guarded by `apps/backend/test/unit/form-tags-sync.test.ts` (same pattern as `role-access`). It drives the "My Submissions" inbox filter (only forms that descend an approval chain are listed) and `FormWorkflow`'s approval-free rendering — no route preview, "File form" / "Form filed" copy.
- **`lib/roles.ts`** — re-exports the `lib/role-access.ts` vocabulary (role groups `ACADEMIC_ROLES`, `ARCHIVE_ROLES`, `ARCHIVE_VIEW_ROLES`, `APPROVER_ROLES`, `PLO_MANAGEMENT_ROLES`, `CLASS_RECORD_ROLES`, `CLASS_RECORD_SCREEN_ROLES`, `ADMIN_ROLES`, `QA_ROLES`) plus `hasAccess`, `ROLE_LABELS`, and scope resolvers (`scopeForRole`). Nav and route gates are filtered through it.

### 2.3 Layout & shell

- **`app/(app)/layout.tsx`** — resolves the session and renders `components/layout/app-shell.tsx` (`SidebarProvider` + `AppSidebar` + `SiteHeader` + children).
- **`components/layout/app-sidebar.tsx`** — role-aware sidebar built from `config/navigation.ts`; footer `NavUser` shows the real user + role.
- **`components/layout/site-header.tsx`** — derives its title from `titleForPathname(pathname)`.

### 2.4 Navigation & route registry (`config/navigation.ts`)

Single source of truth (a plain `.ts` module — icons are referenced as components) for what is in the sidebar and which roles may reach each route. Adding a route = add an entry here **and** create its page. Exports:

- `FORM_SECTIONS` — the canonical manual forms in title-based groups (the class-record upload `clo_raw_data` lives under Tools instead). Each item carries a stable snake_case `code`, a bespoke URL or `manualUrl(code)` = `/forms/manual/[code]`, and optional explicit `roles`. An explicit allow-list wins over the code's preparers for narrower screens such as `clo_raw_data`.
- `TOOL_SECTIONS` (`kind: "tools"`) — Class Records Upload (`clo_raw_data`, kept out of the forms catalog), AI Proposal & Adopt, CLO Management, and PLO Management. These are workflows, not manual forms.
- `SUPPORTING_SECTIONS` (`kind: "supporting"`) — legacy/non-xref instruments: `target_setting_matrix`, `assessment_budget`, `peer_observation`, `exhibition_feedback`, `resource_monitoring`, and `action_taken`.
- `ALL_SECTIONS` — `TOOL_SECTIONS` + `FORM_SECTIONS` + `SUPPORTING_SECTIONS`, so the sidebar shows Workspace, then Tools, then the form groups.
- `navSectionsFor(role, kind?)` — filters items by explicit `roles` or `preparerRoles(code)`, drops empty groups, and optionally limits the result to `forms`, `tools`, or `supporting`. Route gates stay broader (`formRoles(code)` = preparers ∪ chain ∪ filing roles ∪ admin), so approvers can still open review-only form routes from the inbox.
- `sidebarNavFor(role)` — returns `navSectionsFor(role)`. Numbered responsibility steps are no longer duplicated in the sidebar.
- `workspaceNav(role)` — Dashboard, My Submissions (all but `vpaa`), Submissions (`ARCHIVE_ROLES`), Pending Approvals (`APPROVER_ROLES`), Archives (`ARCHIVE_VIEW_ROLES`), CQI Institutional Report, and Audit Logs. `system_admin` gets Dashboard only.
- `INSTITUTION_NAV` — secondary group (currently only the Faculty Directory entry).
- `formPathByCode` — stable code → screen path across all three section kinds.
- `formPathForCode(code, role)` — lookup filtered by `screenRoles(code)`. Inbox and audit links append `?submission=<id>` to open the filed record inline on that form route.
- `itemVisible(item, role)`, `titleForPathname(pathname)`.

**`config/role-duties.ts`** (sibling registry) — `ROLE_DUTIES` still supplies the dashboard checklist and its live status resolution (`prepare`/`approve`/`link`). It is no longer the sidebar's numbered navigation. Manual `F##` numbers are deliberately absent; UI labels use form titles and stable codes. Faculty own the CLO-PLO mapping (`curriculum_map`, a required `prepare` duty); the program chair's step is an optional `link` to the same screen.

### 2.5 API client layer

- **`lib/api-client.ts`** — browser client: typed `api.get/post/put/patch/delete`, cookie credentials, `NEXT_PUBLIC_API_URL`, error handling (`ApiError`), and the `MeResponse`/`ApiUser` types. All data flows through it — no inline fetch in pages. Use for reads/actions that don't need server-side auth forwarding.
- **`server/api-client.ts`** — `server-only` variant that forwards request cookies to the backend for Server Component data fetching (`getMe`, `serverApi`). **`actionApi`** is the Server Action variant: it forwards the browser's cookies **and** relays the backend's `Set-Cookie` headers onto the outgoing response so better-auth session cookies land on the frontend origin (matching the `proxy.ts` cookie check); failures throw `ApiError`. Path convention: every helper takes **API-relative paths** (`/forms/:id`) — the fetch helpers prepend `API_ROOT` themselves, so `.get` must build its query string with `withQuery(path, query)` instead of round-tripping `new URL(API_ROOT + path).pathname` (that round-trip sent every server-side GET to `/api/v1/api/v1/…` → 404).
- **`server/auth.ts`** — server guards (`currentUser`, `requireUser`, `requireGuest`, `requireRole`, `requireRoleOrNotFound`).
- **`server/actions/`** — all `"use server"` Server Actions, one file per domain: `auth.ts`, `car.ts`, `rollup.ts`, `cqi.ts`, `plan.ts`, `check.ts`, `academic.ts`, `forms.ts`, `ai.ts` (AI CQI recommendation: `getLatestAiRecommendationAction` / `generateAiRecommendationAction` → `/ai/recommendation/*`; generation posts an explicit `{}` body because the route's `t.Object` body is required — posting nothing is a 422 — and is role-gated to `generateAiInsights`), `archive.ts` (`confirmClusterAction` → captures `GET /rollup/peo-attainment` into `POST /archives/:clusterId/confirm`; role-gated to `confirmClusterCompile`). They are the frontend's mutation/read layer: each action authenticates/authorizes, calls `actionApi`, and returns a serializable `ActionResult` (`{ ok: true, data } | { ok: false, error }`); success navigations use `redirect()`. Client components import these actions — mutations never call `api.post` directly.

**Dev-mode role simulation:** when `DEVELOPMENT=true` the guards short-circuit to the dev user in `server/api-client.ts`. **The app currently ships with `DEVELOPMENT=false`**, so login, session and role gates are real (seeded accounts — `bun run db:seed` in `../backend`). With the flag on, `DEV_ROLE` there simulates **`dean`** (nav, dashboards, and — when `DEV_ENFORCE_ROLE_ACCESS` in `lib/dev-mode.ts` is `true`, currently `false` — route gates) without an account. The backend always enforces auth.

## 3. Role & Scope Matrix

Backend status quo from `../backend/SYSTEM-DESIGN.md` §3; the frontend maps each role to a scoped dashboard and an allowed route set. "Scope" indicates what the dashboard filters to — data is still enforced server-side.

| Role            | `/dashboard` renders                                                                          | Route scope                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `faculty`       | own `ClassSection`/courses: load, upload, at-risk watchlist, CAR drafts                       | forms: academic; `/forms/clo-raw-data`, `/forms/course-assessment-report`; `/submissions`      |
| `program_chair` | own `Program`: attainment, targets, approvals, gap/CQI                                        | academic forms + roll-ups (broader); `/plo-management` (propose), `/submissions`, `/approvals` |
| `dean`          | own `Department`: endorsements, budgets, sign-offs                                            | academic + archives + **`/plo-management`** + `/approvals` + `/submissions`                    |
| `aqau`          | institution-wide QA: filings, cohort tracking, cluster confirm                                | archives + everything + `/approvals` + `/submissions`                                          |
| `vpaa`          | institution-wide: CAPA/budget, institutional decisions                                        | archives + everything + `/approvals` + `/all-submissions`                                      |
| `system_admin`  | everything + admin                                                                            | everything + archives + `/approvals` + `/submissions` + `/all-submissions`                     |
| `user`          | never rendered — the `(app)` layout redirects to `/onboarding` (role picker / request status) | none                                                                                           |

`/submissions` is open to every authenticated role **except `vpaa`** (it never prepares submissions — the VPAA reads the institution-wide `/all-submissions` instead); `/all-submissions` is limited to `ARCHIVE_ROLES` (vpaa, system_admin) and the backend enforces the same set on `?scope=all`; `/approvals` is limited to `APPROVER_ROLES` (program_chair, dean, aqau, vpaa, system_admin) and the backend re-checks the per-step role match on every decision.

## 4. Component Architecture

### Shared OBE form primitives

The intended `components/obe/` package was never built; the shared primitives that exist today are:

- **`components/reui/frame.tsx` / `reui/badge.tsx` / `reui/filters.tsx`** — form frames, status badges, filter chrome.
- **`components/reui/data-grid/*`** — the TanStack Table-based grid family (virtual scrolling, column visibility/filtering, pagination, dnd rows). This is the table primitive for all forms (there is no `components/data-table.tsx`).
- **`components/ui/status.tsx`** — `Status` / `statusVariants` badge display.
- **`components/ui/form-select.tsx`**, **`ui/program-select.tsx`**, **`ui/term-select.tsx`**, **`ui/class-section-select.tsx`** — shared selects; the academic ones are populated by `server/actions/academic.ts` (`/academic/programs|terms|class-sections`).
- **`components/ui/field.tsx`**, **`ui/attachment.tsx`**, **`ui/toast.tsx`**, **`ui/drawer.tsx`**, **`ui/spinner.tsx`** — field wrappers, upload display, notifications, drawers, loading.
- **`lib/constants/obe.ts`** — the shared `ROOT_CAUSES` (6-category) constant, `BLOOMS_LEVELS` (6 canonical levels) and `IPD_STAGES` (I/P/D → Introduction / Proficiency / Demonstration, mirroring the backend's `IPD_STAGE_LABELS`); add new cross-form OBE constants here.
- **`components/forms/form-workflow.tsx`** — the approval workflow itself. `layout="filed"` is the compact status/decision header above a filed manual: status tag, progress/waiting role, the reference approval-depth note, ordered decisions, and Submit / Approve-or-Receive / Return-with-comment / Archive. `layout="page"` keeps the full edit-screen card; `layout="bar"` remains the compact strip. Approval-free (Setup/Record-tagged) codes retain record-filing copy.
- **`components/forms/form-document.tsx`** — shared edit/filed shell. Edit mode renders the title, PDCA stage, stable code, and program identity above the screen body. With `?submission=<id>` it calls `getFiledFormAction`, which hydrates the owning module's GET payload, overlays saved manual values, then renders the compact workflow and strict read-only manual. Legacy non-xref instruments keep their generic details/evidence/justification panels.
- **`components/forms/form-identity.tsx`** — program/term/preparer/chair identification on edit screens; filed manuals keep identity inside their reference fields.
- **`components/forms/form-layout.tsx`** — `FormLayoutView`, `DataTable`, and `renderValue` render the manual's ordered sections, fields, tables, checklists, signatures, and nested values. `strict` filed mode uses reference-only columns/rows, blank empty cells, `MM/DD/YYYY`, `☒/☐`, and never appends “Other filed data”; edit previews retain the diagnostic extra-data fallback.
- **`components/forms/form-layout-editor.tsx`** — editable counterpart driven by the same descriptor; static/manual text and server-computed fields stay read-only, fixed table rows seed on first edit, and draft signature name/designation/date are editable.
- **`components/forms/generic-manual-form.tsx`** — draft init/save editor for canonical forms without a bespoke computed screen, using `POST /forms/init` and `PUT /forms/:id` through `server/actions/forms.ts`. When a filed record already exists it shows that record's status (submitted/approved/archived) with a link to the read-only `?submission=<id>` view — these catalog forms are one per program/term, so there is no "add another" action; `init` returns the caller's existing draft/returned row instead of creating a parallel one. `layouts/generic.ts` makes source/computed flags editable when no assembler supplies them.
- **Manual persistence** — `lib/forms/manual-data.ts` stores descriptor-owned editable values under `formData.__manual`; `lib/forms/manual-persistence.ts` runs the bespoke save before the manual patch, and `withEditableFormData` preserves local edits when a specialized save response replaces payload state. `server/form-payload.ts` and `lib/forms/payload-routes.ts` hydrate bespoke module payloads and overlay manual values without dropping computed rows. Carried `↪ Fxx` values are seeded once; role-name signatures refresh on load, and only values this module wrote are replaced (typed edits win). Unmatched signatories (PAC/panel/industry/President) stay blank. Submissions without a canonical descriptor (legacy tools) use `genericFiledLayout` from their stored data, so the filed view and evidence panel share the same strict renderer instead of raw dumps.
- **`lib/forms/layouts/`** — one declarative registry for all 41 canonical forms, registered by `batch-1.ts` through `batch-6.ts`; edit and filed views consume the same descriptors.
- **`components/forms/form-placeholder.tsx`** — titled scaffold wrapper (title + stable code + PDCA stage) used by bespoke and generic manual routes.

Still missing (tracked in `../../system-docs/roadmap.md`): dedicated `status-badge`/`ipd-selector`/`cohort-selector`/`root-cause-selector`/`blooms-selector`/`rubric-scale`/`likert-scale`/`loop-status-badge`/`row-editor-table`/`form-header`/`computed-cell` primitives — screens currently inline these.

### Form-render strategy

- **Auth screens** use `react-hook-form` + Zod (`components/auth/login-form.tsx`) — the only RHF consumer today.
- **OBE form screens** are controlled components: local `useState`/Jotai atoms hold the draft, and mutations go through Server Actions. The shared layout registry supplies the manual's ordered sections, tables, checklists, and signatures to both edit and filed views; strict filed mode hides unclaimed stored values, while edit previews keep them visible for diagnostics. Role-name fields whose descriptor key ends in an office (`dean`, `programChair`, `aqau`, `vpaa`) use the same filtered user dropdown as signature slots; other name fields stay free text. Client-side Zod schemas mirroring backend `model.ts` are not yet adopted — backend validation is authoritative.
- **Computed values** (attainment %, status badges, totals, divergence flags, loop status, at-risk) are **returned by the backend**, never recomputed client-side; the screens render them read-only. Static manual text and computed columns are presentation-only in the layout editor.

## 5. Data Flow

### 5.0 Client state (Jotai store)

Frontend client state is managed with **Jotai** (`lib/store/`). The graph is
mounted by `StoreProvider` in the root layout; atoms live in
`lib/store/atoms/` grouped by domain (`user`, `forms`, `ingest`,
`attainments`, `governance`, `plan`, `cqi`, plus `academic` and `car`).

- **Reads** use `useAtomValue(atom)`; **writes** use `useSetAtom(actionAtom)`;
  `useAtom` is only used when a component genuinely needs both.
- **`lib/store/async-atom.ts`** provides `atomWithAsyncData(initial, fetcher)`
  (auto-fetch on first subscription, `unwrap`-based sync fallback, write-only
  `refreshAtom`) and `atomWithMockData(seed)` for a dataset whose endpoint does
  not exist yet. Every such atom today is seeded with `[]`, so its chart
  renders an empty state — swapping to real data is a one-line change.
- **Chart payload types** live in `components/charts/obe-sample-data.ts`: the
  `*Datum` interfaces that mirror `apps/backend/src/v1/*/model.ts`, plus the inbox's
  dev-preview rows (`SAMPLE_*`, rendered only when `DEVELOPMENT=true`). The
  `MOCK_*` datasets were removed — no chart renders fabricated numbers.
- **Submission-scoped chart data:** `GET /rollup/*`, `GET /cqi/*` and
  `GET /plan/assessment-budget|target-setting-matrix` return a submission list,
  so a chart atom resolves the newest submission with `fetchLatestPayload`
  (`lib/store/latest-payload.ts`) and maps that payload into the datum rows
  beside the atom. Empty list → `[]` → empty chart state.
- **DB-backed:** `formSubmissionsDataAtom` fetches `GET /forms?scope=visible`
  (cookie auth, browser-only — never during SSR) — the backend's
  **chain-entitled** scope: the session user's own submissions plus every form
  whose approval or filing route contains their role. So faculty sees only its own rows,
  a chair/dean/aqau also sees what the roles at or below theirs prepared (only
  the forms that reach their step), and vpaa/system_admin see everything —
  two accounts of the same role share exactly what that role may act on, and
  nothing another user did that never passes through them.
  `formStatusCountsAtom`, `approvalFlowDataAtom` and `uploadStatusesDataAtom`
  derive their distributions from the `GET /forms` / `GET /ingest/history`
  fetches and hold `[]` while loading or when the role-gated route 403s;
  `mySubmissionsDataAtom` / `pendingApprovalsDataAtom` /
  `allSubmissionsDataAtom` fetch `GET /forms?scope=mine|pending|all` for the
  inboxes (institution-wide stays `scope=all`, archive roles only); the
  `mine` inbox then filters out approval-free (Setup/Record-tagged) rows
  client-side via `formNeedsApproval` — `/approvals` and `/all-submissions`
  stay unfiltered.
  `userAtom` is seeded from the server-resolved session via
  `SessionInitializer` in `app/(app)/layout.tsx`.
- **Ingest state** (`atoms/ingest.ts`) holds upload/polling/result state as
  atoms + action atoms; `ClassRecordUpload` polls and writes results into them
  so any consumer can react to a completed import. The lifecycle is
  `uploading → processing → review (preview held, nothing saved) → saving →
  completed | failed`, with `resetIngestAtom` clearing the pre-save states.
- **Form drafts** (`atoms/car.ts`) hold the in-progress CAR payload
  (`carPayloadAtom` + dirty/reset atoms); other forms keep drafts locally.
- **Mutations stay server-side**: Server Actions (`server/actions/`) remain the
  only path for authenticated writes; Jotai mirrors the resulting state on the
  next navigation (e.g. `userAtom` re-seeded after a role change).

### 5.1 Form submission

```
User edits form ──> controlled component state / Jotai draft atom
   ──> server/actions/<domain>.ts (Server Action, "use server")
        ── actionApi (server/api-client.ts) ──POST api/v1/<plugin>/*──> backend
           (e.g. /car/generate, /rollup/*/generate, /cqi/*/generate,
            /plan/*/init + /plan/:id, /check/:slug/init + PUT /check/:slug/:id)
        ──< server-validated + computed fields (attainment %, status) <──
        ──> returns ActionResult ({ ok, data } | { ok, error })
   ──> rendered through the shared layout registry

Generic catalog forms use `POST /forms/init` to initialize (or re-open) a draft
by stable code, then `PUT /forms/:id` to save its `formData`; both calls live in
`server/actions/forms.ts`.
```

Workflow state changes are a separate path — `server/actions/forms.ts` posts to
`/forms/:id/submit`, `/forms/:id/approve/:role`, `/forms/:id/return`,
`/forms/:id/archive`, fired from the inline filed form view on the owning form
route (`?submission=<id>`) — plus the inline Archive action on the
`/all-submissions` inbox rows (approved forms, `ARCHIVE_ROLES` only). The
backend derives the approval chain
from the form's stable code (`apps/backend/lib/forms/approval-routes.ts`) and
enforces ownership + role match; the client never sends steps or RBAC
decisions.

### 5.2 Class-record import (clo_raw_data)

```
CSV/TSV/XLS/XLSX ──> /forms/clo-raw-data (ClassRecordUpload, client validation)
   ──> backend ingest POST /upload (UploadRecord "queued") ──> python-server
        (pure-compute ETL: AUN-OBE v2 template extraction)
   ──> GET /upload/:jobId/status ──> "ready" + preview (nothing persisted yet)
   ──> review panel ──> Save (POST /upload/:jobId/save → persistence)
                    └─> Re-upload (POST /upload/:jobId/discard → "discarded")
```

The frontend calls the **backend only**; the backend forwards to the python-server ETL. Do not call python-server from the browser. The ETL result is held for review (`ingestPreviewAtom`, status `review`/`saving`) — only **Save** writes `Student`/`CloAttainment`/`AtRiskFlag` rows; **Re-upload** (or resetting the file / changing section mid-review) discards the job best-effort so the history row never stays `queued`.

### 5.3 Rollups & dashboards

```
course_assessment_report ──> clo_attainment_summary ──> plo_attainment_summary ──> cohort_tracking
        ──> role scoped dashboards (KPI cards / charts)
```

Chart/table data comes from backend rollup endpoints (`server/actions/rollup.ts`); dashboards still render sample charts for the atoms that aren't wired yet (see §7).

## 6. Component Inventory (current)

- `components/layout/` — `app-shell`, `app-sidebar`, `site-header`, `nav-workspace` (registry-driven SidebarNav), `nav-secondary`, `nav-user`.
- `components/auth/` — `login-form`, `register-form`, `google-sign-in-button`, `sign-out-button`, `select-role` (optional `roles` override so the admin edit screen can show every role), `onboarding-form`, `role-requests-panel`, `page-notice`.
- `components/admin/` — the system-admin dashboard panels: `programs-departments-panel` (add/edit/delete departments and programs; deletes are blocked server-side — **409** — when a record is in use) and `users-table` (add/edit/delete accounts; edit covers name/email/role/scope + the active flag, and delete is a hard delete that preserves the audit trail with a null user). Both go through `server/actions/academic.ts` / `server/actions/auth.ts`, `requireRole`-gated to `manageReferenceData` / `manageUsers`.
- `components/dashboard/` — `role-dashboard-shell` (`DashboardShell`, `StatCard`, `PendingSection`), `role-checklist` (the **"What you need to do"** card rendered at the top of every duty-bearing dashboard: the role's `ROLE_DUTIES` steps with live states resolved by `lib/duty-status.ts` from `mySubmissionsStateAtom` / `pendingApprovalsStateAtom` — `Done` / `Draft · n` / `In progress · n` / `Waiting on you · n` / `All clear` / `Not started`, `…` while loading, `—` on error, and `Open` for destination steps; subscribes to only the dataset the role's steps need via a `skipState` atom, and renders nothing for roles without duties), `ai-suggestions-drawer` (fetches the latest persisted AI recommendation via `server/actions/ai.ts` on first open; role-gated generate/regenerate, Markdown rendered with the `typeset` classes — no markdown library; the **"Key gaps"** and **"Pedagogical context"** tables are computed data rendered from `worstPerformingClos` / `alignmentContext`, the latter capped at 50 visible rows with an explicit "showing N of M" note), plus the per-role dashboards under `app/(app)/dashboard/`.
- `components/forms/` — `form-document`, `form-identity`, `form-layout`, `form-layout-editor`, `form-workflow`, `submission-status-card`, `form-placeholder`, `generic-manual-form`, `class-record-upload`, `upload-history-table`, `clo-plo-map-panel`, `curriculum-coverage-grid`, `cohort-tracking-grid`, and the bespoke computed screens (`car-form`, summary/cohort/CQI forms, `apar-form`, `curriculum-map-form`, `assessment-calendar-form`, and CHECK/Periodic forms). One `lib/forms/layouts/` registry defines all 41 canonical forms; CAR uses the shared seven-part editor and persists saved Part 4 interventions/report date.
- `components/inbox/` — `submission-inbox` (shared by `/submissions`, `/approvals` and `/all-submissions` — the last with a status filter defaulting to **approved** and a per-row Archive action behind a permanence confirm dialog; dev-preview sample rows; each row's "Open" goes to its owning form route with `?submission=<id>`).
- `components/audit/` — `audit-waterfall` (role-hierarchy cascade: VPAA → system_admin → AQAU → Dean → Program Chair → Faculty, tier visibility from the server's `viewer.scope`), `audit-log-grid` (per-tier cohort-tracking-style DataGrid: grouped Filters, sort, pageSize-10 pagination, raw-`details` dialog, `forms` record ids deep-link to the owning form route with `?submission=<id>`).
- `components/submissions/` — `submission-evidence` and `submission-justification` remain available for legacy non-xref filed instruments. Canonical manual forms do not mix these panels into the reference document.
- `components/outcomes/` — `plo-management-panel` (PLO proposals + approval — chair proposes, dean approves; role-conditional actions), `clo-plo-matrix-panel` (CLO × PLO connection matrix with inline create/edit/delete), `plo-management-nav` (segmented sub-nav between the two `/plo-management` views).
- `components/charts/` — `attainment-charts`, `cqi-charts`, `governance-charts`, `ingest-charts`, `plan-charts`, `chart-card`, `pie-donut-layout`, `obe-sample-data`.
- `components/evilcharts/` — ECharts wrappers (`ECharts*Chart`), the preferred chart engine.
- `components/reui/` — `frame`, `badge`, `filters`, `data-grid/*` (TanStack Table grids).
- `components/branding/` — `obelisk-logo`, `icons`; `components/upload/file-upload`; `components/theme.tsx` (`Theme` provider, mounted in `app/layout.tsx`); `components/examples/` (scratch/template screens).
- `components/ui/` — shadcn primitives plus `status`, `toast`, `drawer`, `field`, `form-select`, `program-select`, `term-select`, `class-section-select`, `attachment`, `spinner`, `button-group`, `input-group`, `kbd`, …
- `hooks/use-mobile.ts` for responsive behavior.

Removed: old demo `nav-main`, `nav-documents`, `section-cards`, `chart-area-interactive`, `data-table`, top-level `login-form`/`app-shell`/`app-sidebar` (all moved or replaced).

## 7. Current State & Next Work

Done: auth-gated app shell, API client layer, role-scoped routing, adaptive dashboards, all 41 canonical manual forms with routed edit/filed views from one layout registry, strict cross-reference filed documents with compact inline approval headers on each form route (`?submission=<id>`), separated Forms / Tools / Supporting Records navigation, role-split PLO management (chair proposes, dean approves), CLO↔PLO connection panel, class-record upload with ETL polling, dashboard chart atoms wired to the endpoints that exist (`/rollup/*`, `/cqi/*`, `/plan/*`, `/forms`, `/ingest/history`, `/audit/logs`) with empty states where nothing is submitted.

Remaining, in rough priority:

1. Close remaining source-data hydration and rollup edge cases in bespoke forms (count-backed columns with no canonical endpoint, nested computed snapshots, and unsupported specialized tables).
2. Populate stat cards on the 6 role dashboards (they still read no data source).
3. Chart datasets blocked on missing backend routes — each atom carries a `TODO(...)` naming it: per-CLO direct/indirect averages and score bands (rollup), `AtRiskFlag.reason`, `AiRecommendation` list, graduation clusters (`/archives` content), `ReportExport`, `FormType` catalog, platform user/role counts, `ComputationRun` per term, `PloToPeoMap`, `AssessmentItem.type`, `Student.yearLevel`, assessment-calendar month load, and actual spend / current attainment on the budget & target charts.
4. Archives content — pages exist but render placeholder data until the backend `archival-service` compiles clusters (after PEO attainment capture).
5. Export / print (PDF / Excel / Word) on form screens.
6. Adopt shared client-side Zod schemas (or a monorepo package) so client validation mirrors `apps/backend/*/model.ts`.
7. Async upload UX for large class-record files (progress, retry, error states); archive detail-artifact streaming.

## 8. Open Questions

- Shared Zod schemas between frontend/backend (monorepo package) vs. duplicated — currently no client schemas at all for OBE forms; decide before adding client-side validation.
- PDF/export rendering of completed forms (`ReportExport`) — decide client-side print sheet vs. backend-rendered artifact.
- Archive detail-artifact streaming (object-storage URL) vs. backend-proxied download for the `archives/[clusterId]` viewer.
- Backend is the session source of truth; when `/auth/me` handles token-silent refresh, mirror that in `lib/api-client.ts`.
- `INSTITUTION_NAV` links to `/people` (Faculty Directory) but no such route exists yet — build or remove.
