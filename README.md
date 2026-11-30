# Aster Health — Web

Next.js 16 frontend for the AI Clinic Receptionist platform: public website, patient portal and staff dashboard. Scope and backend contract: [`documents/web-plan.md`](documents/web-plan.md).

The AI/LLM service lives in `HealthCare-Management LLM/` and is developed separately.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm run start
npm run typecheck
```

## Data modes

`NEXT_PUBLIC_DATA_MODE` (see `.env.example`):

- `mock` (default): built-in sample clinic data stored in the browser (localStorage). Every flow works without a backend. Demo sign-in: any mobile number with code `123456`, or the “Continue as demo patient” button. Staff: `/staff/login`, pick a role.
- `live`: Supabase Auth (phone OTP / staff email) and the FastAPI core API at `NEXT_PUBLIC_API_URL`. Every call in `src/lib/api/services.ts` already has its live endpoint.

## Structure

```
src/
  app/(public)/      website: home, doctors, services, about, faq, contact, book, legal
  app/(auth)/        patient login / register (phone OTP)
  app/patient/       portal: dashboard, appointments, chat, notifications, profile, book
  app/staff/(app)/   dashboard, appointments, schedules, doctors, patients,
                     handoffs, conversations, knowledge-base, analytics, settings
  components/        ui primitives, public, patient, staff, chat, booking, shared
  lib/api/           service layer (mock + live) and API client
  lib/scheduling.ts  deterministic slot generation and conflict detection
  lib/mock/          sample database for mock mode
  hooks/queries.ts   TanStack Query hooks (caching, optimistic updates)
  proxy.ts           optimistic route protection (real auth is enforced by the API)
```

## Images

`public/images/` holds doctor portraits, clinic photos and scene cutouts. See `public/images/README.md` and `CREDITS.md`. Doctor and clinic photos are Unsplash placeholders; replace them with the clinic’s own photos before launch.
