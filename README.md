# Aster Health — Web

Next.js 16 app for the AI Clinic Receptionist platform: public website, patient portal, staff dashboard and the clinic API (`/api/v1`). Scope: [`documents/web-plan.md`](documents/web-plan.md).

The AI/LLM service lives in `HealthCare-Management LLM/` and is developed separately. It only provides the chat model; everything else is built here.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run start
npm run typecheck
npm test           # booking and scheduling rules
```

## Data modes

`NEXT_PUBLIC_DATA_MODE` (see `.env.example`):

- `mock` (default): built-in sample clinic data stored in the browser (localStorage). Every flow works without a backend. Demo sign-in: any mobile number with code `123456`, or the “Continue as demo patient” button. Staff: `/staff/login`, pick a role.
- `live`: Supabase Auth (phone OTP for patients, email + password for staff) and this app's API under `/api/v1` (`src/server`), which reads and writes Supabase with the service-role key.

## Connecting Supabase

1. Create a Supabase project. In **Authentication → Providers**, turn on **Phone** (needs an SMS provider such as Twilio; for testing add test numbers with fixed codes) and **Email**.
2. In **Authentication → URL configuration**, set the site URL and add `<site>/staff/set-password` to the redirect URLs.
3. Run `supabase/migrations/20261201000000_init.sql`, then `supabase/seed.sql`, in the SQL editor (or `supabase db push` with the CLI). The seed adds the doctors and weekly hours from `src/lib/data/catalog.ts`; regenerate it with `npm run db:seed-sql` after editing the catalog.
4. Create the first admin: add a user in **Authentication → Users** (email + password), copy its id, then run:
   `insert into public.staff (id, full_name, email, role) values ('<user id>', 'Your Name', 'you@clinic.com', 'admin');`
   Further staff are invited from **Team** in the dashboard; they get an email to set a password.
5. Fill `.env.local` from `.env.example` (URL, anon key, service-role key, `LLM_API_URL`) and set `NEXT_PUBLIC_DATA_MODE=live`.

Not built yet: Google Calendar sync, SMS/WhatsApp delivery of notifications, and document indexing (documents stay `pending` until the LLM service provides an ingestion endpoint).

## Structure

```
src/
  app/(public)/      website: home, doctors, services, about, faq, contact, book, legal
  app/(auth)/        patient login / register (phone OTP)
  app/patient/       portal: dashboard, appointments, chat, notifications, profile, book
  app/staff/(app)/   dashboard, appointments, schedules, doctors, patients,
                     handoffs, conversations, knowledge-base, analytics, settings
  components/        ui primitives, public, patient, staff, chat, booking, shared
  app/api/v1/        clinic API entry; logic in src/server/routes
  server/            API core: auth, role guards, Supabase access, routes
  lib/api/           service layer (mock + live) and API client
  lib/scheduling.ts  deterministic slot generation and conflict detection
  lib/mock/          sample database for mock mode
  hooks/queries.ts   TanStack Query hooks (caching, optimistic updates)
  proxy.ts           optimistic route protection (real auth is enforced by the API)
```

## Images

`public/images/` holds doctor portraits, clinic photos and scene cutouts. See `public/images/README.md` and `CREDITS.md`. Doctor and clinic photos are Unsplash placeholders; replace them with the clinic’s own photos before launch.
