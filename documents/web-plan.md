# AI Clinic Receptionist — Web Platform Specification
## Website, Patient Portal, Staff Dashboard & Core Backend (No LLM Work)

**Derived from:** `documents/project-plan.md`
**Audience:** Web / Full Stack engineer
**Scope:** Everything except the AI/LLM system (agents, router, RAG, embeddings, LLM providers)

---

# 0. How to Use This Document

This document contains **only the web and core backend work**. All LLM, agent and RAG work is owned by the AI engineer and is excluded.

> **Update (2026-12-01):** the AI engineer's FastAPI service provides **only LLM endpoints** (`POST /api/chat`, `GET /api/chat/fast-prompts`, `/api/health`). Every other endpoint (auth, patients, doctors, appointments, schedules, conversations, handoffs, notifications, documents, dashboard) is built by web, as Next.js route handlers under `/api/v1` backed by Supabase. Section 9 describes the implementation.

Where the web platform touches the AI system, this document defines a **contract** (section 12). Build against the contract with mock responses. Do not wait for the AI work.

| Owned by Web (this document) | Owned by AI engineer (excluded) |
|---|---|
| Next.js frontend (public, patient, staff) | LangGraph / LangChain agents |
| Core API in Next.js `/api/v1` (auth, patients, doctors, appointments, schedules, handoffs, notifications, dashboard) | FastAPI LLM service: AI router / orchestrator |
| Supabase schema, RLS, constraints, migrations | RAG ingestion, chunking, embeddings |
| Deterministic scheduling service | Hybrid retrieval, rewriting, reranking |
| Google Calendar integration | LLM provider layer, key pool, fallbacks |
| Document upload + storage + status display | PDF parsing and indexing |
| Chat UI, conversation storage, staff replies | AI reply generation |
| Handoff records, queue and staff UI | Handoff detection |
| Schedule management UI + service | Doctor Availability agent |
| Audit logs, notifications, background jobs | AI safety checks, AI monitoring data |

**Key rule:** The scheduling, appointment, handoff and schedule services you build are the **same services the AI tools will call**. Make them clean, deterministic and well-typed. The AI engineer wraps them as tools; the AI never writes to the database directly.

---

# 1. Project Overview

Build a modern clinic management and patient communication platform with three experiences:

1. **Public website** — clinic, doctors, services, hours, FAQs, contact.
2. **Patient portal** — appointments, profile, notifications and a chat screen for the AI receptionist.
3. **Staff dashboard** — appointments, doctors, schedules, patients, conversations, handoffs, documents and operations.

## Objectives (web scope)

- Patients can book, reschedule, cancel and look up appointments.
- Staff manage doctors, schedules, patients, appointments and handoffs from one dashboard.
- Double bookings are impossible at the database level.
- Important operations are auditable.
- Architecture supports multiple clinics in the future (`clinic_id` on clinic-scoped tables).

## Non-goals

- No medical diagnosis, treatment, prescriptions or triage.
- No payment processing.
- No voice features.
- No electronic medical records.
- No LLM/AI logic (owned by AI engineer).

---

# 2. Technology Stack

| Area | Technology |
|---|---|
| Frontend | Next.js (App Router) |
| Language | TypeScript |
| UI | React, Tailwind CSS, shadcn/ui |
| Icons | Lucide React |
| Animations | Framer Motion / Motion |
| Backend | Next.js route handlers (`/api/v1`), TypeScript |
| AI service | FastAPI (AI engineer), called server-side only |
| Database | Supabase PostgreSQL |
| Auth | Supabase Auth |
| File Storage | Supabase Storage |
| Calendar | Google Calendar API |
| API style | REST, versioned under `/api/v1` |
| Testing | Vitest unit tests, E2E (e.g. Playwright) |

## Architecture principles

- One Next.js application serves the UI and the core API (`/api/v1`).
- API routes: business logic, auth verification, DB operations, integrations.
- FastAPI (AI engineer): LLM replies only. The browser never calls it directly.
- Supabase: database, auth, storage.
- Never expose the Supabase service-role key or any private credential to the frontend.
- Never trust a role or user ID from the frontend; verify against the authenticated session.

---

# 3. Public Website

Must be responsive, SEO-friendly, accessible and fast.

## 3.1 Landing page

Sections:

- Hero with headline and two CTAs: **Book an Appointment** and **Chat with AI Receptionist**.
- Clinic introduction.
- Featured services.
- Featured doctors.
- Why choose us.
- How booking works.
- Trust indicators / statistics.
- Testimonials (only when real testimonials are provided).
- FAQ preview.
- Contact and location.
- Opening hours.
- Footer with navigation and social links.

## 3.2 Doctors page

- All active doctors as profile cards (name, specialty, short bio).
- Search and specialty filter.
- Booking action per doctor.

## 3.3 Doctor profile page

- Full profile, specialty, biography.
- Working days and available times.
- Book appointment CTA.
- Show only availability returned by the scheduling service.

## 3.4 Services page

- Services and specialties with descriptions.
- Related doctors and FAQs.
- Booking actions.
- Content comes from approved clinic data in the database.

## 3.5 About, FAQ, Contact

- **About:** introduction, mission, values, facilities.
- **FAQ:** searchable list, AI receptionist CTA.
- **Contact:** address, phone, email, hours, map (if configured), contact form, AI CTA.

## 3.6 Other pages

- Privacy Policy, Terms and Conditions.
- 404 page.
- Auth pages (login, register, verify).
- Booking confirmation page.

---

# 4. Patient Portal

Authenticated, mobile-first.

## 4.1 Authentication

- Supabase Auth with phone OTP (or another approved method).
- Normalise phone numbers to E.164.
- Rate-limit OTP and login endpoints.

## 4.2 Dashboard

- Welcome message.
- Next upcoming appointment.
- Recent appointment activity.
- Quick booking action.
- AI chat entry point.
- Notifications preview.
- Basic account info.

## 4.3 Chat screen (UI only)

Build the full chat interface. AI replies come from the chat contract (section 12.1); use a mock until the AI service is ready.

- Persistent conversation history (stored in `conversations` / `conversation_messages`).
- New conversation; list of previous conversations.
- Real-time message loading (Supabase Realtime or polling).
- Typing/loading indicator and clear error states.
- Supports English, Urdu (RTL rendering) and Roman Urdu text.
- Clearly distinguish **AI**, **staff (human)** and **system** messages.
- Show a banner when the conversation has been handed to staff.
- Refreshing the browser preserves conversation state.

## 4.4 Appointments

Patients can:

- Book: pick doctor, then date, then slot, then reason, then confirm.
- View upcoming and past appointments and details.
- Cancel.
- Reschedule (or request rescheduling).
- See status and doctor info.

All operations verify patient ownership on the server.

## 4.5 Profile

- Full name, phone, email (optional), communication preferences.
- Do not collect unnecessary medical information.

## 4.6 Notifications

In-app notifications for:

- Booking confirmation, cancellation, rescheduling.
- Doctor schedule changes affecting the patient.
- Staff replies in a conversation.
- Other administrative updates.

Email/SMS/WhatsApp can be added later behind a provider interface.

---

# 5. Staff Dashboard

Professional SaaS layout: sidebar, top bar, stat cards, data tables, filters, charts, drawers, dialogs, calendar views, and clear loading/empty/error states. Role-based access on every page and endpoint.

## 5.1 Overview

Stats from real DB records:

- Total, today's, upcoming, completed, cancelled and no-show appointments.
- Registered patients, active doctors.
- Pending handoffs, unresolved conversations.

Charts:

- Appointment trends.
- Appointments by status.
- Appointments by doctor.
- Daily / weekly booking activity.

## 5.2 Appointments

- List, search, filter (doctor, date, status).
- Details drawer.
- Create manually, reschedule, cancel.
- Mark completed / no-show.
- Show booking source: `ai`, `patient_portal`, `staff`.
- Show calendar sync status.
- All changes validated server-side.

## 5.3 Doctors

- Add / edit doctors, upload profile image.
- Specialty, biography, appointment duration.
- Activate / deactivate.
- Connect Google Calendar.
- View doctor schedule and appointments.

## 5.4 Schedule management

- Weekly working hours, different per weekday.
- Multiple working windows per day.
- Lunch breaks.
- Holidays, leave periods, blocked time ranges.
- Update appointment duration.

**Conflict flow (required):**

1. Compute affected appointments before saving.
2. Show the conflicts.
3. Staff reviews them.
4. Staff chooses to keep or reschedule each affected appointment.
5. On confirm, save the change and notify affected patients.

Never silently invalidate bookings. Record every schedule change in `audit_logs`.

## 5.5 Patients

- List and search by name or phone.
- Profile, appointment history, account creation date.
- Related conversations.
- Update permitted contact fields.
- Access limited by role.

## 5.6 Conversations

- List, search, filter.
- Full history view.
- Flag conversations needing human help.
- Staff reply (stored as `sender_type = 'staff'`).
- Assign to staff, mark resolved.
- Show AI tool activity **only if** the AI engineer provides it in the agreed format (optional, section 12.4).

## 5.7 Handoffs

Queue view showing patient, conversation, reason, priority, assignee, timestamp, status.

Actions:

- Accept, assign to another staff member.
- Reply to patient.
- Resolve, reopen.
- Add internal notes.

## 5.8 Knowledge base (web side only)

- Upload PDFs to Supabase Storage (admin only, validate type and size).
- Compute SHA-256 hash on upload; reject duplicates.
- Create a `documents` row with status `pending`.
- List documents with status, error message, timestamps.
- Delete document and its storage file.
- "Re-index" button that sets status back to `pending` (AI worker picks it up).

Parsing, chunking, embeddings and the retrieval-testing tool are AI-owned. Leave a placeholder page for retrieval testing.

## 5.9 System monitoring (web side only)

- Failed Google Calendar syncs, with retry action.
- Failed notifications.
- Recent system errors from `system_events`.

LLM provider status, key pools and failed AI requests are AI-owned. Leave a placeholder tab that can later read an AI status endpoint.

---

# 6. Authentication and Permissions

## Roles

- **Patient** — own dashboard, chat, appointments, notifications, profile.
- **Clinic Administrator** — everything, including staff, clinic config and documents.
- **Receptionist** — appointments, patients, conversations, handoffs.
- **Doctor / Schedule Manager** — doctor schedules and time off.

Permissions are stored in `staff_roles` / `staff_permissions`, configurable, and enforced in FastAPI dependencies **and** RLS.

Expose a reusable dependency such as `require_permission("schedules.write")`. The AI engineer will use the same checks for staff-only agents.

---

# 7. Scheduling Service (Deterministic)

This is the source of truth for availability. No AI logic here.

## 7.1 Time

- Store `timestamptz` in UTC.
- Display in clinic timezone (default `Asia/Karachi`).
- Use `zoneinfo`.
- Validate all date/time inputs.

## 7.2 Slot generation

Inputs:

1. Doctor working windows.
2. Appointment duration.
3. Active appointments.
4. Doctor time off.
5. Holidays and blocked periods.
6. Google Calendar busy intervals (when enabled).
7. Minimum booking lead time.
8. Maximum booking horizon.

Return only valid, open slots.

## 7.3 Booking

1. Validate patient, doctor and slot.
2. Recheck availability server-side.
3. Insert atomically.
4. DB constraint prevents overlap (e.g. exclusion constraint on `tstzrange` per doctor where `status = 'booked'`).
5. Sync to Google Calendar if enabled (failure must not roll back the booking).
6. Return a structured result.

## 7.4 Cancellation

- Verify ownership (patient) or permission (staff).
- Set status `cancelled`, record `cancelled_at`.
- Delete the calendar event if any.
- Slot becomes free.

## 7.5 Rescheduling

- Verify ownership.
- Validate and book the new slot first.
- Cancel the old one only after the new booking succeeds (single transaction where possible).

## 7.6 Service interface for AI tools

Expose these as plain Python service functions (and REST endpoints). The AI engineer wraps them as agent tools:

| Function | Used by AI tool |
|---|---|
| `list_doctors(filters)` | `list_doctors` |
| `get_available_slots(doctor_id, date)` | `get_available_slots` |
| `find_next_available(doctor_id or specialty)` | `find_next_available` |
| `book_appointment(patient_id, doctor_id, start, reason, source)` | `book_appointment` |
| `find_appointments(patient_id or phone)` | `find_appointments` |
| `cancel_appointment(appointment_id, actor)` | `cancel_appointment` |
| `reschedule_appointment(appointment_id, new_start, actor)` | `reschedule_appointment` |
| `get_doctor_schedule(doctor_id)` | `get_doctor_schedule` |
| `add/update/delete_doctor_schedule(...)` | schedule tools |
| `add/update/delete_doctor_time_off(...)` | time-off tools |
| `get_affected_appointments(doctor_id, proposed_change)` | `get_affected_appointments` / `get_schedule_conflicts` |
| `notify_affected_patients(appointment_ids, message)` | `notify_affected_patients` |
| `create_handoff(...)`, `assign_handoff`, `resolve_handoff`, `add_internal_note` | handoff tools |

Each function takes an `actor` (verified user + role) and enforces permissions itself.

## 7.7 Google Calendar

Controlled by `GOOGLE_CALENDAR_ENABLED`.

- Read busy intervals.
- Create / delete events.
- Retry failed syncs via background job; log to `calendar_sync_logs`.
- Supabase stays the source of truth.
- Never put the appointment reason in event descriptions.

---

# 8. Database (Supabase)

RLS on all relevant tables. UUID ids, timestamps, foreign keys, constraints. `clinic_id` on clinic-scoped tables.

## Tables owned by web

- Access: `profiles`, `staff_members`, `staff_roles`, `staff_permissions`
- Clinic: `clinics`, `clinic_settings`, `doctors`, `doctor_schedules`, `doctor_time_off`, `services`, `faqs`
- Patients: `patients`, `appointments`
- Documents: `documents` (metadata, storage path, hash, status, error)
- Conversations: `conversations`, `conversation_messages`
- Handoffs: `handoffs`, `handoff_assignments`, `handoff_notes`
- Notifications: `notifications`, `notification_preferences`
- Operations: `audit_logs`, `system_events`, `calendar_sync_logs`

## Tables owned by AI engineer (do not build, but leave room)

- `knowledge_chunks` (pgvector)
- `conversation_agent_runs`

Agree on migration ownership: one migrations folder, AI engineer adds their own migrations.

## Rules

- Patients see only their own rows.
- Staff see what their role permits.
- Double booking blocked by DB constraint.
- `doctor_schedules` supports multiple windows per weekday.
- Handoffs reference their conversation.
- Conversations persist across sessions.

## Enums

- Appointment status: `booked`, `cancelled`, `completed`, `no_show`
- Booking source: `ai`, `patient_portal`, `staff`
- Handoff status: `pending`, `assigned`, `in_progress`, `resolved`, `reopened`
- Handoff priority: `low`, `normal`, `high`, `urgent`
- Message sender type: `patient`, `ai`, `staff`, `system`
- Document status: `pending`, `processing`, `indexed`, `failed`

---

# 9. Core API (Next.js, Web Scope)

```
src/app/api/v1/[...path]/route.ts   # single entry, dispatches to src/server/routes
src/server/
  core.ts            # Supabase service-role client, caller identity, role guards, audit, notify, row mappers
  router.ts          # small path router, JSON errors { detail, code }
  routes/
    doctors.ts       # doctors CRUD, public hours/slots/availability, schedules, time off
    appointments.ts  # book, cancel, reschedule, status, lists
    people.ts        # /auth/me, patients, notifications, staff accounts and invitations
    chat.ts          # conversations, chat messages (calls the LLM service), staff replies, handoffs
    admin.ts         # documents, contact form, dashboard, audit log, system events
src/lib/scheduling.ts  # slot rules shared by the API and mock mode
src/lib/chat-rules.ts  # emergency / ask-for-staff rules applied before the AI
supabase/migrations/   # schema, double-booking constraint, transactional functions, buckets
supabase/seed.sql      # generated from src/lib/data/catalog.ts (npm run db:seed-sql)
```

- Every request carries the Supabase access token (`Authorization: Bearer`). The API verifies it with Supabase, then loads the staff or patient record. Roles and ownership are checked in code.
- RLS is enabled on every table with no policies: the browser can't touch tables directly; the API uses the service-role key.
- Double booking is blocked by an exclusion constraint (`no_double_booking`) as well as by the slot recheck.
- Reschedule, schedule replacement and time off with cancellations run as single database transactions (Postgres functions).
- JSON is camelCase and matches `src/types`.

## Background jobs

Use a durable mechanism (DB-backed job table, or a queue). Do not rely on in-memory tasks for:

- Calendar sync retries.
- Notification delivery.
- Scheduled admin tasks.

PDF indexing jobs are run by the AI worker; web only sets document status to `pending`.

---

# 10. Next.js Frontend

```
frontend/
  app/
    (public)/  page.tsx, about/, doctors/, services/, faq/, contact/, privacy/, terms/
    (auth)/    login/, register/, verify/
    patient/   dashboard/, chat/, appointments/, profile/, notifications/
    staff/     dashboard/, appointments/, doctors/, schedules/, patients/,
               conversations/, handoffs/, knowledge-base/, analytics/, settings/
    layout.tsx
    not-found.tsx
  components/  ui/, public/, patient/, staff/, chat/, shared/
  hooks/
  lib/
  services/    # typed API clients
  types/
```

## Design requirements

- Polished healthcare SaaS feel; avoid generic templates.
- Consistent spacing, type scale, colour tokens, radii and interaction patterns.
- Public: premium identity, strong hierarchy, good doctor/service cards.
- Patient: simple, welcoming, mobile-first.
- Staff: dense but clear tables, filters, charts, calendar/schedule views.
- Restrained animations that never hurt usability or accessibility (respect `prefers-reduced-motion`).
- RTL-safe rendering for Urdu text.

---

# 11. Security and Privacy

- Service-role keys and integration credentials server-side only.
- RLS on all tables.
- Verify ownership for patient data and appointments.
- Enforce role permissions in the backend.
- Validate every request with Pydantic.
- Rate-limit auth and sensitive endpoints.
- Prevent patient-data enumeration (generic errors, no sequential ids exposed).
- Mask phone numbers in logs.
- Secure uploads: type/size checks, private bucket, signed URLs.
- Audit all important admin actions.
- Never show stack traces to patients.
- Define data retention and deletion policies.

---

# 12. Integration Contract with the AI Engineer

Build these with mocks now. Agree the exact JSON shapes with the AI engineer early and keep them in `types/` (frontend) and `schemas/` (backend).

## 12.1 Chat

Browser to web API: `POST /api/v1/chat/messages`

Request:
```json
{ "conversationId": "uuid | null", "message": "string" }
```

Response:
```json
{
  "conversationId": "uuid",
  "messages": [
    { "id": "uuid", "senderType": "ai", "content": "string", "createdAt": "iso" }
  ],
  "handoff": { "id": "uuid", "status": "pending" },
  "error": null
}
```

Web API to LLM service: `POST {LLM_API_URL}/api/chat` with `{ "messages": [{ "role": "user" | "assistant", "content": "..." }] }` (last 20 messages; the service is stateless). Reads `reply` from the response.

Web responsibilities:
- Authenticate the patient; the LLM service is only called from the server.
- Persist the patient message before calling AI; persist the AI reply after.
- If the conversation is in an active handoff, do not call AI; store the message for staff.
- Emergency and "talk to staff" messages are answered by fixed rules and create a handoff without calling the AI (`src/lib/chat-rules.ts`).
- If the LLM service fails, keep the patient message and return `error` with a friendly message.

## 12.2 Handoff creation

The AI calls `handoff_service.create_handoff(conversation_id, reason, priority, actor)`. Web owns this function, the record, the staff notification and the queue UI. Return the created record so the AI only confirms what the backend confirmed.

## 12.3 Documents

- Web: upload, store, hash, insert `documents` row (`pending`).
- AI worker: picks up `pending`, sets `processing` then `indexed` or `failed` + `error_message`.
- Web displays status and errors.

## 12.4 Optional AI data for staff UI

If provided later by the AI engineer, display:
- Agent/tool activity per conversation (`conversation_agent_runs`).
- AI provider status endpoint.
- Retrieval test endpoint.

Until then, render placeholders.

## 12.5 Emergency response

The predefined emergency safety message text is stored in `clinic_settings` and editable by admins. AI uses it; web shows it as a system message style.

---

# 13. Milestones

Each milestone can be done without waiting for AI work.

### FS1 — Foundations
- Next.js app with route groups for public, auth, patient, staff, and shared layout.
- FastAPI app with config, health check, logging, error handling, `/api/v1`.
- Supabase project, initial migrations, seed data (clinic, doctors, services, FAQs, schedules).
- **Done when:** both apps run separately with seed data.

### FS2 — Public website
- Landing, about, services, FAQ, doctors, doctor profile, contact, legal, 404.
- Public endpoints for clinic info, doctors, services, FAQs.
- **Done when:** pages work on mobile and desktop with seed data; Lighthouse checks pass for SEO/accessibility.

### FS3 — Accounts and patient pages
- Phone OTP sign-in, sign-out, E.164 normalisation.
- Auth dependencies, roles, permissions, RLS policies.
- Patient dashboard, profile, appointment history.
- **Done when:** tests prove a patient cannot access another patient's records.

### FS4 — Appointment booking
- Scheduling service, slot generation, booking with DB overlap constraint.
- Cancel and reschedule (new-first).
- Booking UI and confirmation page.
- **Done when:** tests cover booking, cancel, reschedule, unavailable times, lead time and concurrent double-booking.

### FS5 — Chat and document screens
- Chat UI, conversation storage, mock AI reply (section 12.1).
- Document upload, hashing, list, status, delete, re-index.
- **Done when:** chat and documents work end-to-end with mocks.

### FS6 — Staff tools
- Staff layout, overview stats and charts.
- Appointments, doctors, patients management with search, filters and forms.
- **Done when:** staff can use them and patients get 403.

### FS7 — Handoffs and staff replies
- Handoff service, queue, assign, notes, resolve, reopen.
- Staff replies in conversations; patient sees them as human messages.
- Staff alerts and patient notifications.
- **Done when:** a handoff can go from creation to staff reply to resolution.

### FS8 — Doctor schedules
- Schedule editor (windows, breaks, holidays, leave, blocks).
- Affected-appointment detection, confirm dialog, audit log, patient notifications.
- **Done when:** tests check permissions, conflicts and confirmation before save.

### FS9 — Google Calendar
- OAuth connection per doctor, busy intervals, create/delete events.
- Durable retry job, sync log, staff status view.
- **Done when:** tests (with mocked Google API) cover success and failure; failures never undo bookings.

### FS10 — Release readiness
- Responsive, access-rule, error, performance and privacy review.
- Full test run, README for setup, env vars, testing and deployment.
- **Done when:** the app builds, tests pass, and it can ship without the AI features.

---

# 14. Tests

## Scheduling
- Working hours produce correct slots.
- Lunch breaks, time off, holidays respected.
- Past slots excluded; lead time and horizon enforced.
- Double booking prevented (including concurrent requests).
- Wrong-phone / wrong-owner cancellation fails; correct one succeeds.
- Failed reschedule keeps the original booking.

## Permissions
- Patients cannot read others' data (API and RLS).
- Staff permissions per role work.
- Patients cannot call staff endpoints.
- Schedule changes need permission and confirmation.

## Handoffs and conversations
- Handoff created with conversation reference.
- Staff can reply; reply is marked human.
- Resolve / reopen flows work.

## Frontend and API
- Public pages load.
- Auth works.
- Appointment flows work through UI and API.
- Responsive on mobile and desktop.
- Refresh preserves chat and dashboard state.

## Calendar
- Event create/delete with mocked API.
- Failure logged and retried; booking stays valid.

---

# 15. Web Acceptance Scenarios

1. Visitor explores landing page and services.
2. Visitor views doctors and verified availability.
3. Patient registers and signs in.
4. Patient books an appointment through the portal.
5. Patient sees it in their dashboard.
6. Patient reschedules or cancels.
7. Two simultaneous bookings cannot take the same slot.
8. A handoff (created via API or mock AI) appears in the staff dashboard.
9. Staff replies; the patient sees a human message.
10. Staff views a doctor's schedule.
11. Staff changes a schedule; affected appointments are shown first.
12. Confirmed change is saved and audited; patients notified.
13. Google Calendar sync works when enabled.
14. Browser refresh preserves conversations and dashboard state.

---

# 16. Definition of Done (Web)

- Public website fully functional.
- Patient portal fully functional (chat works with mock or real AI).
- Staff dashboard fully functional.
- Appointment and scheduling operations reliable and race-safe.
- Schedule management with conflict review and audit.
- Handoff records, queue and staff replies working.
- Role permissions enforced in API and RLS.
- Supabase is the source of truth.
- Google Calendar works when enabled.
- Security and privacy requirements met.
- Integration contract (section 12) documented and implemented.
- Tests pass; setup and deployment documented.

**Principle:** Business rules, permissions, scheduling and database writes live in deterministic backend services owned by web. The AI layer only calls them.
