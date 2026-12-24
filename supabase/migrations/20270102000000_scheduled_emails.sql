-- =====================================================================
-- Scheduled emails.
--
--   * Anything sent from Dashboard, Email (group emails, emails to one
--     person, deadline reminders and the certificates email) can be
--     scheduled for a date and time instead of being sent straight away.
--   * The form is kept exactly as it was filled in. At the chosen time
--     the website sends it as the person who scheduled it, just as if
--     they had pressed Send then: the recipients are worked out again,
--     so anyone who joined a group in the meantime gets it too, and
--     anyone who was unticked still doesn't.
--   * Only the server (the secret key) can pick up a due email or mark
--     one as sent, and it picks each one up once only, so an email can
--     never go out twice.
-- =====================================================================

create table if not exists public.scheduled_emails (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('group', 'direct', 'reminder', 'certificates')),
  send_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'failed', 'cancelled')),
  -- The form as it was filled in, as [name, value] pairs.
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  -- Shown in the list of scheduled emails.
  subject text not null,
  audience text not null default '',
  recipient_count integer,
  -- Sent as this person, with their name and role in the sign-off.
  send_as uuid references public.profiles(id) on delete set null,
  send_as_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  -- What happened, in the same words the Send button would have shown.
  result text,
  delivered integer,
  cancelled_by uuid references public.profiles(id) on delete set null,
  cancelled_at timestamptz
);

create index if not exists scheduled_emails_due on public.scheduled_emails (send_at) where status = 'scheduled';
create index if not exists scheduled_emails_recent on public.scheduled_emails (coalesce(finished_at, cancelled_at, created_at) desc);

alter table public.scheduled_emails enable row level security;

drop policy if exists "scheduled emails: senders read" on public.scheduled_emails;
create policy "scheduled emails: senders read" on public.scheduled_emails
  for select using (public.has_access('send_email'));

-- New ones are always sent as the person scheduling them.
drop policy if exists "scheduled emails: senders add" on public.scheduled_emails;
create policy "scheduled emails: senders add" on public.scheduled_emails
  for insert with check (
    public.has_access('send_email') and status = 'scheduled'
    and send_as = auth.uid() and created_by = auth.uid()
  );

-- Changing one that hasn't gone yet makes it yours: it's then sent as you.
drop policy if exists "scheduled emails: senders change" on public.scheduled_emails;
create policy "scheduled emails: senders change" on public.scheduled_emails
  for update using (public.has_access('send_email') and status = 'scheduled')
  with check (public.has_access('send_email') and status = 'scheduled' and send_as = auth.uid() and updated_by = auth.uid());

grant select, insert, update on public.scheduled_emails to authenticated;

drop trigger if exists scheduled_emails_audit on public.scheduled_emails;
create trigger scheduled_emails_audit after insert or update on public.scheduled_emails
  for each row execute function public.audit_row_change();

-- When the server last looked for due emails, so the page can say the
-- sender is working (or warn that it isn't).
create table if not exists public.scheduled_email_heartbeat (
  id integer primary key default 1 check (id = 1),
  checked_at timestamptz not null default now()
);
alter table public.scheduled_email_heartbeat enable row level security;
drop policy if exists "scheduled email heartbeat: senders read" on public.scheduled_email_heartbeat;
create policy "scheduled email heartbeat: senders read" on public.scheduled_email_heartbeat
  for select using (public.has_access('send_email'));
grant select on public.scheduled_email_heartbeat to authenticated;
grant select on public.scheduled_email_heartbeat to service_role;
grant select, insert, update on public.scheduled_emails to service_role;

-- Cancel one that hasn't gone yet. False if it had already started.
create or replace function public.cancel_scheduled_email(p_id uuid)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if auth.uid() is null or not public.has_access('send_email') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  update public.scheduled_emails
     set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), updated_at = now()
   where id = p_id and status = 'scheduled';
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.cancel_scheduled_email(uuid) from public, anon;
grant execute on function public.cancel_scheduled_email(uuid) to authenticated;

-- The server picks up the next due email (or, with p_id, that one now),
-- marking it as sending in the same step so nothing else can. Anything
-- stuck as sending for 20 minutes is marked failed rather than retried,
-- since some of it may already have gone.
create or replace function public.claim_scheduled_email(p_id uuid default null)
returns setof public.scheduled_emails
language plpgsql volatile security definer set search_path = public as $$
begin
  insert into public.scheduled_email_heartbeat (id, checked_at) values (1, now())
    on conflict (id) do update set checked_at = excluded.checked_at;

  update public.scheduled_emails
     set status = 'failed', finished_at = now(), updated_at = now(),
         result = 'It stopped part-way through sending, so some people may already have it. Check Sent before sending it again.'
   where status = 'sending' and started_at < now() - interval '20 minutes';

  return query
    update public.scheduled_emails s
       set status = 'sending', started_at = now(), updated_at = now()
     where s.id = (
       select id from public.scheduled_emails
        where status = 'scheduled' and (case when p_id is null then send_at <= now() else id = p_id end)
        order by send_at, created_at
        limit 1
        for update skip locked)
    returning s.*;
end $$;
revoke all on function public.claim_scheduled_email(uuid) from public, anon, authenticated;
grant execute on function public.claim_scheduled_email(uuid) to service_role;

-- Records how it went. Only for one that's sending.
create or replace function public.finish_scheduled_email(p_id uuid, p_ok boolean, p_result text, p_delivered integer)
returns void language sql volatile security definer set search_path = public as $$
  update public.scheduled_emails
     set status = case when p_ok then 'sent' else 'failed' end,
         result = left(p_result, 2000), delivered = p_delivered,
         finished_at = now(), updated_at = now()
   where id = p_id and status = 'sending';
$$;
revoke all on function public.finish_scheduled_email(uuid, boolean, text, integer) from public, anon, authenticated;
grant execute on function public.finish_scheduled_email(uuid, boolean, text, integer) to service_role;
