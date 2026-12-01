-- Aster Health Clinic: core schema.
--
-- Access model: Row Level Security is ON for every table and no policies are
-- defined, so the browser (anon key) can't read or write any table directly.
-- All data access goes through the Next.js API (/api/v1), which verifies the
-- caller's Supabase token, applies role and ownership rules, and then uses the
-- service-role key. The only exception is the public `doctor-photos` bucket.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ staff
create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null check (role in ('admin', 'receptionist', 'schedule_manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ patients
-- user_id is null for patients registered by the front desk until they sign in
-- with the same phone number; the API links them on first sign-in.
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null,
  phone text not null unique,
  email text,
  preferences jsonb not null default '{"sms": true, "email": false, "whatsapp": false, "language": "en"}',
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ doctors
create table public.doctors (
  id text primary key default ('doc-' || substr(gen_random_uuid()::text, 1, 8)),
  slug text not null unique,
  name text not null,
  title text not null default '',
  specialty text not null,
  service_ids text[] not null default '{}',
  bio text not null default '',
  education text[] not null default '{}',
  languages text[] not null default '{}',
  experience_years int not null default 0 check (experience_years >= 0),
  consultation_fee int not null default 0 check (consultation_fee >= 0),
  appointment_duration int not null default 20 check (appointment_duration in (15, 20, 30, 45, 60)),
  rating numeric(2, 1) not null default 5.0,
  reviews int not null default 0,
  active boolean not null default true,
  accent text not null default 'from-brand-400 to-brand-700',
  photo text,
  cutout text,
  calendar_connected boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.schedule_windows (
  id uuid primary key default gen_random_uuid(),
  doctor_id text not null references public.doctors (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index on public.schedule_windows (doctor_id);

-- doctor_id null = clinic-wide holiday
create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  doctor_id text references public.doctors (id) on delete cascade,
  kind text not null check (kind in ('leave', 'holiday', 'block')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text,
  check (ends_at > starts_at)
);
create index on public.time_off (doctor_id, starts_at);

-- ------------------------------------------------------------------ appointments
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  reference text not null,
  patient_id uuid not null references public.patients (id) on delete cascade,
  doctor_id text not null references public.doctors (id),
  service_id text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked', 'cancelled', 'completed', 'no_show')),
  reason text not null check (length(trim(reason)) > 0),
  source text not null check (source in ('ai', 'patient_portal', 'staff')),
  calendar_sync text not null default 'disabled' check (calendar_sync in ('synced', 'pending', 'failed', 'disabled')),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  rescheduled_from_id uuid references public.appointments (id),
  check (ends_at > starts_at),
  -- The database itself refuses two live bookings that overlap for one doctor.
  constraint no_double_booking exclude using gist (
    doctor_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status = 'booked')
);
create index on public.appointments (patient_id, starts_at desc);
create index on public.appointments (doctor_id, starts_at);

-- ------------------------------------------------------------------ notifications
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  kind text not null check (kind in ('booking', 'cancellation', 'reschedule', 'schedule_change', 'staff_reply', 'admin')),
  title text not null,
  body text not null,
  href text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (patient_id, created_at desc);

-- ------------------------------------------------------------------ chat
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  title text not null,
  status text not null default 'open' check (status in ('open', 'needs_human', 'resolved')),
  assigned_staff_id uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.conversations (patient_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_type text not null check (sender_type in ('patient', 'ai', 'staff', 'system')),
  sender_name text,
  content text not null,
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);

create table public.handoffs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  reason text not null,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'pending' check (status in ('pending', 'assigned', 'in_progress', 'resolved', 'reopened')),
  assigned_staff_id uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.handoffs (status, created_at desc);

create table public.handoff_notes (
  id uuid primary key default gen_random_uuid(),
  handoff_id uuid not null references public.handoffs (id) on delete cascade,
  staff_id uuid not null references public.staff (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ knowledge base
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  size_bytes bigint not null,
  sha256 text not null unique,
  storage_path text not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'indexed', 'failed')),
  error text,
  uploaded_by uuid references public.staff (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ contact form
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  topic text not null default 'general',
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ audit & system
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id text not null,
  actor_name text not null,
  action text not null,
  entity text not null,
  summary text not null,
  created_at timestamptz not null default now()
);
create index on public.audit_logs (created_at desc);

create table public.system_events (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('info', 'warning', 'error')),
  source text not null check (source in ('calendar', 'notifications', 'api', 'documents')),
  message text not null,
  retryable boolean not null default false,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ RLS: server-only access
alter table public.staff enable row level security;
alter table public.patients enable row level security;
alter table public.doctors enable row level security;
alter table public.schedule_windows enable row level security;
alter table public.time_off enable row level security;
alter table public.appointments enable row level security;
alter table public.notifications enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.handoffs enable row level security;
alter table public.handoff_notes enable row level security;
alter table public.documents enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_events enable row level security;
alter table public.contact_messages enable row level security;

-- ------------------------------------------------------------------ transactional helpers
-- Reschedule: cancel the old booking and create the new one in one transaction.
-- If the new slot is taken, no_double_booking raises and nothing changes.
create or replace function public.reschedule_appointment(
  p_old_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_source text
) returns public.appointments
language plpgsql
as $$
declare
  old_row public.appointments;
  new_row public.appointments;
begin
  select * into old_row from public.appointments where id = p_old_id for update;
  if not found or old_row.status <> 'booked' then
    raise exception 'not_reschedulable' using errcode = 'P0001';
  end if;
  update public.appointments set status = 'cancelled', cancelled_at = now() where id = p_old_id;
  insert into public.appointments (reference, patient_id, doctor_id, service_id, starts_at, ends_at, status, reason, source, calendar_sync, rescheduled_from_id)
  values (old_row.reference, old_row.patient_id, old_row.doctor_id, old_row.service_id, p_starts_at, p_ends_at, 'booked', old_row.reason,
          coalesce(p_source, old_row.source), old_row.calendar_sync, old_row.id)
  returning * into new_row;
  return new_row;
end;
$$;

-- Replace a doctor's weekly hours and cancel the bookings staff chose to cancel.
create or replace function public.replace_schedule(
  p_doctor_id text,
  p_windows jsonb,
  p_cancel_ids uuid[]
) returns setof public.appointments
language plpgsql
as $$
begin
  delete from public.schedule_windows where doctor_id = p_doctor_id;
  insert into public.schedule_windows (doctor_id, weekday, start_time, end_time)
  select p_doctor_id, (w ->> 'weekday')::smallint, (w ->> 'start')::time, (w ->> 'end')::time
  from jsonb_array_elements(p_windows) as w;
  return query
    update public.appointments set status = 'cancelled', cancelled_at = now()
    where id = any (coalesce(p_cancel_ids, '{}')) and doctor_id = p_doctor_id and status = 'booked'
    returning *;
end;
$$;

-- Add time off and cancel the bookings staff chose to cancel.
create or replace function public.add_time_off(
  p_doctor_id text,
  p_kind text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_reason text,
  p_cancel_ids uuid[]
) returns setof public.appointments
language plpgsql
as $$
begin
  insert into public.time_off (doctor_id, kind, starts_at, ends_at, reason)
  values (p_doctor_id, p_kind, p_starts_at, p_ends_at, p_reason);
  return query
    update public.appointments set status = 'cancelled', cancelled_at = now()
    where id = any (coalesce(p_cancel_ids, '{}')) and status = 'booked'
      and (p_doctor_id is null or doctor_id = p_doctor_id)
    returning *;
end;
$$;

revoke execute on function public.reschedule_appointment(uuid, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.replace_schedule(text, jsonb, uuid[]) from public, anon, authenticated;
revoke execute on function public.add_time_off(text, text, timestamptz, timestamptz, text, uuid[]) from public, anon, authenticated;

-- ------------------------------------------------------------------ storage
insert into storage.buckets (id, name, public) values ('doctor-photos', 'doctor-photos', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('knowledge', 'knowledge', false) on conflict (id) do nothing;
