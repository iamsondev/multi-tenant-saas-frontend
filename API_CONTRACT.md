# API Contract (`multi-tenant-saas-backend`)

Derived directly from `src/app.ts`, `src/middleware/*`, `src/modules/**/*`, and `prisma/seed.ts`.

---

## 1. Global Conventions

### Response Envelope
- **Success:**
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 42 }
  }
  ```
  (`meta` is included only on paginated list endpoints.)
- **Error (from `src/middleware/errorHandler.ts`):**
  ```json
  {
    "success": false,
    "error": {
      "code": "ERROR_CODE",
      "message": "Human readable message",
      "details": null
    }
  }
  ```
  - In `development`, `500 INTERNAL_ERROR` includes `{ "stack": "..." }` in `details` and `err.message`.
  - In `production`, `500 INTERNAL_ERROR` returns `"Internal server error"` and `details: null`.

### Error Codes Produced by `errorHandler.ts` & `AppError`
| HTTP Status | `error.code` | Trigger |
|---|---|---|
| `400` | `BAD_REQUEST` | `AppError.badRequest(...)`, malformed JSON body |
| `400` | `VALIDATION_ERROR` | `ZodError` (with `details: [{ path, message }]`), unknown/duplicate `featureKey` |
| `400` | `TENANT_REQUIRED` | `SUPER_ADMIN` missing `X-Tenant-ID` header on tenant-scoped route |
| `400` | `INVALID_PLAN` | Non-existent `planId` on tenant create/update |
| `400` | `INVALID_ASSIGNEE` | `assigneeId` is not an active user of the current tenant |
| `401` | `UNAUTHORIZED` | Missing/invalid/expired Bearer JWT, user not found/inactive, token `tenantId` mismatch, invalid login credentials |
| `403` | `FORBIDDEN` | `requireRole` failure |
| `403` | `USER_INACTIVE` | Inactive user on login |
| `403` | `TENANT_INACTIVE` | Inactive tenant on login, `/api/me`, or `resolveTenant` |
| `403` | `TENANT_HEADER_FORBIDDEN` | Non-`SUPER_ADMIN` sending `X-Tenant-ID` header |
| `403` | `TENANT_REQUIRED` | Non-`SUPER_ADMIN` user with `tenantId = null` |
| `403` | `FEATURE_DISABLED` | Plan does not have required feature enabled |
| `404` | `NOT_FOUND` | Unknown route (`notFound.ts`), Prisma `P2025`, or record not found / belongs to another tenant |
| `409` | `CONFLICT` | Prisma `P2002` / `P2003`, duplicate plan/slug/email, self-role/isActive change, self-delete, user owns projects |
| `409` | `PLAN_IN_USE` | `DELETE /api/admin/plans/:id` when `tenantCount > 0` |
| `429` | `TOO_MANY_REQUESTS` | Login rate limiter exceeded (`10` requests / `15` min per IP, skipped in `test`) |
| `500` | `INTERNAL_ERROR` | Unhandled errors or `requireFeature` called without `resolveTenant` |

### CORS Configuration (`src/app.ts`)
- **Allowed Origins:** `env.corsOrigins` (parsed from `CORS_ORIGINS` comma-separated env var). Requests with no `Origin` header (e.g., Postman, curl) are allowed.
- **Allowed Headers:** `Authorization`, `Content-Type`, `X-Tenant-ID`.
- **Exposed Headers:** `exposedHeaders` is **not** configured in `cors(...)`, so `Content-Disposition` is **not** explicitly exposed to browser JavaScript on `GET /api/projects/export`.

---

## 2. Health & Docs

### `GET /api/health`
- **Middleware:** None (public)
- **Success (`200`):**
  ```json
  { "success": true, "data": { "status": "ok", "uptime": 12.345 } }
  ```

### `GET /api/docs` & `GET /api/docs.json`
- **Middleware:** `helmet({ contentSecurityPolicy: false })` (public)
- **Success (`200`):** Swagger UI HTML (`/api/docs`) or raw OpenAPI 3.0.3 JSON (`/api/docs.json`).

---

## 3. Authentication (`/api/auth/login`, `/api/me`)

### `POST /api/auth/login`
- **Middleware:** `loginRateLimiter` (10 req / 15 min per IP; skipped if `NODE_ENV === "test"`) -> `validate({ body: loginSchema })`
- **Body (`loginSchema`):**
  - `email`: `string` (required, trimmed, lowercased, valid email)
  - `password`: `string` (required, min 1, max 128)
  - `tenantSlug`: `string` (optional, trimmed, lowercased, min 1). Required for tenant users; omit for `SUPER_ADMIN`.
- **JWT Payload Signed:** `{ sub: user.id, role: user.role, tenantId: user.tenantId }`, signed with `JWT_SECRET`, expires in `JWT_EXPIRES_IN` (default `"1d"`).
- **Success (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "token": "eyJhbG...",
      "user": {
        "id": "uuid",
        "name": "Acme Admin",
        "email": "admin@acme.test",
        "role": "TENANT_ADMIN",
        "tenantId": "uuid"
      },
      "tenant": {
        "id": "uuid",
        "name": "Acme Corp",
        "slug": "acme"
      }
    }
  }
  ```
  (`tenant` is `null` for `SUPER_ADMIN`.)
- **Errors:** `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` (`"Invalid credentials"`), `403 USER_INACTIVE`, `403 TENANT_INACTIVE`, `429 TOO_MANY_REQUESTS`.

### `GET /api/me`
- **Middleware:** `authenticate` (reads `Authorization: Bearer <token>`, reloads user from DB, verifies `isActive` and `user.tenantId === payload.tenantId`).
- **Success (`200`) for `TENANT_ADMIN` / `TENANT_USER`:**
  ```json
  {
    "success": true,
    "data": {
      "user": { "id": "uuid", "name": "Acme Admin", "email": "admin@acme.test", "role": "TENANT_ADMIN" },
      "tenant": { "id": "uuid", "name": "Acme Corp", "slug": "acme", "isActive": true },
      "plan": { "id": "uuid", "name": "Basic" },
      "features": ["projects", "tasks"]
    }
  }
  ```
- **Success (`200`) for `SUPER_ADMIN`:**
  ```json
  {
    "success": true,
    "data": {
      "user": { "id": "uuid", "name": "Platform Super Admin", "email": "superadmin@platform.test", "role": "SUPER_ADMIN" },
      "tenant": null,
      "plan": null,
      "features": []
    }
  }
  ```
- **Errors:** `401 UNAUTHORIZED`, `403 TENANT_INACTIVE`.

---

## 4. Super Admin (`/api/admin/*`)

All routes under `/api/admin` share: `authenticate` -> `requireRole(Role.SUPER_ADMIN)`.

### `GET /api/admin/plans`
- **Success (`200`):** Array of `{ id, name, priceCents, tenantCount, features: [{ key, name, enabled }] }` ordered by `priceCents asc`.

### `POST /api/admin/plans`
- **Body:** `{ name: string (1-60, trimmed), priceCents: int (>= 0), features?: [{ featureKey: string, enabled: boolean }] }`
- **Success (`201`):** Created plan with all features (unspecified features default to `enabled: false`).
- **Errors:** `400 VALIDATION_ERROR` (unknown `featureKey`), `409 CONFLICT` (duplicate `name`).

### `GET /api/admin/plans/:id`
- **Params:** `id` (non-empty string)
- **Success (`200`):** Plan object with `features`.
- **Errors:** `404 NOT_FOUND`.

### `PATCH /api/admin/plans/:id`
- **Params:** `id`
- **Body:** `{ name?: string (1-60), priceCents?: int (>= 0) }` (at least one required)
- **Success (`200`):** Updated plan object.
- **Errors:** `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT`.

### `DELETE /api/admin/plans/:id`
- **Params:** `id`
- **Success (`200`):** `{ "success": true, "data": { "deleted": true } }` (also invalidates `featureCache` for `id`).
- **Errors:** `404 NOT_FOUND`, `409 PLAN_IN_USE` (if `tenantCount > 0`).

### `PUT /api/admin/plans/:id/features`
- **Params:** `id`
- **Body:** Non-empty array of `{ featureKey: string, enabled: boolean }` (no duplicate `featureKey`s).
- **Behavior:** Upserts `PlanFeature` rows in a transaction, then calls `invalidatePlan(id)` after commit.
- **Success (`200`):** Updated plan object with all features.
- **Errors:** `400 VALIDATION_ERROR`, `404 NOT_FOUND`.

### `GET /api/admin/features`
- **Success (`200`):** Array of `{ id, key, name }` ordered by `key asc`.

### `GET /api/admin/tenants`
- **Query:** `page` (int >= 1, default `1`), `limit` (int 1-100, default `20`), `search?` (string), `isActive?` (`"true" | "false"`).
- **Success (`200`):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "uuid",
        "name": "Acme Corp",
        "slug": "acme",
        "isActive": true,
        "createdAt": "2026-12-05T00:00:00.000Z",
        "plan": { "id": "uuid", "name": "Basic" },
        "userCount": 2
      }
    ],
    "meta": { "page": 1, "limit": 20, "total": 2 }
  }
  ```
  *(Note: `GET /api/admin/tenants` includes `plan: { id, name }`, NOT `enabledFeatures`.)*

### `POST /api/admin/tenants`
- **Body:** `{ name: string (1-80), slug: string (3-40, lowercase alphanumeric + hyphens, no leading/trailing hyphen), planId: string, admin?: { name: string (1-80), email: string, password: string (8-128) } }`
- **Success (`201`):** `{ tenant: { id, name, slug, isActive, createdAt, plan: { id, name } }, admin: { id, name, email, role } | null }`.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_PLAN`, `409 CONFLICT` (duplicate `slug`).

### `GET /api/admin/tenants/:id`
- **Params:** `id`
- **Success (`200`):** `{ id, name, slug, isActive, createdAt, updatedAt, plan: { id, name, enabledFeatures: string[] }, userCount }`.
- **Errors:** `404 NOT_FOUND`.

### `PATCH /api/admin/tenants/:id`
- **Params:** `id`
- **Body:** `{ name?: string (1-80), planId?: string, isActive?: boolean }` (at least one required). Invalidates `featureCache` for both old and new `planId` if `planId` changes.
- **Success (`200`):** `{ id, name, slug, isActive, createdAt, updatedAt, plan: { id, name } }`.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_PLAN`, `404 NOT_FOUND`.

---

## 5. Users (`/api/users`)

Middleware on all routes: `authenticate` -> `resolveTenant` -> `requireRole(TENANT_ADMIN, SUPER_ADMIN)`.
`SUPER_ADMIN` must pass `X-Tenant-ID` header; other roles sending it get `403 TENANT_HEADER_FORBIDDEN`.

### `GET /api/users`
- **Query:** `page` (default `1`), `limit` (default `20`, max `100`), `search?`, `role?` (`SUPER_ADMIN | TENANT_ADMIN | TENANT_USER`), `isActive?` (`"true" | "false"`).
- **Success (`200`):** `{ data: [{ id, name, email, role, isActive, createdAt }], meta }`.

### `POST /api/users`
- **Body:** `{ name: string (1-80), email: string, password: string (8-128), role: "TENANT_ADMIN" | "TENANT_USER" }`
- **Success (`201`):** `{ id, name, email, role, isActive, createdAt }`.
- **Errors:** `400 VALIDATION_ERROR`, `409 CONFLICT` (duplicate email in tenant).

### `PATCH /api/users/:id`
- **Params:** `id`
- **Body:** `{ name?, role?: "TENANT_ADMIN" | "TENANT_USER", isActive?, password? }` (at least one required).
- **Success (`200`):** `{ id, name, email, role, isActive, createdAt }`.
- **Errors:** `400 VALIDATION_ERROR`, `404 NOT_FOUND`, `409 CONFLICT` (cannot change own `role` or `isActive`).

### `DELETE /api/users/:id`
- **Params:** `id`
- **Success (`200`):** `{ "success": true, "data": { "deleted": true } }`.
- **Errors:** `404 NOT_FOUND`, `409 CONFLICT` (cannot delete self, or user owns projects).

---

## 6. Projects (`/api/projects`)

Middleware on all routes: `authenticate` -> `resolveTenant`.

### `GET /api/projects/stats`
- **Middleware:** `requireFeature('analytics')` (all roles allowed).
- **Success (`200`):**
  ```json
  {
    "success": true,
    "data": {
      "totalProjects": 2,
      "totalTasks": 6,
      "tasksByStatus": { "TODO": 2, "IN_PROGRESS": 2, "DONE": 2 }
    }
  }
  ```

### `GET /api/projects/export`
- **Middleware:** `requireFeature('export')` (all roles allowed).
- **Success (`200`):** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="projects-<tenantSlug>.csv"`. Columns: `id,name,description,createdAt,taskCount` (with CSV escaping and `=,+,-,@` formula-injection prefixing).

### `GET /api/projects`
- **Middleware:** `requireFeature('projects')` -> `validate({ query })` (all roles allowed).
- **Query:** `page` (default `1`), `limit` (default `20`, max `100`), `search?`.
- **Success (`200`):** `{ data: [{ id, tenantId, name, description, createdById, createdAt, updatedAt, taskCount }], meta }`.

### `GET /api/projects/:id`
- **Middleware:** `requireFeature('projects')` -> `validate({ params })` (all roles allowed).
- **Success (`200`):** `{ id, tenantId, name, description, createdById, createdAt, updatedAt, taskCount }`.
- **Errors:** `404 NOT_FOUND`.

### `POST /api/projects`
- **Middleware:** `requireRole(TENANT_ADMIN, TENANT_USER)` -> `requireFeature('projects')` -> `validate({ body })`. (`SUPER_ADMIN` gets `403 FORBIDDEN`.)
- **Body:** `{ name: string (1-120), description?: string (max 2000) }`.
- **Success (`201`):** Created project object.

### `PATCH /api/projects/:id`
- **Middleware:** `requireRole(TENANT_ADMIN, TENANT_USER)` -> `requireFeature('projects')` -> `validate({ params, body })`.
- **Body:** `{ name?: string (1-120), description?: string | null (max 2000) }` (at least one required).
- **Success (`200`):** Updated project object.
- **Errors:** `404 NOT_FOUND`.

### `DELETE /api/projects/:id`
- **Middleware:** `requireRole(TENANT_ADMIN)` -> `requireFeature('projects')` -> `validate({ params })`.
- **Success (`200`):** `{ "success": true, "data": { "deleted": true } }` (cascades tasks).
- **Errors:** `404 NOT_FOUND`.

---

## 7. Tasks (`/api/tasks`)

Middleware on all routes: `authenticate` -> `resolveTenant` -> `requireFeature('tasks')`.

### `GET /api/tasks`
- **Query:** `page` (default `1`), `limit` (default `20`, max `100`), `projectId?`, `status?` (`TODO | IN_PROGRESS | DONE`), `assigneeId?`.
- **Success (`200`):** `{ data: [{ id, tenantId, projectId, title, status, assigneeId, createdAt, updatedAt, project: { id, name }, assignee: { id, name } | null }], meta }`.

### `GET /api/tasks/:id`
- **Success (`200`):** Task object with `project` and `assignee`.
- **Errors:** `404 NOT_FOUND`.

### `POST /api/tasks`
- **Middleware:** `requireRole(TENANT_ADMIN, TENANT_USER)` -> `validate({ body })`.
- **Body:** `{ projectId: string, title: string (1-200), status?: "TODO" | "IN_PROGRESS" | "DONE" (default "TODO"), assigneeId?: string | null }`.
- **Success (`201`):** Created task object with `project` and `assignee`.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_ASSIGNEE`, `404 NOT_FOUND` (`"Project not found"`).

### `PATCH /api/tasks/:id`
- **Middleware:** `requireRole(TENANT_ADMIN, TENANT_USER)` -> `validate({ params, body })`.
- **Body:** `{ title?: string (1-200), status?: "TODO" | "IN_PROGRESS" | "DONE", assigneeId?: string | null }` (at least one required; `projectId` is not accepted).
- **Success (`200`):** Updated task object with `project` and `assignee`.
- **Errors:** `400 VALIDATION_ERROR`, `400 INVALID_ASSIGNEE`, `404 NOT_FOUND`.

### `DELETE /api/tasks/:id`
- **Middleware:** `requireRole(TENANT_ADMIN, TENANT_USER)` -> `validate({ params })`.
- **Success (`200`):** `{ "success": true, "data": { "deleted": true } }`.
- **Errors:** `404 NOT_FOUND`.

---

## 8. Seeded Demo Data (`prisma/seed.ts`)

- **Plans & Features:**
  - `Basic` (`priceCents: 0`): `projects` (ON), `tasks` (ON), `analytics` (OFF), `export` (OFF)
  - `Pro` (`priceCents: 2900`): `projects` (ON), `tasks` (ON), `analytics` (ON), `export` (ON)
- **Tenants & Users:**
  - Global: `superadmin@platform.test` (`SUPER_ADMIN`, `tenantId: null`)
  - `acme` (`Acme Corp`, Basic): `admin@acme.test` (`TENANT_ADMIN`), `user@acme.test` (`TENANT_USER`)
  - `globex` (`Globex Inc`, Pro): `admin@globex.test` (`TENANT_ADMIN`), `user@globex.test` (`TENANT_USER`)

---

## 9. Differences from `PROJECT_CONTEXT.md` and `src/docs/swagger.ts`

1. **CORS `Content-Disposition` header:** `src/app.ts` does not set `exposedHeaders: ['Content-Disposition']` in `cors(...)`, so browser-based `fetch`/Axios clients on a different origin cannot read the CSV filename from `Content-Disposition` unless `exposedHeaders` is added.
2. **`Project.createdBy` FK:** `PROJECT_CONTEXT.md` notes `Project.createdBy` might be a simple FK, whereas `prisma/schema.prisma` enforces a composite FK `([createdById, tenantId] -> User[id, tenantId])`.
3. **Automated tests:** `PROJECT_CONTEXT.md` lists `tests/*.test.ts`, which do not exist in the repository yet.
