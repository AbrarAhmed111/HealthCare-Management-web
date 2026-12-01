-- Realtime: live updates for chat, notifications, handoffs, appointments,
-- schedules, documents and system events.
--
-- How it works
--   * Tables stay server-only (RLS on, no table policies). The browser never
--     reads tables directly.
--   * Triggers publish small events with realtime.send() (Supabase Realtime
--     Broadcast). Clients use them to update their caches or refetch through
--     /api/v1, which still enforces every permission rule.
--   * Private topics are authorised by the policies on realtime.messages below.
--     Only `availability` is public: it carries a doctor id and a time, no
--     patient data, so visitors on the booking page see slots disappear live.
--   * Publishing never blocks a write: rt_emit swallows Realtime errors.
--
-- Topics
--   me:<auth uid>         personal: patient notifications/appointments/chats,
--                         staff notifications and account changes
--   conversation:<id>     new messages in one chat (server writes only)
--   typing:<id>           typing indicators and presence (clients write)
--   staff:all             every active staff member
--   staff:desk            admin + receptionist (chats, handoffs, patients)
--   staff:admin           admin (documents, system events, team)
--   availability          public: slot and schedule changes

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ------------------------------------------------------------------ staff notifications
create table public.staff_notifications (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  kind text not null check (kind in ('handoff', 'handoff_assigned', 'handoff_reopened', 'booking', 'cancellation', 'reschedule', 'contact', 'system')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  title text not null,
  body text not null,
  href text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.staff_notifications (staff_id, created_at desc);
alter table public.staff_notifications enable row level security;

-- Fan a notification out to active staff with one of p_roles (or to one
-- p_staff_id), skipping p_except (the staff member who caused it).
create or replace function public.notify_staff(
  p_kind text,
  p_title text,
  p_body text,
  p_href text default null,
  p_priority text default 'normal',
  p_roles text[] default array['admin', 'receptionist'],
  p_staff_id uuid default null,
  p_except uuid default null
) returns void
language sql
as $$
  insert into public.staff_notifications (staff_id, kind, priority, title, body, href)
  select s.id, p_kind, coalesce(p_priority, 'normal'), p_title, p_body, p_href
  from public.staff s
  where s.active
    and (p_staff_id is null or s.id = p_staff_id)
    and (p_staff_id is not null or s.role = any (p_roles))
    and (p_except is null or s.id <> p_except);
$$;
revoke execute on function public.notify_staff(text, text, text, text, text, text[], uuid, uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers
create or replace function private.iso(ts timestamptz) returns text
language sql immutable
as $$ select to_char(ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

create or replace function private.rt_emit(p_topic text, p_event text, p_payload jsonb, p_private boolean default true) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send(p_payload, p_event, p_topic, p_private);
exception when others then
  raise warning 'realtime emit to % failed: %', p_topic, sqlerrm;
end;
$$;
revoke execute on function private.rt_emit(text, text, jsonb, boolean) from public, anon, authenticated;

create or replace function private.patient_user(p_patient_id uuid) returns uuid
language sql stable security definer set search_path = ''
as $$ select user_id from public.patients where id = p_patient_id $$;

-- ------------------------------------------------------------------ channel authorisation
create or replace function private.rt_can_join(p_topic text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  kind text := split_part(p_topic, ':', 1);
  ref text := substr(p_topic, length(split_part(p_topic, ':', 1)) + 2);
  r text;
begin
  if uid is null then return false; end if;
  if p_topic = 'me:' || uid::text then return true; end if;
  select role into r from public.staff where id = uid and active;
  if kind = 'staff' then
    return case ref
      when 'all' then r is not null
      when 'desk' then r in ('admin', 'receptionist')
      when 'admin' then r = 'admin'
      else false
    end;
  end if;
  if kind in ('conversation', 'typing') then
    if r in ('admin', 'receptionist') then return true; end if;
    return exists (
      select 1 from public.conversations c join public.patients p on p.id = c.patient_id
      where c.id::text = ref and p.user_id = uid
    );
  end if;
  return false;
end;
$$;
revoke execute on function private.rt_can_join(text) from public, anon;
grant execute on function private.rt_can_join(text) to authenticated;

drop policy if exists "realtime: receive on allowed topics" on realtime.messages;
create policy "realtime: receive on allowed topics" on realtime.messages
  for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and private.rt_can_join(realtime.topic()));

-- Clients may only publish typing/presence, and only in chats they belong to.
drop policy if exists "realtime: typing and presence" on realtime.messages;
create policy "realtime: typing and presence" on realtime.messages
  for insert to authenticated
  with check (realtime.topic() like 'typing:%' and private.rt_can_join(realtime.topic()));

-- ------------------------------------------------------------------ triggers: chat
create or replace function private.rt_messages() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  c record;
begin
  select cv.patient_id, cv.status, p.user_id, p.full_name into c
  from public.conversations cv join public.patients p on p.id = cv.patient_id
  where cv.id = new.conversation_id;

  perform private.rt_emit('conversation:' || new.conversation_id, 'message', jsonb_build_object(
    'id', new.id, 'conversationId', new.conversation_id, 'senderType', new.sender_type,
    'senderName', new.sender_name, 'content', new.content, 'createdAt', private.iso(new.created_at)));
  perform private.rt_emit('staff:desk', 'message', jsonb_build_object(
    'conversationId', new.conversation_id, 'senderType', new.sender_type, 'patientName', c.full_name,
    'preview', left(new.content, 140), 'status', c.status, 'createdAt', private.iso(new.created_at)));
  if c.user_id is not null then
    perform private.rt_emit('me:' || c.user_id, 'message', jsonb_build_object(
      'conversationId', new.conversation_id, 'senderType', new.sender_type, 'senderName', new.sender_name,
      'preview', left(new.content, 140)));
  end if;
  return null;
end;
$$;
create trigger rt_messages after insert on public.messages for each row execute function private.rt_messages();

create or replace function private.rt_conversations() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  payload jsonb;
  usr uuid;
begin
  -- updated_at bumps ride along with the message event; skip them.
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.assigned_staff_id is not distinct from old.assigned_staff_id then
    return null;
  end if;
  payload := jsonb_build_object('id', new.id, 'op', lower(tg_op), 'status', new.status,
    'oldStatus', case when tg_op = 'UPDATE' then old.status end, 'assignedStaffId', new.assigned_staff_id);
  perform private.rt_emit('staff:desk', 'conversation', payload);
  usr := private.patient_user(new.patient_id);
  if usr is not null then perform private.rt_emit('me:' || usr, 'conversation', payload); end if;
  return null;
end;
$$;
create trigger rt_conversations after insert or update on public.conversations for each row execute function private.rt_conversations();

-- ------------------------------------------------------------------ triggers: handoffs
create or replace function private.rt_handoffs() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  pname text;
begin
  perform private.rt_emit('staff:desk', 'handoff', jsonb_build_object(
    'id', new.id, 'op', lower(tg_op), 'status', new.status, 'oldStatus', case when tg_op = 'UPDATE' then old.status end,
    'priority', new.priority, 'assignedStaffId', new.assigned_staff_id, 'conversationId', new.conversation_id));
  -- A new handoff always comes from a patient chat: alert the front desk.
  if tg_op = 'INSERT' then
    select full_name into pname from public.patients where id = new.patient_id;
    perform public.notify_staff('handoff', coalesce(pname, 'A patient') || ' needs a person', new.reason,
      '/staff/handoffs?id=' || new.id, new.priority);
  end if;
  return null;
end;
$$;
create trigger rt_handoffs after insert or update on public.handoffs for each row execute function private.rt_handoffs();

create or replace function private.rt_handoff_notes() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.rt_emit('staff:desk', 'handoff_note', jsonb_build_object('handoffId', new.handoff_id, 'staffId', new.staff_id));
  return null;
end;
$$;
create trigger rt_handoff_notes after insert on public.handoff_notes for each row execute function private.rt_handoff_notes();

-- ------------------------------------------------------------------ triggers: notifications
create or replace function private.rt_notifications() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  usr uuid := private.patient_user(new.patient_id);
begin
  if usr is null then return null; end if;
  if tg_op = 'INSERT' then
    perform private.rt_emit('me:' || usr, 'notification', jsonb_build_object(
      'id', new.id, 'patientId', new.patient_id, 'kind', new.kind, 'title', new.title, 'body', new.body,
      'href', new.href, 'read', new.read, 'createdAt', private.iso(new.created_at)));
  elsif new.read is distinct from old.read then
    perform private.rt_emit('me:' || usr, 'notifications_read', jsonb_build_object('id', new.id));
  end if;
  return null;
end;
$$;
create trigger rt_notifications after insert or update on public.notifications for each row execute function private.rt_notifications();

create or replace function private.rt_staff_notifications() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.rt_emit('me:' || new.staff_id, 'staff_notification', jsonb_build_object(
      'id', new.id, 'kind', new.kind, 'priority', new.priority, 'title', new.title, 'body', new.body,
      'href', new.href, 'read', new.read, 'createdAt', private.iso(new.created_at)));
  elsif new.read is distinct from old.read then
    perform private.rt_emit('me:' || new.staff_id, 'staff_notifications_read', jsonb_build_object('id', new.id));
  end if;
  return null;
end;
$$;
create trigger rt_staff_notifications after insert or update on public.staff_notifications for each row execute function private.rt_staff_notifications();

-- ------------------------------------------------------------------ triggers: appointments & availability
create or replace function private.rt_appointments() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  usr uuid := private.patient_user(new.patient_id);
  payload jsonb := jsonb_build_object(
    'id', new.id, 'op', lower(tg_op), 'status', new.status, 'oldStatus', case when tg_op = 'UPDATE' then old.status end,
    'doctorId', new.doctor_id, 'startsAt', private.iso(new.starts_at), 'source', new.source);
begin
  perform private.rt_emit('staff:all', 'appointment', payload);
  if usr is not null then perform private.rt_emit('me:' || usr, 'appointment', payload); end if;
  -- Public: only what changes slot availability, no patient data.
  if tg_op = 'INSERT' or new.status is distinct from old.status or new.starts_at is distinct from old.starts_at then
    perform private.rt_emit('availability', 'slots', jsonb_build_object('doctorId', new.doctor_id, 'startsAt', private.iso(new.starts_at)), false);
  end if;
  return null;
end;
$$;
create trigger rt_appointments after insert or update on public.appointments for each row execute function private.rt_appointments();

-- Schedule edits touch many rows at once: one event per statement is enough.
create or replace function private.rt_schedule() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.rt_emit('availability', case when tg_table_name = 'doctors' then 'doctors' else 'schedule' end, jsonb_build_object('table', tg_table_name), false);
  perform private.rt_emit('staff:all', case when tg_table_name = 'doctors' then 'doctors' else 'schedule' end, jsonb_build_object('table', tg_table_name));
  return null;
end;
$$;
create trigger rt_schedule_windows after insert or update or delete on public.schedule_windows for each statement execute function private.rt_schedule();
create trigger rt_time_off after insert or update or delete on public.time_off for each statement execute function private.rt_schedule();
create trigger rt_doctors after insert or update or delete on public.doctors for each statement execute function private.rt_schedule();

-- ------------------------------------------------------------------ triggers: staff-side data
create or replace function private.rt_patients() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.rt_emit('staff:desk', 'patients', jsonb_build_object('op', lower(tg_op)));
  return null;
end;
$$;
create trigger rt_patients after insert or update or delete on public.patients for each statement execute function private.rt_patients();

create or replace function private.rt_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.rt_emit('staff:all', 'audit', '{}'::jsonb);
  return null;
end;
$$;
create trigger rt_audit after insert on public.audit_logs for each statement execute function private.rt_audit();

create or replace function private.rt_documents() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  perform private.rt_emit('staff:admin', 'document', jsonb_build_object(
    'id', r.id, 'op', lower(tg_op), 'name', r.name, 'status', r.status,
    'oldStatus', case when tg_op = 'UPDATE' then old.status end, 'error', r.error));
  return null;
end;
$$;
create trigger rt_documents after insert or update or delete on public.documents for each row execute function private.rt_documents();

create or replace function private.rt_system_events() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.rt_emit('staff:admin', 'system', jsonb_build_object('id', new.id, 'op', 'insert', 'level', new.level, 'source', new.source, 'message', new.message));
    if new.level = 'error' then
      perform public.notify_staff('system', 'System problem: ' || new.source, new.message, '/staff/settings', 'high', array['admin']);
    end if;
  else
    perform private.rt_emit('staff:admin', 'system', jsonb_build_object('id', old.id, 'op', 'delete'));
  end if;
  return null;
end;
$$;
create trigger rt_system_events after insert or delete on public.system_events for each row execute function private.rt_system_events();

create or replace function private.rt_staff() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.rt_emit('staff:admin', 'team', jsonb_build_object('id', new.id));
  if tg_op = 'UPDATE' and (new.active is distinct from old.active or new.role is distinct from old.role) then
    perform private.rt_emit('me:' || new.id, 'account', jsonb_build_object('active', new.active, 'role', new.role));
  end if;
  return null;
end;
$$;
create trigger rt_staff after insert or update on public.staff for each row execute function private.rt_staff();
