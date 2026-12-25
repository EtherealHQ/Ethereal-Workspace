# Ethereal Workspace — Multi-Target Deployment Playbook

Ethereal Workspace is engineered for **Dual-Target Portability** over a single **Supabase PostgreSQL** database (`identity.*`, `projects.*`, `docs.*`):

1. **Target 1 (Early-Stage Startup / \$0 Hosting):** Vercel Frontend + Serverless Adapter / Hosted Gateway + Supabase.
2. **Target 2 (Dedicated Scale / Self-Hosted VM/VPS):** `docker-compose.prod.yml` + Caddy automatic HTTPS + 4 independent Rust microservices + Supabase.

---

## Step 1: Bootstrap Supabase PostgreSQL (Both Targets)

1. Create a free project on [Supabase](https://supabase.com/).
2. Grab two connection strings from **Project Settings -> Database**:
   - **`DIRECT_URL`** (Session / Direct mode, port `5432`) — used **only** for SQL migrations.
   - **`DATABASE_URL`** (Transaction Pooler mode, port `6543`) — used at runtime by all Rust services (`DB_DISABLE_STATEMENT_CACHE=true` is enabled by default for PgBouncer safety).
3. Run the schema-per-service migrations in order (via `psql "$DIRECT_URL"` or Supabase SQL Editor):
   ```bash
   psql "$DIRECT_URL" -f backend/migrations/0000_init_schemas.sql
   psql "$DIRECT_URL" -f backend/services/identity-service/migrations/20260101000001_init_identity.sql
   psql "$DIRECT_URL" -f backend/services/project-service/migrations/20260101000001_init_projects.sql
   psql "$DIRECT_URL" -f backend/services/docs-service/migrations/20260101000001_init_docs.sql
   psql "$DIRECT_URL" -f backend/services/docs-service/migrations/20260101000002_notion_mvp_fields.sql
   ```

---

## Step 2A: Target 1 — Deploy Frontend on Vercel

1. Connect the GitHub repo to [Vercel](https://vercel.com/).
2. Vercel automatically reads root [`vercel.json`](../vercel.json) (`buildCommand: cd frontend && pnpm install && pnpm build`, `outputDirectory: frontend/dist`, SPA rewrites, and security headers).
3. Set Environment Variables in Vercel:
   - `VITE_API_BASE_URL` = `https://api.yourdomain.com/api/v1` (or your Vercel serverless Rust endpoint wrapping `vercel_adapter::build_serverless_router_with_pool(pool)`).
4. Deploy! Your startup team can immediately access the PWA from Desktop, Tablet, and Mobile.

---

## Step 2B: Target 2 — Deploy Full Stack on a VM / VPS (Docker Compose + Caddy Auto-HTTPS)

On any Linux VM (Hetzner, DigitalOcean, AWS EC2, Fly.io):

```bash
# 1. Build frontend static bundle
cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..

# 2. Configure production .env
cp .env.example .env
# Edit .env: set DOMAIN, DATABASE_URL (Supabase port 6543), JWT_SECRET (32+ random chars), CORS_ALLOWED_ORIGINS

# 3. Launch all 4 Rust microservices + Nginx Frontend + Caddy HTTPS
docker compose -f docker-compose.prod.yml up -d --build

# 4. Verify readiness probes
curl -sf https://$DOMAIN/health
```
