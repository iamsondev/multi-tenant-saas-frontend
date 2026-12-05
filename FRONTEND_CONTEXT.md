# FRONTEND_CONTEXT.md

> Read this file fully before every task and follow it. It is the single source of truth for this front-end.

---

## 1. Project identity

- **Name:** multi-tenant-saas-frontend
- **Purpose:** Lightweight front-end for the Multi-Tenant SaaS Core back-end, built for the Softlligence Technologies Back-End Developer technical assessment.
- **Important:** the candidate must explain the code in a live interview, so keep it SIMPLE, readable, and well commented. This is a back-end role: the UI only needs to demonstrate the back-end clearly. No fancy design, no heavy libraries.
- **Back-end:** a separate repo, already deployed. Interactive API docs are at `<API_URL>/api/docs`. Do not change the back-end.

## 2. What the brief requires of the front-end

"A simple, functional frontend UI demonstrating Super Admin plan/feature toggles, tenant login/switching, and tenant-scoped operations."
Feature access must be controlled in the UI too: menus/pages for disabled features must not be available to a tenant.

## 3. Tech stack (fixed)

- Next.js (App Router) + TypeScript (strict), React.
- Styling: Tailwind CSS only (as created by create-next-app). No component libraries.
- Data fetching: native `fetch` through ONE small API client. No axios, no React Query, no Redux, no form libraries.
- State: React Context for auth. Local component state otherwise.
- All pages are client components (`"use client"`); there is no server-side auth. Keep it simple.
- Do NOT add any dependency without asking first.

## 4. Agent behavior rules (MOST IMPORTANT)

1. **Do NOT run any terminal command.** No installs, no dev server, no builds. The candidate runs everything manually. Only create/edit files.
2. Do only the task in the current prompt, one step at a time. Do not add features beyond this brief.
3. Do not modify files outside the stated scope.
4. Simple readable code, comments explain WHY, small components, one responsibility per file.
5. No secrets in code. The API URL comes from `NEXT_PUBLIC_API_URL`.
6. Do not claim the code was run, tested, or works. You cannot run it.
7. No `any`. Use explicit types for API responses (put them in `src/lib/types.ts`).
8. At the end of every task output: (a) files created/changed, (b) exact commands I must run manually, in order, (c) anything you were unsure about or deviated from.

## 5. Environment

| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Back-end base URL, no trailing slash. Local: `http://localhost:3000`. Production: the deployed back-end URL. |

Local front-end dev server runs on **port 5000** (the back-end uses 3000). Script: `next dev -p 5000`.
Provide `.env.example` with a placeholder. `.env.local` must be git-ignored.

## 6. Back-end API contract (the only API you may call)

Base URL: `NEXT_PUBLIC_API_URL`. All paths start with `/api`. JSON in and out.
Success: `{ "success": true, "data": ..., "meta"?: { page, limit, total } }`
Error: `{ "success": false, "error": { "code": string, "message": string, "details": unknown } }`
Auth: `Authorization: Bearer <token>`. Super Admin acts inside a tenant by sending header `X-Tenant-ID: <tenantId>` on tenant routes.

| Method and path | Roles | Feature | Notes |
|---|---|---|---|
| `POST /api/auth/login` | public | - | body `{ email, password, tenantSlug? }`. Returns `{ token, user, tenant }`. Super Admin omits tenantSlug. |
| `GET /api/me` | any | - | returns `{ user, tenant, plan, features: string[] }` (features = enabled keys) |
| `GET /api/admin/plans` | SUPER_ADMIN | - | plans with `features: [{ key, name, enabled }]` and `tenantCount` |
| `POST /api/admin/plans` | SUPER_ADMIN | - | `{ name, priceCents, features? }` |
| `PATCH /api/admin/plans/:id` | SUPER_ADMIN | - | `{ name?, priceCents? }` |
| `DELETE /api/admin/plans/:id` | SUPER_ADMIN | - | 409 PLAN_IN_USE if tenants use it |
| `GET /api/admin/features` | SUPER_ADMIN | - | all features |
| `PUT /api/admin/plans/:id/features` | SUPER_ADMIN | - | body is an ARRAY `[{ featureKey, enabled }]` |
| `GET /api/admin/tenants` | SUPER_ADMIN | - | query page, limit, search, isActive |
| `POST /api/admin/tenants` | SUPER_ADMIN | - | `{ name, slug, planId, admin?: { name, email, password } }` |
| `PATCH /api/admin/tenants/:id` | SUPER_ADMIN | - | `{ name?, planId?, isActive? }` |
| `GET, POST /api/users` | TENANT_ADMIN, SUPER_ADMIN (+X-Tenant-ID) | - | POST `{ name, email, password, role: "TENANT_ADMIN"|"TENANT_USER" }` |
| `PATCH, DELETE /api/users/:id` | same | - | |
| `GET /api/projects` | all | projects | query page, limit, search |
| `POST /api/projects` | TENANT_ADMIN, TENANT_USER | projects | `{ name, description? }` |
| `PATCH /api/projects/:id` | TENANT_ADMIN, TENANT_USER | projects | |
| `DELETE /api/projects/:id` | TENANT_ADMIN | projects | |
| `GET /api/projects/stats` | all | analytics | `{ totalProjects, totalTasks, tasksByStatus }` |
| `GET /api/projects/export` | all | export | returns a CSV file |
| `GET /api/tasks` | all | tasks | query page, limit, projectId, status, assigneeId |
| `POST /api/tasks` | TENANT_ADMIN, TENANT_USER | tasks | `{ projectId, title, status?, assigneeId? }` |
| `PATCH /api/tasks/:id` | TENANT_ADMIN, TENANT_USER | tasks | `{ title?, status?, assigneeId? }` |
| `DELETE /api/tasks/:id` | TENANT_ADMIN, TENANT_USER | tasks | |

Roles: `SUPER_ADMIN`, `TENANT_ADMIN`, `TENANT_USER`. Task status: `TODO`, `IN_PROGRESS`, `DONE`.
Super Admin is READ-ONLY on projects and tasks (write routes return 403 for them). Hide create/edit/delete buttons for Super Admin on those pages.
Practical UI consequences of the contract:
- `GET /api/users` is allowed only for TENANT_ADMIN and SUPER_ADMIN. A TENANT_USER cannot load the user list, so on the Tasks page show the assignee dropdown ONLY to admins (and Super Admin), and for TENANT_USER just display the assignee name read-only from the task data. Never call `/api/users` as a TENANT_USER.
- List endpoints cap `limit` at 100. For dropdowns (projects in the task form, users for assignees) request `limit=100`.
- On the Users page, disable changing role/active status for the logged-in user's own row (the back-end rejects it).
- Login is rate limited (10 attempts per 15 minutes): handle 429 `TOO_MANY_REQUESTS` with a clear message.

Error codes the UI should handle: `UNAUTHORIZED` (401, log out), `TOO_MANY_REQUESTS` (429), `FEATURE_DISABLED` (403), `FORBIDDEN` (403), `TENANT_INACTIVE` (403), `TENANT_REQUIRED` (400, Super Admin has not chosen a tenant), `VALIDATION_ERROR` (400, show details), `CONFLICT` (409), `NOT_FOUND` (404).
IMPORTANT: the file `API_CONTRACT.md` in this project's root was generated from the REAL back-end code and is the AUTHORITATIVE source for request and response shapes. If it differs from the table above, follow `API_CONTRACT.md`. If something is missing or unclear in it, check the back-end Swagger (`<API_URL>/api/docs`), and tell me exactly what was unclear. Key facts confirmed there:
- Paginated lists (`/api/users`, `/api/projects`, `/api/tasks`, `/api/admin/tenants`) return `data` as an ARRAY plus `meta { page, limit, total }`. `/api/admin/plans` and `/api/admin/features` return a plain array (no meta).
- `GET /api/admin/tenants/:id` returns `{ id, name, slug, isActive, createdAt, updatedAt, plan: { id, name, enabledFeatures: string[] }, userCount }`. A Super Admin acting inside a tenant builds the sidebar from `plan.enabledFeatures`. `GET /api/admin/tenants` (list) only has `plan: { id, name }`.
- `GET /api/me` for SUPER_ADMIN returns `tenant: null, plan: null, features: []`.
- `POST /api/admin/tenants` returns `{ tenant, admin | null }`. `PATCH /api/admin/tenants/:id` returns the tenant without `userCount`.
- All DELETE endpoints return `data: { deleted: true }`.
- A task has `project: { id, name }` and `assignee: { id, name } | null` embedded; a project has `taskCount`.
- Extra error codes: `BAD_REQUEST`, `INVALID_PLAN`, `INVALID_ASSIGNEE`, `PLAN_IN_USE`, `USER_INACTIVE`, `TENANT_HEADER_FORBIDDEN`.
- The back-end does NOT expose `Content-Disposition` via CORS, so name the CSV file on the client.

## 7. Architecture decisions (fixed)

- **Auth state:** an `AuthProvider` (React Context) holds `token`, `me` (result of `/api/me`), `loading`, `actingTenant` (Super Admin's chosen tenant, or null). Token is stored in `localStorage` (comment the trade-off: simple, but readable by XSS; an httpOnly cookie would be safer in production). On app start, if a token exists call `/api/me`; on 401 clear everything.
- **API client** (`src/lib/api.ts`): one `apiFetch<T>(path, options)` that adds the base URL, the Bearer token, the `X-Tenant-ID` header when a Super Admin has chosen a tenant AND the path is a tenant-scoped path (`/api/users`, `/api/projects`, `/api/tasks`), parses the JSON envelope, and throws a typed `ApiError { status, code, message, details }`. A 401 triggers logout. A separate helper downloads the CSV export with the same headers and saves it as a file. Name the file on the CLIENT (for example `projects-<tenant slug>.csv`); do NOT rely on reading the Content-Disposition response header, because browsers hide it from cross-origin responses unless the back-end exposes it.
- **Feature gating in the UI:** the sidebar is built from `me.features` and `me.user.role`. Items for disabled features are NOT rendered. Additionally a `FeatureGuard` component wraps gated pages: if the feature is missing it shows a clear "This feature is not included in your plan" message instead of calling the API. The back-end remains the real enforcement; say so in a comment.
- **Super Admin tenant switching:** a tenant switcher (dropdown fed by `GET /api/admin/tenants`) sets `actingTenant`. When set, tenant pages (projects, tasks, users, analytics, export) work against that tenant, and a visible banner shows "Acting inside: <tenant name>". When the switcher is empty and the Super Admin opens a tenant page, show "Select a tenant first". When acting inside a tenant, the Super Admin also needs that tenant's enabled features to build the menu: derive them from `GET /api/admin/tenants/:id` (it returns the plan with its enabled feature keys; check the real response in Swagger).
- **Routing (App Router):**
  - `/login`
  - `/` -> redirects to `/dashboard` or `/login`
  - `/dashboard` (shell with sidebar; home shows `/api/me` summary: user, tenant, plan, enabled features)
  - `/admin/plans` (Super Admin: plans list, feature toggles per plan, create plan)
  - `/admin/tenants` (Super Admin: list, create with first admin, change plan, activate/deactivate, "Enter tenant" button that sets actingTenant)
  - `/projects`, `/tasks`, `/analytics`, `/users` (tenant pages, gated as per the table above)
- **Layout:** a simple responsive shell (sidebar on desktop, collapsible on mobile). Clean, minimal Tailwind. Good empty, loading, and error states on every page. Disable buttons while a request is running.
- **Forms:** plain controlled inputs, simple client-side checks (required fields), and show server validation errors from `error.details`.

## 8. Folder structure

```
multi-tenant-saas-frontend/
  src/
    app/
      layout.tsx, page.tsx, globals.css
      login/page.tsx
      (app)/layout.tsx            (authenticated shell: sidebar, header, tenant banner)
      (app)/dashboard/page.tsx
      (app)/admin/plans/page.tsx
      (app)/admin/tenants/page.tsx
      (app)/projects/page.tsx
      (app)/tasks/page.tsx
      (app)/analytics/page.tsx
      (app)/users/page.tsx
    components/                   (Sidebar, Header, TenantSwitcher, FeatureGuard, RoleGuard, DataTable, Modal, Spinner, ErrorMessage, etc.)
    context/AuthProvider.tsx
    lib/api.ts, types.ts, features.ts
  .env.example
  FRONTEND_CONTEXT.md
  API_CONTRACT.md            (copied from the back-end repo; authoritative API reference)
  README.md
```

## 9. Deployment

- Vercel (framework preset: Next.js). Set `NEXT_PUBLIC_API_URL` to the deployed back-end URL.
- After deploying, the front-end URL must be added to the back-end `CORS_ORIGINS` env variable (no trailing slash) and the back-end redeployed/restarted.
- The back-end free host may sleep: the first request can take up to a minute. Show a friendly "Waking up the server, please wait" message when a request takes longer than a few seconds (login page especially).

## 10. Demo flow this UI must make easy (for the interview)

1. Log in as Super Admin (no tenant slug) -> `/admin/plans` -> toggle `analytics` on the Basic plan -> immediately visible effect for Basic tenants.
2. Log in as an Acme admin (tenant slug `acme`, Basic plan): sidebar shows only Projects, Tasks, Users; no Analytics/Export.
3. Log in as a Globex admin (Pro plan): sidebar also shows Analytics and Export.
4. Super Admin -> `/admin/tenants` -> "Enter tenant" -> acts inside Acme, read-only on projects/tasks.
5. Create projects and tasks as a tenant user; each tenant sees only its own data.

## 11. Progress checklist (update after each step)

- [ ] Project created (create-next-app), scripts, `.env.example`
- [ ] Types, API client, AuthProvider
- [ ] Login page
- [ ] App shell (sidebar, header, guards, tenant banner)
- [ ] Dashboard home
- [ ] Super Admin: plans and feature toggles
- [ ] Super Admin: tenants and tenant switching
- [ ] Projects page
- [ ] Tasks page
- [ ] Analytics page + CSV export
- [ ] Users page
- [ ] README (setup, env, deployment, test accounts placeholders)
- [ ] Pushed to GitHub, deployed on Vercel, CORS updated on the back-end
- [ ] Verified the demo flow on the live site