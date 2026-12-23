-- =====================================================================
-- Certificates: one per person.
--
-- Replaces the one-certificate-per-role model from
-- 20261231000000_certificates.sql (run that first). Certificates hadn't
-- been released, so nothing anyone downloaded is lost; numbers given out
-- in previews are replaced.
--
--   * Everyone gets a single certificate that names every part they
--     played: a committee member who presented gets one certificate
--     saying both, and nobody gets "delegate" on top of a bigger role.
--   * Only delegates and presenters need to have been checked in. Judges,
--     speakers, workshop leads and the committee were all there, so theirs
--     are issued without it.
--   * Workshop leads and speakers who never made an account get a
--     certificate from what's on the website (the workshop's facilitator
--     line, the Speakers page and the programme). The committee downloads
--     theirs from Committee dashboard > Certificates and passes it on.
--   * The committee can set the positions printed for a committee member
--     (for example "Vice President" and "Academic Lead"), the printed name
--     for someone without an account, and issue or hold back anyone's.
--   * Seeds the extra positions agreed for 2026 (see the end of the file).
--
-- Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
-- One row per person, keyed by "holder": 'u:<account id>' for someone with
-- an account, 'n:<name key>' for someone known only from the website.
-- The previous version's tables are replaced (their numbers were only ever
-- previews); a second run leaves this version's alone.
do $$
begin
  if to_regclass('public.certificates') is not null and not exists (
    select 1 from information_schema.columns where table_schema = 'public' and table_name = 'certificates' and column_name = 'holder') then
    drop table public.certificates cascade;
  end if;
  if to_regclass('public.certificate_overrides') is not null and not exists (
    select 1 from information_schema.columns where table_schema = 'public' and table_name = 'certificate_overrides' and column_name = 'holder') then
    alter table public.certificate_overrides rename to certificate_overrides_v1;
  end if;
end $$;

create table if not exists public.certificates (
  edition_id uuid not null references public.editions (id) on delete cascade,
  holder text not null check (holder ~ '^(u|n):.+'),
  user_id uuid references public.profiles (id) on delete cascade,
  serial text not null unique check (serial ~ '^IL[0-9]{2}-[A-Z]{3}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}$'),
  issued_at timestamptz not null default now(),
  primary key (edition_id, holder)
);
alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;

-- The committee's changes to one person's certificate.
create table if not exists public.certificate_overrides (
  edition_id uuid not null references public.editions (id) on delete cascade,
  holder text not null check (holder ~ '^(u|n):.+'),
  -- true: issue even though they weren't checked in. false: hold back. null: the usual rule.
  include boolean,
  note text check (note is null or char_length(note) <= 200),
  -- The name to print, for someone without an account (people with one choose their own).
  name text check (name is null or char_length(btrim(name)) between 2 and 80),
  -- Committee positions to print, in order. Null: from their profile.
  positions text[] check (positions is null or cardinality(positions) <= 4),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (edition_id, holder)
);
alter table public.certificate_overrides enable row level security;
drop policy if exists "certificate overrides: managers" on public.certificate_overrides;
create policy "certificate overrides: managers" on public.certificate_overrides
  for all using (public.can_manage_certificates()) with check (public.can_manage_certificates());
grant select, insert, update, delete on public.certificate_overrides to authenticated;

-- Keep anything the committee already issued or held back by hand.
do $$
begin
  if to_regclass('public.certificate_overrides_v1') is not null then
    insert into public.certificate_overrides (edition_id, holder, include, note, updated_by, updated_at)
    select edition_id, 'u:' || user_id::text, include, note, updated_by, updated_at
      from public.certificate_overrides_v1
    on conflict (edition_id, holder) do nothing;
    drop table public.certificate_overrides_v1 cascade;
  end if;
end $$;

-- The previous version's functions.
drop function if exists public.certificate_candidates();
drop function if exists public.issue_certificate_numbers(uuid);
drop function if exists public.certificates_board();
drop function if exists public.set_certificate_override(uuid, boolean, text);

-- ---------------------------------------------------------------------
-- Every part anyone played, one row each
-- ---------------------------------------------------------------------
-- A keynote session title worth printing (not a placeholder such as "Keynote speaker 1").
create or replace function public.certificate_talk_title(t text)
returns text language sql immutable as $$
  select case when btrim(coalesce(t, '')) ~* '^(keynote|keynote speaker|speaker|talk|session|tbc|tba|to be confirmed|to be announced)\s*[0-9]*$' then null
              else nullif(btrim(t), '') end
$$;

create or replace function public.certificate_parts()
returns table (holder text, user_id uuid, kind text, ref text, detail jsonb, website_name text)
language sql stable security definer set search_path = public as $$
  with ed as (
    select public.current_edition_id() as id
  ),
  people as (
    select p.id, btrim(p.full_name) as full_name, nullif(btrim(p.committee_position), '') as committee_position,
           public.all_types(p.account_type, p.extra_types) as types,
           s.id as speaker_id, nullif(btrim(s.full_name), '') as speaker_name, s.session_type
      from public.profiles p
      left join public.speakers s on s.profile_id = p.id
     where p.account_status <> 'declined'
  ),
  -- Every name that belongs to an account, so the website-only lists skip them.
  account_keys as (
    select pe.id, public.certificate_name_key(pe.full_name) as k from people pe where public.certificate_name_key(pe.full_name) <> ''
    union
    select pe.id, public.certificate_name_key(pe.speaker_name) from people pe where public.certificate_name_key(pe.speaker_name) <> ''
  ),
  keynote_sessions as (
    select ss.speaker_id, se.title, se.starts_at, se.sort
      from public.session_speakers ss
      join public.sessions se on se.id = ss.session_id
     where se.category = 'keynote' and se.edition_id = (select id from ed)
  ),
  -- Workshop facilitators, one row per name on each workshop's facilitator line.
  facilitators as (
    select w.id as workshop_id, w.number, w.title, btrim(f) as name, public.certificate_name_key(f) as k
      from public.workshops w
      cross join lateral regexp_split_to_table(coalesce(w.facilitator, ''), '\s*(,|&|;|\mand\M)\s*', 'i') f
     where w.edition_id = (select id from ed) and w.published
       and public.certificate_name_key(f) <> ''
  ),
  led as (
    -- Accounts: named as facilitator, or on the workshop's session in the programme.
    select distinct on (pe.id, w.id) pe.id, w.id as workshop_id, w.number, w.title
      from people pe
      join public.workshops w on w.edition_id = (select id from ed) and w.published
     where exists (select 1 from facilitators f join account_keys a on a.k = f.k where f.workshop_id = w.id and a.id = pe.id)
        or exists (select 1 from public.session_speakers ss join public.sessions se on se.id = ss.session_id
                    where ss.speaker_id = pe.speaker_id and se.workshop_id = w.id)
  ),
  presented as (
    select c.id, c.kind, c.presentation_title, c.award, c.citation
      from public.student_presenter_candidates() c
     where not c.no_show
  ),
  committee_types as (
    select array['president', 'vice_president', 'executive_committee', 'academic_team', 'publicity_team',
                 'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[] as t
  ),
  account_parts as (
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
    select pe.id, 'speaker', '',
           jsonb_build_object('keynote', true,
                              'title', (select public.certificate_talk_title(k.title) from keynote_sessions k
                                         where k.speaker_id = pe.speaker_id order by k.starts_at nulls last, k.sort limit 1))
      from people pe
     where 'speaker' = any(pe.types) and pe.speaker_id is not null
       and (pe.session_type = 'keynote' or exists (select 1 from keynote_sessions k where k.speaker_id = pe.speaker_id))
    union all
    select l.id, 'workshop', l.workshop_id::text, jsonb_build_object('title', l.title, 'number', l.number)
      from led l
    union all
    -- A speaker the programme doesn't place in a keynote or a workshop still spoke on the day.
    select pe.id, 'speaker', '', jsonb_build_object('keynote', false)
      from people pe
     where 'speaker' = any(pe.types)
       and not (pe.speaker_id is not null and (pe.session_type = 'keynote' or exists (select 1 from keynote_sessions k where k.speaker_id = pe.speaker_id)))
       and not exists (select 1 from led l where l.id = pe.id)
    union all
    select pe.id, 'committee', '',
           jsonb_build_object(
             'team', (select t::text
                        from unnest((select t from committee_types)) with ordinality as o(t, n)
                       where t = any(pe.types)
                       order by n limit 1),
             'position', pe.committee_position)
      from people pe
     where pe.types && (select t from committee_types)
  ),
  -- People known only from the website.
  website_speakers as (
    select s.id, btrim(s.full_name) as name, public.certificate_name_key(s.full_name) as k, s.session_type
      from public.speakers s
     where s.profile_id is null and s.published and public.certificate_name_key(s.full_name) <> ''
       and not exists (select 1 from account_keys a where a.k = public.certificate_name_key(s.full_name))
       and (s.session_type = 'keynote'
            or exists (select 1 from public.session_speakers ss join public.sessions se on se.id = ss.session_id
                        where ss.speaker_id = s.id and se.edition_id = (select id from ed)))
  ),
  website_parts as (
    select f.k, f.name, 'workshop'::text as kind, f.workshop_id::text as ref, jsonb_build_object('title', f.title, 'number', f.number) as detail
      from facilitators f
     where not exists (select 1 from account_keys a where a.k = f.k)
    union all
    select s.k, s.name, 'speaker', '',
           jsonb_build_object('keynote', true,
                              'title', (select public.certificate_talk_title(k.title) from keynote_sessions k
                                         where k.speaker_id = s.id order by k.starts_at nulls last, k.sort limit 1))
      from website_speakers s
     where s.session_type = 'keynote' or exists (select 1 from keynote_sessions k where k.speaker_id = s.id)
    union all
    select s.k, s.name, 'speaker', '', jsonb_build_object('keynote', false)
      from website_speakers s
     where not (s.session_type = 'keynote' or exists (select 1 from keynote_sessions k where k.speaker_id = s.id))
       and not exists (select 1 from facilitators f where f.k = s.k)
  )
  select 'u:' || a.id::text, a.id, a.kind, a.ref, a.detail, null::text
    from account_parts a
  union all
  -- The Speakers page names people with their title ("Dr"), so prefer it.
  select 'n:' || w.k, null::uuid, w.kind, w.ref, w.detail,
         coalesce((select s.name from website_speakers s where s.k = w.k limit 1), w.name)
    from website_parts w
$$;
revoke all on function public.certificate_parts() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- One row per person
-- ---------------------------------------------------------------------
create or replace function public.certificate_people()
returns table (
  holder text,
  user_id uuid,
  name text,
  account_name text,
  email text,
  roles public.account_type[],
  parts jsonb,
  positions text[],
  main_kind text,
  checked_in_at timestamptz,
  needs_check_in boolean,
  override_include boolean,
  override_note text,
  eligible boolean
)
language sql stable security definer set search_path = public as $$
  with ed as (select public.current_edition_id() as id),
  grouped as (
    select x.holder, (array_agg(x.user_id))[1] as user_id, max(x.website_name) as website_name,
           jsonb_agg(jsonb_build_object('kind', x.kind, 'ref', x.ref, 'detail', x.detail)
                     order by array_position(array['award', 'presentation', 'speaker', 'workshop', 'judge', 'committee', 'attendance'], x.kind), x.ref) as parts,
           (array_agg(x.kind order by array_position(array['award', 'presentation', 'speaker', 'workshop', 'judge', 'committee', 'attendance'], x.kind)))[1] as main_kind,
           -- Delegates and presenters need to have been checked in; everyone else was working on the day.
           bool_and(x.kind in ('attendance', 'presentation', 'award')) as needs_check_in
      from public.certificate_parts() x
     group by x.holder
  )
  select g.holder, g.user_id,
         coalesce(nullif(btrim(p.certificate_name), ''), nullif(btrim(o.name), ''), nullif(btrim(s.full_name), ''), nullif(btrim(p.full_name), ''), g.website_name),
         nullif(btrim(p.full_name), ''), p.email,
         case when p.id is null then '{}'::public.account_type[] else public.all_types(p.account_type, p.extra_types) end,
         g.parts,
         case when g.parts @> '[{"kind": "committee"}]' then
           coalesce(o.positions,
                    case when p.committee_position is not null and btrim(p.committee_position) <> '' then array[btrim(p.committee_position)]
                         when p.account_type = 'president' then array['President']
                         when p.account_type = 'vice_president' then array['Vice President']
                         else '{}'::text[] end)
         else '{}'::text[] end,
         g.main_kind,
         r.checked_in_at,
         g.needs_check_in,
         o.include, o.note,
         coalesce(o.include, not g.needs_check_in or r.checked_in_at is not null)
           and coalesce(nullif(btrim(p.certificate_name), ''), nullif(btrim(o.name), ''), nullif(btrim(s.full_name), ''), nullif(btrim(p.full_name), ''), g.website_name) is not null
    from grouped g
    left join public.profiles p on p.id = g.user_id
    left join lateral (select sp.full_name from public.speakers sp where sp.profile_id = p.id order by sp.published desc, sp.sort limit 1) s on true
    left join public.registrations r on r.user_id = g.user_id and r.edition_id = (select id from ed)
    left join public.certificate_overrides o on o.holder = g.holder and o.edition_id = (select id from ed)
$$;
revoke all on function public.certificate_people() from public, anon, authenticated;

-- Gives a number to everyone issued a certificate who hasn't one yet: one
-- account (p_user), or (with null) everyone.
create or replace function public.issue_certificate_numbers(p_user uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  yr int := coalesce((select year from public.editions where id = ed), extract(year from now())::int);
  c record;
begin
  if ed is null then return; end if;
  for c in
    select x.holder, x.user_id, x.main_kind
      from public.certificate_people() x
     where x.eligible and (p_user is null or x.user_id = p_user)
       and not exists (select 1 from public.certificates k where k.edition_id = ed and k.holder = x.holder)
  loop
    insert into public.certificates (edition_id, holder, user_id, serial)
    values (ed, c.holder, c.user_id, public.new_certificate_serial(c.main_kind, yr))
    on conflict do nothing;
  end loop;
end $$;
revoke all on function public.issue_certificate_numbers(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- What people and the committee read
-- ---------------------------------------------------------------------
-- Your own certificate (items holds it, or nothing). Its number only once released.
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
               'holder', x.holder, 'kind', x.main_kind, 'name', x.name, 'parts', x.parts, 'positions', to_jsonb(x.positions),
               'eligible', x.eligible, 'needs_check_in', x.needs_check_in,
               'serial', case when released and x.eligible then k.serial end,
               'issued_at', case when released and x.eligible then k.issued_at end))
        from public.certificate_people() x
        left join public.certificates k on k.edition_id = ed and k.holder = x.holder
       where x.user_id = me
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.my_certificates() from public, anon;
grant execute on function public.my_certificates() to authenticated;

-- Everyone, for the committee, including people who weren't checked in.
create function public.certificates_board()
returns table (
  holder text,
  user_id uuid,
  name text,
  account_name text,
  email text,
  roles public.account_type[],
  parts jsonb,
  positions text[],
  main_kind text,
  checked_in_at timestamptz,
  needs_check_in boolean,
  override_include boolean,
  override_note text,
  override_name text,
  override_positions text[],
  eligible boolean,
  serial text,
  issued_at timestamptz
)
language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  perform public.issue_certificate_numbers(null);
  return query
    select x.holder, x.user_id, x.name, x.account_name, x.email, x.roles, x.parts, x.positions, x.main_kind,
           x.checked_in_at, x.needs_check_in, x.override_include, x.override_note, o.name, o.positions,
           x.eligible, k.serial, k.issued_at
      from public.certificate_people() x
      left join public.certificates k on k.edition_id = ed and k.holder = x.holder
      left join public.certificate_overrides o on o.edition_id = ed and o.holder = x.holder
     order by lower(x.name), x.holder;
end $$;
revoke all on function public.certificates_board() from public, anon;
grant execute on function public.certificates_board() to authenticated;

-- One certificate, to draw or download: its owner once released, the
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
  if not manager and (k.user_id is distinct from auth.uid() or not public.certificates_released()) then return null; end if;
  select * into x from public.certificate_people() c where c.holder = k.holder;
  if not found or (not x.eligible and not manager) then return null; end if;
  return jsonb_build_object(
    'serial', k.serial, 'issued_at', k.issued_at, 'holder', k.holder, 'user_id', k.user_id, 'kind', x.main_kind,
    'name', x.name, 'parts', x.parts, 'positions', to_jsonb(x.positions), 'eligible', x.eligible,
    'released', public.certificates_released(), 'mine', k.user_id is not distinct from auth.uid() and k.user_id is not null);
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
  select * into x from public.certificate_people() c where c.holder = k.holder;
  if not found or not x.eligible then
    return jsonb_build_object('status', 'withdrawn');
  end if;
  return jsonb_build_object(
    'status', 'valid', 'serial', k.serial, 'kind', x.main_kind, 'name', x.name, 'issued_at', k.issued_at,
    'positions', to_jsonb(x.positions),
    'parts', (select coalesce(jsonb_agg(p #- '{detail,citation}'), '[]'::jsonb) from jsonb_array_elements(x.parts) p));
end $$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Changes
-- ---------------------------------------------------------------------
-- Issue (true), hold back (false) or follow the usual rule (null) for one
-- person, with an optional note, printed name (people without an account)
-- and committee positions. Null name or positions: as recorded.
create or replace function public.set_certificate_override(p_holder text, p_include boolean, p_note text, p_name text, p_positions text[])
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  pos text[] := (select array_agg(btrim(x) order by n) from unnest(p_positions) with ordinality as u(x, n) where btrim(coalesce(x, '')) <> '');
  nm text := nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_holder !~ '^(u|n):.+' then
    raise exception 'INVALID_HOLDER' using errcode = '22023';
  end if;
  if nm is not null and (char_length(nm) not between 2 and 80 or nm !~ '^[[:alpha:]][[:alpha:] .''’-]*[[:alpha:].]$') then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;
  if pos is not null and (cardinality(pos) > 4 or exists (select 1 from unnest(pos) x where char_length(x) > 60)) then
    raise exception 'INVALID_POSITIONS' using errcode = '22023';
  end if;
  if p_include is null and nullif(btrim(coalesce(p_note, '')), '') is null and nm is null and pos is null then
    delete from public.certificate_overrides where edition_id = ed and holder = p_holder;
  else
    insert into public.certificate_overrides (edition_id, holder, include, note, name, positions, updated_by, updated_at)
    values (ed, p_holder, p_include, nullif(btrim(coalesce(p_note, '')), ''), nm, pos, auth.uid(), now())
    on conflict (edition_id, holder) do update
      set include = excluded.include, note = excluded.note, name = excluded.name, positions = excluded.positions,
          updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'certificates', null,
          jsonb_build_object('holder', p_holder, 'include', p_include, 'name', nm, 'positions', to_jsonb(pos)));
  perform public.issue_certificate_numbers(case when p_holder like 'u:%' then substr(p_holder, 3)::uuid end);
end $$;
revoke all on function public.set_certificate_override(text, boolean, text, text, text[]) from public, anon;
grant execute on function public.set_certificate_override(text, boolean, text, text, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- The extra positions agreed for 2026
-- ---------------------------------------------------------------------
-- Matched by first name among committee accounts, and only where exactly
-- one account matches. Change them on Committee dashboard > Certificates.
do $$
declare
  ed uuid := public.current_edition_id();
  s record;
  hit uuid;
  n int;
begin
  if ed is null then return; end if;
  for s in
    select * from (values
      ('nevin', array['Vice President', 'Academic Lead']::text[], false),
      ('haneen', array['Publicity Lead']::text[], true),
      ('faiza', array['Logistics Lead']::text[], true),
      ('abeeram', array['Treasurer', 'Finance Lead']::text[], false)
    ) v(first_name, positions, keep_profile)
  loop
    select count(*), (array_agg(p.id))[1] into n, hit
      from public.profiles p
     where lower(split_part(btrim(p.full_name), ' ', 1)) = s.first_name
       and public.all_types(p.account_type, p.extra_types) && array['president', 'vice_president', 'executive_committee', 'academic_team',
             'publicity_team', 'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[];
    if n = 1 and not exists (select 1 from public.certificate_overrides o where o.edition_id = ed and o.holder = 'u:' || hit::text and o.positions is not null) then
      insert into public.certificate_overrides (edition_id, holder, positions)
      select ed, 'u:' || hit::text,
             case when s.keep_profile then
               (select array_agg(x order by o) from (
                  select x, min(o) as o from unnest(array_remove(array[nullif(btrim(p.committee_position), '')], null) || s.positions) with ordinality as u(x, o)
                   group by x) d)
             else s.positions end
        from public.profiles p where p.id = hit
      on conflict (edition_id, holder) do update set positions = excluded.positions;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
