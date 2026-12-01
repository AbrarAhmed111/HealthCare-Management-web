-- Doctor logins: a `doctor` staff role linked to one doctor profile.
-- Doctors see only their own appointments and edit only their own hours and time off.
-- The API enforces the scope; RLS still blocks direct table access for everyone.

alter table public.staff drop constraint if exists staff_role_check;
alter table public.staff
  add constraint staff_role_check check (role in ('admin', 'receptionist', 'schedule_manager', 'doctor'));

alter table public.staff
  add column if not exists doctor_id text unique references public.doctors (id);

-- Every doctor account must point at a doctor profile.
alter table public.staff drop constraint if exists staff_doctor_link;
alter table public.staff
  add constraint staff_doctor_link check (role <> 'doctor' or doctor_id is not null);
