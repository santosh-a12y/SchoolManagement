# Student Management System — Neon PostgreSQL & Supabase Storage

A full-stack **Student Management System** built with **Next.js (App Router)**, **JavaScript**, **Tailwind CSS**, **Neon PostgreSQL** (`@neondatabase/serverless`), and **Supabase Storage** (`@supabase/supabase-js`), ready for deployment on both **Render** and **Netlify**.

---

## 1. Architecture Overview

```mermaid
flowchart TD
    UI["Next.js App Router UI\nsrc/app/ & src/components/"] --> Services["Client Services\nsrc/services/*"]
    Services --> API["Next.js API Routes\nsrc/app/api/*"]
    API --> StorageSvc["Unified Storage Layer\nsrc/services/storageService.js"]
    StorageSvc -->|"DATABASE_URL set"| Neon["Neon PostgreSQL\nsrc/lib/db.js (@neondatabase/serverless)"]
    StorageSvc -->|"Offline / Local fallback"| LocalJSON["data/school_database.json"]
    API -->|"/api/upload"| Supa["Supabase Storage\nsrc/lib/supabaseStorage.js"]
```

---

## 2. Database Schema & Storage

PostgreSQL schema is defined in [`db/schema.sql`](db/schema.sql) and includes:
- `academic_sessions`
- `classes` & `subjects`
- `students` & `student_enrollments` (preserves historical session/class moves)
- `examinations`, `examination_schedule`, & `marks` (composite uniqueness on student + session + exam + subject)
- `fee_structures` & `fee_payments` (immutable receipts with `NUMERIC(12,2)` precision)
- `users` (RBAC roles & permissions), `school_settings`, & `audit_log`

Student/parent photos uploaded via `/api/upload` are stored in **Supabase Storage** (bucket `student-uploads`) with automatic fallback to local `public/uploads/` in local dev or inline Data URI if needed.

---

## 3. Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Neon and Supabase credentials:
```bash
cp .env.example .env.local
```

```env
DATABASE_URL="postgresql://neondb_owner:...@ep-xxx-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require"
SUPABASE_URL="https://your-project-ref.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"
SUPABASE_STORAGE_BUCKET="student-uploads"
```

### 3. Apply PostgreSQL Schema & Migrate Seed Data
```bash
npm run migrate
```
*(The app also runs `db/schema.sql` idempotently on first server request when `DATABASE_URL` is configured.)*

### 4. Run Locally & Test
```bash
npm test
npm run dev
```

---

## 4. Deploy on Render

This repository includes [`render.yaml`](render.yaml) for one-click Blueprint or Web Service deployment:
1. Push your `PostGreSQL` branch to GitHub.
2. In Render Dashboard -> **New +** -> **Blueprint** (or **Web Service**), connect your repo and select the `PostGreSQL` branch.
3. Render automatically detects [`render.yaml`](render.yaml):
   - Build Command: `npm install && npm run build`
   - Start Command: `npm run start`
   - Health Check Path: `/api/status`
4. Add your secret environment variables in Render Dashboard -> **Environment**:
   - `DATABASE_URL` (your Neon PostgreSQL pooled connection string)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET` (`student-uploads`)

---

## 5. Deploy on Netlify

This repository includes [`netlify.toml`](netlify.toml) configured with `@netlify/plugin-nextjs`:
1. In Netlify Dashboard -> **Add new site** -> **Import an existing project**, connect your GitHub repo and select the `PostGreSQL` branch.
2. Netlify reads [`netlify.toml`](netlify.toml):
   - Build Command: `npm run build`
   - Publish Directory: `.next`
3. Add your environment variables in Netlify -> **Site configuration** -> **Environment variables**:
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_STORAGE_BUCKET` (`student-uploads`)
   - `NEXT_PUBLIC_APP_NAME`
   - `NEXT_PUBLIC_DEFAULT_SESSION`
4. Trigger a deploy (or run `netlify deploy --prod` from the Netlify CLI).
