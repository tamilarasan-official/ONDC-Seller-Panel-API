# Valar Seller Management Platform API — Architecture & Project Report

**Document purpose:** Describe the codebase at a level useful for onboarding, architecture reviews, and cross-team planning.  
**Stack snapshot:** NestJS 11, TypeORM, PostgreSQL, MongoDB (Mongoose), Redis-oriented dependencies, scheduled jobs, multiple third-party integrations.

---

## 1. Executive summary

This repository implements the **Valar Seller Management Platform API** (often referenced in context as the **ONDC Seller Panel** backend). It is a **modular NestJS monolith**: a single deployable HTTP service that exposes REST-style endpoints for seller and admin operations—catalog, stores, orders, settlements, dashboards, notifications, and **ONDC**-related flows—while integrating external systems (shipping, telephony, push notifications, cloud storage, and payment-adjacent services).

The design favors **explicit Nest modules per domain**, **PostgreSQL as the primary relational store**, **MongoDB where document models or ONDC-specific data are appropriate**, **schema migrations over automatic sync**, and **global request hygiene** (validation, serialization, security headers).

---

## 2. Product scope and problem space

### 2.1 What the API serves

- **Seller / admin panels** for managing inventory, store configuration, orders, and commercial data.
- **Operational workflows**: audits, reporting, OTP, reviews, health checks.
- **Network commerce (ONDC)**: integration module(s) that coordinate with ONDC semantics, logging, and related logistics.

### 2.2 What it is not (by structure)

- Not a microservices mesh: **one process**, many modules.
- Not a generic CRUD-only API: large services (e.g. dashboard, stores) contain **business rules**, **schedulers**, and **outbox-style workers**.

---

## 3. Technology stack

| Layer | Technology |
|--------|------------|
| Runtime | Node.js (see `engines` in `package.json`) |
| Framework | NestJS (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`) |
| HTTP | Express (via Nest) |
| Primary DB | PostgreSQL + TypeORM (`@nestjs/typeorm`, `typeorm`) |
| Document DB | MongoDB + Mongoose (`@nestjs/mongoose`) — used in ONDC and selected features |
| Caching / queues (libs present) | `redis`, `@nestjs/bull` (verify usage per module) |
| Auth / tokens | `jsonwebtoken`, bcrypt variants; Nest guards/strategies |
| Email | `@nestjs-modules/mailer`, Handlebars templates |
| Push | `firebase-admin` |
| Cloud / files | `aws-sdk`, `multer`, `multer-s3` |
| Docs / DX | `@nestjs/swagger`, Jest, ESLint, Prettier |
| Misc | `puppeteer` (e.g. PDF/HTML rendering), `xlsx` (exports), `helmet`, `axios` |

---

## 4. High-level architecture

### 4.1 Application composition

The root **`AppModule`** (`src/app.module.ts`) wires:

1. **Global configuration** — `ConfigModule.forRoot({ isGlobal: true })` loading `.env`.
2. **Scheduling** — `ScheduleModule.forRoot()` for cron-like tasks across the app.
3. **Static assets** — `ServeStaticModule` serving `uploads` at `/uploads`.
4. **Email** — async `MailerModule` factory with SMTP settings and Handlebars adapter; templates live under `src/templates`.
5. **PostgreSQL** — `TypeOrmModule.forRootAsync` with SSL, connection pool tuning, slow-query threshold, entity glob `**/*.entity{.ts,.js}`.
6. **Feature modules** — each domain module is imported explicitly (clear dependency graph at a glance).

There is a single **`AppController`** / **`AppService`** for basic root checks; real APIs live in feature modules.

### 4.2 Modular monolith pattern

- **One deployment unit**, **many bounded contexts** implemented as Nest `Module` classes.
- Modules typically contain: `controllers`, `services`, `entities` (TypeORM), `dto`, and sometimes `schedulers`, `publishers`, or `outbox` helpers.
- **Selective reuse** across modules uses Nest patterns: `imports` / `exports`, and occasionally `forwardRef` where circular dependencies exist.

### 4.3 Dual persistence model

- **PostgreSQL + TypeORM** — system of record for relational entities (users, stores, orders, invoices, etc.).
- **MongoDB + Mongoose** — used where the domain fits document storage or where ONDC-related schemas are defined (e.g. transaction logs, city data). Some modules (e.g. `ondc`, `stores`, `products`) register Mongoose features; Mongo connection may be established in a dedicated module and reused.

### 4.4 Background and worker patterns

- **Scheduled tasks** — `@nestjs/schedule` at app root.
- **Store subsystem** — includes worker-oriented pieces (e.g. outbox publishers, webhook workers, optional **worker database module** for separate connection pooling from API traffic). See `src/stores/` and `docs/` notes on connection pools.

---

## 5. Runtime behavior (`src/main.ts`)

### 5.1 Security and HTTP hardening

- **`helmet()`** for standard HTTP security headers.
- **`trust proxy`** set for correct client IP behavior behind proxies/load balancers.
- **CORS** — allowlist of production/staging origins; localhost origins added when `NODE_ENV` is `local`, `development`, or `staging`.

### 5.2 Request pipeline

- **`ValidationPipe` (global)** — `whitelist: true`, `transform: true`, `enableImplicitConversion: false`. This enforces DTO contracts and strips undeclared properties.
- **`ClassSerializerInterceptor` (global)** — respects `@Exclude` / `@Expose` (and related) on class-based responses when used.

### 5.3 Authentication note

- **`JwtAuthGuard` is not registered globally** in `main.ts` (the line is commented). Typical Nest practice: apply JWT (and roles) **per controller or route** so public endpoints (health, OTP, login) stay reachable without token.
- The **`JwtAuthGuard` implementation** (see `src/auth/jwt-auth.guard.ts`) enforces an **`org-code` header** and, for specific organizations (e.g. `tazty`), **mobile app version checks** with possible **HTTP 426 Upgrade Required**.

---

## 6. Data layer and migrations

### 6.1 TypeORM

- **Synchronize:** `false` in `AppModule` — **no automatic schema drift in production**.
- **Migrations:** CLI-oriented `data-source.ts` points to `src/migrations/*.ts`; npm script `migration:run` runs migrations.
- **Entities:** discovered via glob under `src/**/*.entity.ts` (compiled to `.js` in `dist`).

### 6.2 MongoDB

- Connection is typically configured via **`MONGODB_URL`** and **`MONGODB_DB_NAME`** (see `OndcModule`).
- Schemas live alongside ONDC code (e.g. `src/ondc/schemas/`).

### 6.3 Supplementary documentation

The `docs/` folder contains focused notes, for example:

- Database connection pool behavior and PostgreSQL cluster configuration.
- Integration plans (e.g. Shiprocket).

Refer to **`docs/modules/README.md`** for a **generated module index** (endpoints/entities/DTO counts as of last generation).

---

## 7. Feature modules — catalog and descriptions

The following table maps **Nest modules** (from `AppModule` and shared modules under `src/`) to **responsibilities**. Names follow directory names.

| Module | Responsibility (summary) |
|--------|---------------------------|
| **auth** | JWT-based auth, login/session concerns, guards/strategies. |
| **users** | User accounts, profiles, linkage to stores/roles. |
| **roles** | Role definitions and authorization data. |
| **organization** | Organization/tenant-level configuration. |
| **category** | Top-level product categories. |
| **product-categories** | Product category taxonomy and relations. |
| **attributes** | Product attributes and specifications. |
| **field-attribute** | Dynamic/custom field metadata for products or forms. |
| **products** | Product CRUD, catalog operations; may combine TypeORM + Mongoose where applicable. |
| **customization-categories** | Customization options grouped by category. |
| **stores** | Core store lifecycle: KYC, timings, holidays, delivery charges, zones, payment methods, operational state, outbox events, Shiprocket pickup, etc. |
| **locations** | Location master data used by stores and logistics. |
| **orders** | Order capture, state, and seller-facing order operations. |
| **order-cancel-reasons** / **order-return-reasons** | Configurable reasons for cancellations and returns. |
| **customers** | Buyer/customer records and related data. |
| **invoices** | Invoice generation, PDF/document flows. |
| **settlements** | Settlement and payout-oriented business logic. |
| **dashboard** | Aggregated KPIs, analytics-style endpoints for panels (large service surface). |
| **report** | Reporting and export-oriented endpoints. |
| **filters** | Shared filtering/query helpers for list endpoints. |
| **maps** | Map/geocoding related integrations. |
| **ondc** | ONDC protocol integration, Mongo-backed logs/schemas, coordination with orders/stores. |
| **shiprocket** | Shipping (including hyperlocal) integration. |
| **exotel** | Telephony integration. |
| **notifications** | Notification orchestration; entities for store/user notifications. |
| **otp** | OTP generation/validation flows. |
| **reviews** | Product/store reviews and ratings. |
| **audit-logs** | Audit trail for compliance and debugging. |
| **health** | Health/readiness style endpoints for orchestration. |
| **firebase** | Firebase Admin SDK usage (e.g. FCM). |
| **config** / **app-version** | Application version configuration for forced updates (used by auth guard paths). |

*Note:* **`firebase`**, **`shared`**, and **`config`** modules may not all be listed in `AppModule` imports if they are consumed only as imported submodules of features.

---

## 8. Integrations (external systems)

| Integration | Role |
|-------------|------|
| **ONDC** | Network retail protocol; Mongo for logs/auxiliary docs. |
| **Shiprocket** | Courier/hyperlocal shipping. |
| **Exotel** | Voice/SMS or call flows. |
| **Firebase** | Push notifications to devices. |
| **AWS S3** (via SDK/multer-s3) | File uploads and static asset storage patterns. |
| **SMTP / Mailer** | Transactional email with templates. |

---

## 9. Core design principles (as evidenced in code)

1. **Domain-driven module boundaries** — Each business area gets its own Nest module; controllers stay thin where possible; services hold orchestration.
2. **Contract-first inputs** — DTOs with `class-validator`; global pipe strips unknown fields.
3. **Predictable persistence** — PostgreSQL migrations; no reliance on `synchronize` in app bootstrap.
4. **Defense in depth** — Helmet, CORS policy, validation, optional JWT per route.
5. **Multi-tenant awareness** — `org-code` (and related headers) for organization-scoped behavior.
6. **Operational realism** — Connection pool settings, slow query logging, worker DB separation where heavy jobs could starve the API pool.
7. **Observability hooks** — Health module; audit logs for traceability.

---

## 10. Scripts and documentation tooling

From `package.json`:

- **Build / run:** `nest build`, `start`, `start:dev`, `start:prod`.
- **Quality:** `lint`, `test`, `test:e2e`, `test:cov`.
- **Migrations:** `migration:run`, `migration:generate` (with `data-source.ts`).
- **Docs:** `docs:analyze`, `docs:single-page`, `docs:validate`, `docs:generate` — auto-generated module docs under `docs/modules/`.

---

## 11. Repository layout (concise)

```
src/
  app.module.ts          # Root composition
  main.ts                # Bootstrap, global pipes/interceptors, CORS
  */                     # Feature modules (auth, orders, stores, ondc, …)
  migrations/            # TypeORM migrations
  templates/             # Email templates (Handlebars)
docs/                    # Architecture notes, generated module docs, integration plans
```

---

## 12. Gaps and maintenance notes

- **README.md** at repo root is still the default Nest starter; **onboarding should rely on this report + `docs/` + Swagger** (if enabled in controllers) until README is customized.
- **Module doc generator** (`docs/modules/README.md`) may be **stale** relative to current code; re-run `npm run docs:generate` after large refactors.
- **Global JWT** is intentionally off; **security review** should confirm every sensitive route uses guards and role checks.

---

## 13. Related documents

| Document | Topic |
|----------|--------|
| `docs/modules/README.md` | Per-module generated index |
| `docs/DATABASE_CONNECTION_POOL_CONFIG.md` | Pool tuning |
| `docs/CONNECTION_POOL_BEHAVIOR.md` | Connection behavior |
| `docs/POSTGRESQL_CLUSTER_CONFIG.md` | Cluster configuration |
| `docs/SHIPROCKET_HYPERLOCAL_INTEGRATION_PLAN.md` | Shiprocket integration |

---

*This report reflects the structure of the codebase at the time of writing. For exact endpoint lists and entity counts, regenerate module documentation or inspect Swagger/OpenAPI if enabled.*
