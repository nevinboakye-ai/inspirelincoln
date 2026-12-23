-- =====================================================================
-- Certificates for everyone who came on the day.
--
--   * Who gets one is worked out from what's already recorded, never
--     typed in by hand:
--       attendance    delegates and presenters who were checked in
--       presentation  each oral or poster presentation someone gave
--                     (anyone marked "Didn't present" is left out)
--       award         each prize from Committee dashboard > Presenters page
--       judge         judges
--       speaker       keynote speakers (from the programme)
--       workshop      each workshop someone led (named as its facilitator,
--                     or on its session in the programme)
--     Only people who were checked in get certificates. The committee can
--     issue someone's certificates anyway (a judge who was never scanned
--     in, say) or hold them back, with a note, on Committee dashboard >
--     Certificates.
--   * Each certificate gets a number the first time it's issued, like
--     IL26-ATT-K7MQ-2XRPH, and keeps it. The last character is a check
--     character, so a mistyped number is spotted straight away. Numbers
--     use an alphabet without look-alikes (no 0, 1, I or O).
--   * A new site switch, "Certificates" (certificates), starts OFF. Until
--     it's on, people see that theirs are being prepared, and nobody can
--     download or verify one. The committee can see and download
--     everyone's at any time.
--   * A new permission, "Certificates" (manage_certificates), starts with
--     the executive committee and above.
--   * People can choose how their name is printed (certificate_name), for
--     example to add "Dr" or an accent their account doesn't have.
--   * Anyone can check a certificate number on /verify once certificates
--     are released. It shows only what's printed on the certificate.
--
-- Needs 20261227000000_presenter_no_shows_and_winners.sql first.
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Permission and switch
-- ---------------------------------------------------------------------
insert into public.access_capabilities (key, label, description, sort) values
  ('manage_certificates', 'Certificates', 'See and download everyone''s certificates before they''re released, issue or hold back someone''s certificates, and release them.', 60)
on conflict (key) do update set label = excluded.label, description = excluded.description, sort = excluded.sort;

insert into public.access_rules (account_type, capability, allowed)
select t.account_type::public.account_type, 'manage_certificates',
       t.account_type in ('executive_committee', 'vice_president', 'president')
  from (select unnest(enum_range(null::public.account_type))::text as account_type) t
on conflict do nothing;

insert into public.site_switches (key, enabled) values ('certificates', false) on conflict do nothing;

create or replace function public.certificates_released()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.site_switches where key = 'certificates'), false)
$$;
grant execute on function public.certificates_released() to anon, authenticated;

create or replace function public.can_manage_certificates()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_access('manage_certificates') or public.is_site_owner()
$$;
grant execute on function public.can_manage_certificates() to authenticated;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists certificate_name text;
alter table public.profiles drop constraint if exists profiles_certificate_name_length;
alter table public.profiles add constraint profiles_certificate_name_length
  check (certificate_name is null or char_length(btrim(certificate_name)) between 2 and 80);

-- Someone the committee has issued certificates to anyway, or held them back from.
create table if not exists public.certificate_overrides (
  edition_id uuid not null references public.editions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  include boolean not null,
  note text check (note is null or char_length(note) <= 200),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (edition_id, user_id)
);
alter table public.certificate_overrides enable row level security;
drop policy if exists "certificate overrides: managers" on public.certificate_overrides;
create policy "certificate overrides: managers" on public.certificate_overrides
  for all using (public.can_manage_certificates()) with check (public.can_manage_certificates());
grant select, insert, update, delete on public.certificate_overrides to authenticated;
drop trigger if exists certificate_overrides_audit on public.certificate_overrides;
create trigger certificate_overrides_audit after insert or update or delete on public.certificate_overrides
  for each row execute function public.audit_row_change();

-- The number given to each certificate, kept for good once issued. Read
-- only through the functions below.
create table if not exists public.certificates (
  edition_id uuid not null references public.editions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('attendance', 'presentation', 'award', 'judge', 'speaker', 'workshop', 'committee')),
  -- Which one, when someone can have several: 'oral' or 'poster' for
  -- presentations and prizes, the workshop's id for workshops.
  ref text not null default '',
  serial text not null unique check (serial ~ '^IL[0-9]{2}-[A-Z]{3}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}$'),
  issued_at timestamptz not null default now(),
  primary key (edition_id, user_id, kind, ref)
);
alter table public.certificates drop constraint if exists certificates_kind_check;
alter table public.certificates add constraint certificates_kind_check
  check (kind in ('attendance', 'presentation', 'award', 'judge', 'speaker', 'workshop', 'committee'));
alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;

-- ---------------------------------------------------------------------
-- Numbers
-- ---------------------------------------------------------------------
-- The check character: a running sum over the kind code and the eight
-- random characters. src/lib/certificates/serial.ts does the same.
create or replace function public.certificate_check_char(body text)
returns text language plpgsql immutable as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  s int := 0;
  i int;
begin
  for i in 1..char_length(body) loop
    s := (s * 31 + strpos(alphabet, substr(body, i, 1)) - 1 + 7) % 32;
  end loop;
  return substr(alphabet, s + 1, 1);
end $$;

create or replace function public.certificate_kind_code(k text)
returns text language sql immutable as $$
  select case k
    when 'attendance' then 'ATT'
    when 'presentation' then 'PRE'
    when 'award' then 'AWD'
    when 'judge' then 'JDG'
    when 'speaker' then 'SPK'
    when 'workshop' then 'WSL'
    when 'committee' then 'COM'
  end
$$;

create or replace function public.new_certificate_serial(k text, yr int)
returns text language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := public.certificate_kind_code(k);
  b bytea;
  body text;
  out text;
begin
  loop
    b := extensions.gen_random_bytes(8);
    body := '';
    for i in 0..7 loop
      body := body || substr(alphabet, (get_byte(b, i) & 31) + 1, 1);
    end loop;
    out := format('IL%s-%s-%s-%s%s', lpad((yr % 100)::text, 2, '0'), code, substr(body, 1, 4), substr(body, 5, 4),
                  public.certificate_check_char(code || body));
    exit when not exists (select 1 from public.certificates c where c.serial = out);
  end loop;
  return out;
end $$;
revoke all on function public.new_certificate_serial(text, int) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Who gets which certificate
-- ---------------------------------------------------------------------
-- Names compared without titles, punctuation or case, so "Prof. Jane
-- O'Neil" matches "Jane ONeil". Mirrors nameKey() in src/lib/speaker-roles.ts.
create or replace function public.certificate_name_key(t text)
returns text language sql immutable as $$
  select coalesce(string_agg(w, ' ' order by n), '')
    from regexp_split_to_table(regexp_replace(lower(coalesce(t, '')), '[^a-z\s]', '', 'g'), '\s+') with ordinality as x(w, n)
   where w <> '' and w not in ('dr', 'prof', 'professor', 'mr', 'mrs', 'ms', 'miss', 'mx', 'sir')
$$;

-- Every certificate anyone could have for the current conference, with
-- whether it's issued. Internal: read through the functions below.
drop function if exists public.certificate_candidates();
create function public.certificate_candidates()
returns table (
  user_id uuid,
  kind text,
  ref text,
  name text,
  account_name text,
  email text,
  roles public.account_type[],
  detail jsonb,
  checked_in_at timestamptz,
  override_include boolean,
  override_note text,
  eligible boolean
)
language sql stable security definer set search_path = public as $$
  with ed as (
    select public.current_edition_id() as id
  ),
  people as (
    select p.id, btrim(p.full_name) as full_name, p.email, nullif(btrim(p.certificate_name), '') as certificate_name,
           nullif(btrim(p.committee_position), '') as committee_position,
           public.all_types(p.account_type, p.extra_types) as types,
           r.checked_in_at, o.include, o.note,
           s.id as speaker_id, nullif(btrim(s.full_name), '') as speaker_name, s.session_type
      from public.profiles p
      cross join ed
      left join public.registrations r on r.user_id = p.id and r.edition_id = ed.id
      left join public.certificate_overrides o on o.user_id = p.id and o.edition_id = ed.id
      left join public.speakers s on s.profile_id = p.id
     where p.account_status <> 'declined'
  ),
  keynotes as (
    select pe.id,
           (select se.title
              from public.session_speakers ss
              join public.sessions se on se.id = ss.session_id
             where ss.speaker_id = pe.speaker_id and se.category = 'keynote' and se.edition_id = (select id from ed)
             order by se.starts_at nulls last, se.sort
             limit 1) as title
      from people pe
     where 'speaker' = any(pe.types)
       and pe.speaker_id is not null
       and (pe.session_type = 'keynote'
            or exists (select 1 from public.session_speakers ss join public.sessions se on se.id = ss.session_id
                        where ss.speaker_id = pe.speaker_id and se.category = 'keynote' and se.edition_id = (select id from ed)))
  ),
  led as (
    select pe.id, w.id as workshop_id, w.number, w.title
      from people pe
      join public.workshops w on w.edition_id = (select id from ed)
     where 'speaker' = any(pe.types)
       and (
         exists (
           select 1 from regexp_split_to_table(coalesce(w.facilitator, ''), '\s*(,|&|\mand\M)\s*', 'i') f
            where public.certificate_name_key(f) <> ''
              and public.certificate_name_key(f) in (public.certificate_name_key(pe.full_name), public.certificate_name_key(pe.speaker_name))
         )
         or exists (
           select 1 from public.session_speakers ss join public.sessions se on se.id = ss.session_id
            where ss.speaker_id = pe.speaker_id and se.workshop_id = w.id
         )
       )
  ),
  presented as (
    select c.id, c.kind, c.presentation_title, c.award, c.citation
      from public.student_presenter_candidates() c
     where not c.no_show
  ),
  raw as (
    select pe.id, 'attendance'::text as kind, ''::text as ref, '{}'::jsonb as detail
      from people pe
     where pe.types && array['delegate', 'oral_presenter', 'poster_presenter', 'oral_waitlist']::public.account_type[]
    union all
    select x.id, 'presentation', x.kind, jsonb_build_object('presentation', x.kind, 'title', x.presentation_title)
      from presented x
    union all
    select x.id, 'award', x.kind, jsonb_build_object('presentation', x.kind, 'title', x.presentation_title, 'award', x.award, 'citation', x.citation)
      from presented x
     where x.award is not null
    union all
    select pe.id, 'judge', '', '{}'::jsonb
      from people pe
     where 'judge' = any(pe.types)
    union all
    select k.id, 'speaker', '', jsonb_build_object('title', k.title, 'keynote', true)
      from keynotes k
    union all
    select l.id, 'workshop', l.workshop_id::text, jsonb_build_object('title', l.title, 'number', l.number)
      from led l
    union all
    -- The organising committee: the executive and every team. The most
    -- senior team they're on is printed, with their position if they have one.
    select pe.id, 'committee', '',
           jsonb_build_object(
             'team', (select t::text
                        from unnest(array['president', 'vice_president', 'executive_committee', 'academic_team', 'publicity_team',
                                          'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[]) with ordinality as o(t, n)
                       where t = any(pe.types)
                       order by n limit 1),
             'position', pe.committee_position)
      from people pe
     where pe.types && array['president', 'vice_president', 'executive_committee', 'academic_team', 'publicity_team',
                             'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[]
    union all
    -- A speaker the programme doesn't place in a keynote or a workshop
    -- still spoke on the day.
    select pe.id, 'speaker', '', jsonb_build_object('keynote', false)
      from people pe
     where 'speaker' = any(pe.types)
       and not exists (select 1 from keynotes k where k.id = pe.id)
       and not exists (select 1 from led l where l.id = pe.id)
  )
  select pe.id, r.kind, r.ref,
         coalesce(pe.certificate_name, pe.speaker_name, pe.full_name),
         pe.full_name, pe.email, pe.types, r.detail, pe.checked_in_at, pe.include, pe.note,
         -- The committee ran the day (often without being scanned in), so their
         -- certificates don't wait on check-in; everyone else's do.
         case when r.kind = 'committee' then coalesce(pe.include, true)
              else coalesce(pe.include, pe.checked_in_at is not null) end
           and coalesce(pe.certificate_name, pe.speaker_name, pe.full_name) is not null
    from raw r
    join people pe on pe.id = r.id
$$;
revoke all on function public.certificate_candidates() from public, anon, authenticated;

-- Gives a number to every issued certificate that doesn't have one yet,
-- for one person or (with null) everyone.
create or replace function public.issue_certificate_numbers(p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  yr int := coalesce((select year from public.editions where id = ed), extract(year from now())::int);
  c record;
begin
  if ed is null then return; end if;
  for c in
    select x.user_id, x.kind, x.ref
      from public.certificate_candidates() x
     where x.eligible and (p_user is null or x.user_id = p_user)
       and not exists (select 1 from public.certificates k
                        where k.edition_id = ed and k.user_id = x.user_id and k.kind = x.kind and k.ref = x.ref)
  loop
    insert into public.certificates (edition_id, user_id, kind, ref, serial)
    values (ed, c.user_id, c.kind, c.ref, public.new_certificate_serial(c.kind, yr))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.issue_certificate_numbers(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- What people and the committee read
-- ---------------------------------------------------------------------
-- Your own certificates. Numbers only once they're released.
create or replace function public.my_certificates()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  released boolean := public.certificates_released();
  ed uuid := public.current_edition_id();
begin
  if me is null then
    raise exception 'NOT_SIGNED_IN' using errcode = '42501';
  end if;
  perform public.issue_certificate_numbers(me);
  return jsonb_build_object(
    'released', released,
    'checked_in', exists (select 1 from public.registrations r where r.user_id = me and r.edition_id = ed and r.checked_in_at is not null),
    'certificate_name', (select certificate_name from public.profiles where id = me),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'kind', x.kind, 'ref', x.ref, 'name', x.name, 'detail', x.detail, 'eligible', x.eligible,
               'serial', case when released and x.eligible then k.serial end,
               'issued_at', case when released and x.eligible then k.issued_at end)
             order by array_position(array['award', 'presentation', 'speaker', 'workshop', 'judge', 'committee', 'attendance'], x.kind), x.ref)
        from public.certificate_candidates() x
        left join public.certificates k on k.edition_id = ed and k.user_id = x.user_id and k.kind = x.kind and k.ref = x.ref
       where x.user_id = me
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.my_certificates() from public, anon;
grant execute on function public.my_certificates() to authenticated;

-- Everyone's, for the committee, including people who weren't checked in.
drop function if exists public.certificates_board();
create function public.certificates_board()
returns table (
  user_id uuid,
  kind text,
  ref text,
  name text,
  account_name text,
  email text,
  roles public.account_type[],
  detail jsonb,
  checked_in_at timestamptz,
  override_include boolean,
  override_note text,
  eligible boolean,
  serial text,
  issued_at timestamptz
)
language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.issue_certificate_numbers(null);
  return query
    select x.user_id, x.kind, x.ref, x.name, x.account_name, x.email, x.roles, x.detail, x.checked_in_at,
           x.override_include, x.override_note, x.eligible, k.serial, k.issued_at
      from public.certificate_candidates() x
      left join public.certificates k
        on k.edition_id = public.current_edition_id() and k.user_id = x.user_id and k.kind = x.kind and k.ref = x.ref
     order by lower(x.name), x.user_id,
              array_position(array['award', 'presentation', 'speaker', 'workshop', 'judge', 'committee', 'attendance'], x.kind), x.ref;
end $$;
revoke all on function public.certificates_board() from public, anon;
grant execute on function public.certificates_board() to authenticated;

-- One certificate, to draw or download. Its owner once released, or the
-- committee at any time. Null when there's no such certificate or it isn't
-- yours to see.
create or replace function public.certificate_by_serial(p_serial text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  k public.certificates;
  x record;
  manager boolean := public.can_manage_certificates();
begin
  if auth.uid() is null then return null; end if;
  select * into k from public.certificates c where c.serial = upper(btrim(p_serial));
  if not found or k.edition_id is distinct from public.current_edition_id() then return null; end if;
  if not manager and (k.user_id <> auth.uid() or not public.certificates_released()) then return null; end if;
  select * into x from public.certificate_candidates() c
   where c.user_id = k.user_id and c.kind = k.kind and c.ref = k.ref;
  if not found or (not x.eligible and not manager) then return null; end if;
  return jsonb_build_object(
    'serial', k.serial, 'issued_at', k.issued_at, 'user_id', k.user_id, 'kind', k.kind, 'ref', k.ref,
    'name', x.name, 'detail', x.detail, 'eligible', x.eligible, 'released', public.certificates_released(),
    'mine', k.user_id = auth.uid());
end $$;
revoke all on function public.certificate_by_serial(text) from public, anon;
grant execute on function public.certificate_by_serial(text) to authenticated;

-- Anyone can check a number once certificates are released. Only what's
-- printed on the certificate comes back.
create or replace function public.verify_certificate(p_serial text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  k public.certificates;
  x record;
begin
  if not public.certificates_released() then
    return jsonb_build_object('status', 'not_released');
  end if;
  select * into k from public.certificates c where c.serial = upper(btrim(coalesce(p_serial, '')));
  if not found or k.edition_id is distinct from public.current_edition_id() then
    return jsonb_build_object('status', 'not_found');
  end if;
  select * into x from public.certificate_candidates() c
   where c.user_id = k.user_id and c.kind = k.kind and c.ref = k.ref;
  if not found or not x.eligible then
    return jsonb_build_object('status', 'withdrawn');
  end if;
  return jsonb_build_object(
    'status', 'valid', 'serial', k.serial, 'kind', k.kind, 'name', x.name, 'issued_at', k.issued_at,
    'detail', x.detail - 'citation');
end $$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Changes
-- ---------------------------------------------------------------------
create or replace function public.set_certificates_released(p_on boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_on then perform public.issue_certificate_numbers(null); end if;
  insert into public.site_switches (key, enabled, updated_by, updated_at)
  values ('certificates', p_on, auth.uid(), now())
  on conflict (key) do update set enabled = excluded.enabled, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), case when p_on then 'release' else 'withhold' end, 'certificates', null, '{}'::jsonb);
  return p_on;
end $$;
revoke all on function public.set_certificates_released(boolean) from public, anon;
grant execute on function public.set_certificates_released(boolean) to authenticated;

-- Issue someone's certificates anyway (true), hold them back (false) or go
-- back to the check-in record (null).
create or replace function public.set_certificate_override(p_user uuid, p_include boolean, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_include is null then
    delete from public.certificate_overrides where edition_id = ed and user_id = p_user;
  else
    insert into public.certificate_overrides (edition_id, user_id, include, note, updated_by, updated_at)
    values (ed, p_user, p_include, nullif(btrim(p_note), ''), auth.uid(), now())
    on conflict (edition_id, user_id) do update
      set include = excluded.include, note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    if p_include then perform public.issue_certificate_numbers(p_user); end if;
  end if;
end $$;
revoke all on function public.set_certificate_override(uuid, boolean, text) from public, anon;
grant execute on function public.set_certificate_override(uuid, boolean, text) to authenticated;

-- How your name is printed. Null goes back to the name on your account.
create or replace function public.set_my_certificate_name(p_name text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  v text := nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
begin
  if auth.uid() is null then
    raise exception 'NOT_SIGNED_IN' using errcode = '42501';
  end if;
  if v is not null and (char_length(v) not between 2 and 80 or v !~ '^[[:alpha:]][[:alpha:] .''’-]*[[:alpha:].]$') then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;
  update public.profiles set certificate_name = v where id = auth.uid();
  return v;
end $$;
revoke all on function public.set_my_certificate_name(text) from public, anon;
grant execute on function public.set_my_certificate_name(text) to authenticated;
