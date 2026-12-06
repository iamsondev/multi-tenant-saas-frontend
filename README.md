# Multi-Tenant SaaS Frontend

Lightweight Next.js (App Router) front-end for the Multi-Tenant SaaS Core back-end, built for the Softlligence Technologies Back-End Developer technical assessment.

## 1. Live links

| Resource | URL |
|---|---|
| Live frontend URL | https://multi-tenant-saas-frontend-one.vercel.app |
| Live backend API URL | https://multi-tenant-saas-backend-26s6.onrender.com |
| Swagger docs URL | https://multi-tenant-saas-backend-26s6.onrender.com/api/docs |
| Backend repository URL | https://github.com/iamsondev/multi-tenant-saas-backend |

## 2. Features

- **Super Admin plan and feature toggles:** Create, edit, and delete subscription plans, and toggle individual features (`projects`, `tasks`, `analytics`, `export`) per plan.
- **Tenant management and tenant switching:** Create tenants (with an optional first admin), edit names, change plans, activate/deactivate tenants, and switch into any active tenant ("Enter tenant").
- **Tenant login:** Sign in with email, password, and optional tenant slug (omitted for platform Super Admin).
- **Tenant-scoped operations:** Full CRUD for Projects, Tasks (with inline status updates and filters), and Users (with role and active-status management).
- **Feature-gated menus and pages:** Sidebar items and page guards dynamically hide or block features not included in the tenant's plan.
- **CSV export:** Client-side CSV download for projects when the `export` feature is enabled.
- **Role-based UI:** Enforces read-only mode for Super Admin on projects/tasks, hides project deletion from `TENANT_USER`, and avoids calling `/api/users` as `TENANT_USER`.

## 3. Tech stack

From `package.json`:

- **Framework:** Next.js `16.5.0` (App Router, client components)
- **UI library:** React `19.3.1`
- **Language:** TypeScript `^5` (strict mode)
- **Styling:** Tailwind CSS `4.3.3`
- **Data fetching:** Native `fetch` through a single API client (`src/lib/api.ts`)
- **State management:** React Context (`src/context/AuthProvider.tsx`) and local component state

No external UI component libraries, form libraries, or state management libraries are used so the codebase stays small, transparent, and easy to explain.

## 4. How the UI uses the back-end

- **API client (`src/lib/api.ts`):**
  - Reads the base URL from `NEXT_PUBLIC_API_URL`.
  - Attaches `Authorization: Bearer <token>` from `localStorage`.
  - Attaches `X-Tenant-ID` **only** when a Super Admin has selected an acting tenant **and** the request path starts with `/api/users`, `/api/projects`, or `/api/tasks`.
  - Clears the token and invokes the registered unauthorized handler on `401` (except on `/api/auth/login`).
  - Fires an `onSlow` callback after 4 seconds so the login page can display a "Waking up the server" notice on sleeping free hosts.
  - Downloads CSV exports via `downloadFile()` using a client-generated filename (`projects-<tenant-slug>.csv`) because `Content-Disposition` is not exposed via CORS.
- **Auth context (`src/context/AuthProvider.tsx`):**
  - Stores `token`, `me` (from `GET /api/me`), `loading`, and `actingTenant`.
  - Computes `effectiveFeatures`: for tenant users, this comes from `me.features`; for a Super Admin acting inside a tenant, it comes from `GET /api/admin/tenants/:id` (`plan.enabledFeatures`); for a Super Admin with no tenant selected, it is `[]`.
- **Feature gating in the UI:**
  - `src/lib/nav.ts` filters sidebar links by role, tenant context, and `effectiveFeatures`.
  - `src/components/PageGuard.tsx` blocks access to guarded pages when a role or feature is missing. This is **UX only**; the back-end enforces all permissions and feature flags on every request.
- **Role handling:**
  - `SUPER_ADMIN` is read-only on `/projects` and `/tasks` (create/edit/delete controls are hidden).
  - `TENANT_USER` cannot access `/users` or delete projects.
- **Token storage trade-off:**
  - JWTs are stored in `localStorage` for simplicity across separate origins. This is readable by XSS; an `httpOnly` cookie would be safer in production.

## 5. Folder structure

```text
multi-tenant-saas-frontend/
  src/
    app/
      layout.tsx
      page.tsx
      globals.css
      login/page.tsx
      (app)/
        layout.tsx
        dashboard/page.tsx
        admin/
          plans/page.tsx
          tenants/page.tsx
        projects/page.tsx
        tasks/page.tsx
        analytics/page.tsx
        users/page.tsx
    components/
      Badge.tsx
      ConfirmDialog.tsx
      ErrorMessage.tsx
      Header.tsx
      Modal.tsx
      Notice.tsx
      PageGuard.tsx
      PageHeader.tsx
      Pagination.tsx
      Sidebar.tsx
      Spinner.tsx
      StatusBadge.tsx
      TenantBanner.tsx
      TenantSwitcher.tsx
      Toggle.tsx
    context/
      AuthProvider.tsx
    lib/
      api.ts
      features.ts
      nav.ts
      types.ts
  .env.example
  API_CONTRACT.md
  FRONTEND_CONTEXT.md
  package.json
  README.md
```

## 6. Getting started

### Prerequisites

- Node.js LTS
- Running or deployed `multi-tenant-saas-backend` instance with `CORS_ORIGINS` including `http://localhost:5000`

### Setup

```bash
git clone https://github.com/iamsondev/multi-tenant-saas-frontend.git
cd multi-tenant-saas-frontend
npm install
cp .env.example .env.local
```

### Environment variables

| Variable | Purpose | Example (`.env.example`) |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Back-end base URL (no trailing slash) | `http://localhost:3000` |

### Scripts (`package.json`)

- `npm run dev` — starts Next.js dev server on port `5000` (`next dev -p 5000`)
- `npm run build` — builds the production bundle (`next build`)
- `npm run start` — starts the production server (`next start`)
- `npm run lint` — runs ESLint (`eslint`)

## 7. Test credentials

| Role | Email | Tenant slug | Plan | Password |
|---|---|---|---|---|
| `SUPER_ADMIN` | `superadmin@platform.test` | *(none)* | *(platform)* | `<<FILL: Super Admin password>>` |
| `TENANT_ADMIN` | `admin@acme.test` | `acme` | Basic (`projects`, `tasks`) | `<<FILL: Acme Admin password>>` |
| `TENANT_USER` | `user@acme.test` | `acme` | Basic (`projects`, `tasks`) | `<<FILL: Acme User password>>` |
| `TENANT_ADMIN` | `admin@globex.test` | `globex` | Pro (all features) | `<<FILL: Globex Admin password>>` |
| `TENANT_USER` | `user@globex.test` | `globex` | Pro (all features) | `<<FILL: Globex User password>>` |

## 8. Demo walkthrough

1. Log in as `admin@acme.test` (slug `acme`) and confirm the sidebar shows Projects, Tasks, and Users, but **not** Analytics.
2. Log out and log in as `superadmin@platform.test` (leave tenant slug empty).
3. Open **Plans** (`/admin/plans`) and toggle **Analytics** ON for the **Basic** plan.
4. Log back in as `admin@acme.test` (or reload) and confirm **Analytics** now appears in the sidebar and loads `/api/projects/stats`.
5. Log in as `superadmin@platform.test`, open **Tenants** (`/admin/tenants`), and click **Enter tenant** on Acme Corp to inspect its workspace in read-only mode.
6. Switch to `globex` (Pro plan) or log in as `admin@globex.test`, compare `/projects` to verify tenant data isolation, and click **Export CSV** to download `projects-globex.csv`.

## 9. Deployment

1. Push this repository to GitHub.
2. Import the repository in **Vercel** with the **Next.js** framework preset.
3. Add `NEXT_PUBLIC_API_URL` in Vercel Environment Variables pointing to your deployed back-end URL (no trailing slash) and deploy.
4. Add your Vercel URL (no trailing slash) to the back-end's `CORS_ORIGINS` environment variable and redeploy/restart the back-end.
5. Note: if the back-end runs on a free host that sleeps, the first request may take up to a minute; the login page displays a "Waking up the server" message after 4 seconds.

## 10. Known limitations and possible improvements

- **Token storage:** JWTs are stored in `localStorage` rather than `httpOnly` cookies.
- **No automated UI tests:** Verification is manual.
- **URL state:** Only the `projectId` filter on `/tasks` is synced to the URL; pagination and other filters live in component state.
- **No refresh tokens:** Expired sessions (`401`) log the user out and redirect to `/login`.
- **No live plan polling:** Tenant users must reload the page to see sidebar changes after a Super Admin toggles plan features.
- **Basic accessibility:** Standard semantic HTML, labels, and focus styles are used, but full screen-reader/keyboard audits have not been performed.
