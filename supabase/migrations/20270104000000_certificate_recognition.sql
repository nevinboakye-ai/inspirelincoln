-- =====================================================================
-- Certificates: special recognition
-- =====================================================================
-- For someone whose contribution goes beyond the usual wording (Prof Danny
-- McLaughlin's support over the months of planning, say), the committee can
-- write the sentence their certificate carries and the paragraph of thanks
-- their email opens with. Their certificate becomes a Certificate of
-- Recognition, headed "Special Recognition". Clearing both puts it back.
--
-- The email paragraph is only for them: it isn't shown on the public check
-- page. Run after 20270102000000_certificate_titles.sql. Safe to run twice.
-- =====================================================================

alter table public.certificate_overrides
  add column if not exists recognition text,
  add column if not exists recognition_email text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'certificate_overrides_recognition_check' and conrelid = 'public.certificate_overrides'::regclass) then
    alter table public.certificate_overrides
      add constraint certificate_overrides_recognition_check
      check ((recognition is null or char_length(recognition) between 20 and 400)
         and (recognition_email is null or char_length(recognition_email) between 20 and 1500));
  end if;
end $$;

-- Sets (or, with null or blank, clears) someone's special recognition.
create or replace function public.set_certificate_recognition(p_holder text, p_text text, p_email text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  t text := nullif(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'), '');
  e text := nullif(btrim(coalesce(p_email, '')), '');
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_holder !~ '^(u|n):.+' then
    raise exception 'INVALID_HOLDER' using errcode = '22023';
  end if;
  if (t is not null and char_length(t) not between 20 and 400) or (e is not null and char_length(e) not between 20 and 1500) then
    raise exception 'INVALID_RECOGNITION' using errcode = '22023';
  end if;
  insert into public.certificate_overrides (edition_id, holder, recognition, recognition_email, updated_by, updated_at)
  values (ed, p_holder, t, e, auth.uid(), now())
  on conflict (edition_id, holder) do update
    set recognition = excluded.recognition, recognition_email = excluded.recognition_email,
        updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'certificates', null,
          jsonb_build_object('holder', p_holder, 'recognition', case when t is null and e is null then 'cleared' else 'set' end));
  delete from public.certificate_overrides o
   where o.edition_id = ed and o.holder = p_holder
     and o.include is null and o.note is null and o.name is null and o.positions is null and o.email is null
     and o.recognition is null and o.recognition_email is null;
end $$;
revoke all on function public.set_certificate_recognition(text, text, text) from public, anon;
grant execute on function public.set_certificate_recognition(text, text, text) to authenticated;

-- As before, except that clearing an address keeps a recognition.
create or replace function public.set_certificate_email(p_holder text, p_email text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  em text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_holder !~ '^n:.+' then
    raise exception 'HAS_ACCOUNT' using errcode = '22023';
  end if;
  if em is not null and (char_length(em) > 254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$') then
    raise exception 'INVALID_EMAIL' using errcode = '22023';
  end if;
  insert into public.certificate_overrides (edition_id, holder, email, updated_by, updated_at)
  values (ed, p_holder, em, auth.uid(), now())
  on conflict (edition_id, holder) do update
    set email = excluded.email, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'certificates', null, jsonb_build_object('holder', p_holder, 'email', case when em is null then 'cleared' else 'set' end));
  -- A row that now says nothing at all goes, so "changed by hand" stays accurate.
  delete from public.certificate_overrides o
   where o.edition_id = ed and o.holder = p_holder
     and o.include is null and o.note is null and o.name is null and o.positions is null and o.email is null
     and o.recognition is null and o.recognition_email is null;
end $$;
revoke all on function public.set_certificate_email(text, text) from public, anon;
grant execute on function public.set_certificate_email(text, text) to authenticated;

-- As before, except that going back to "as recorded" keeps a recognition.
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
    -- Back to as recorded, but an email address or special recognition stays.
    delete from public.certificate_overrides where edition_id = ed and holder = p_holder and email is null
       and recognition is null and recognition_email is null;
    update public.certificate_overrides
       set include = null, note = null, name = null, positions = null, updated_by = auth.uid(), updated_at = now()
     where edition_id = ed and holder = p_holder;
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

-- As before, with the recognition on the first part.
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
         public.certificate_titled_name(coalesce(nullif(btrim(p.certificate_name), ''), nullif(btrim(o.name), ''), nullif(btrim(s.full_name), ''), nullif(btrim(p.full_name), ''), g.website_name)),
         nullif(btrim(p.full_name), ''), p.email,
         case when p.id is null then '{}'::public.account_type[] else public.all_types(p.account_type, p.extra_types) end,
         -- Special recognition rides on the first part, so every page and
         -- email that shows the certificate has it.
         case when o.recognition is null and o.recognition_email is null then g.parts
              else jsonb_set(g.parts, '{0,detail}',
                             coalesce(nullif(g.parts -> 0 -> 'detail', 'null'::jsonb), '{}'::jsonb)
                             || jsonb_strip_nulls(jsonb_build_object('recognition', o.recognition, 'recognitionEmail', o.recognition_email)))
         end,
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
           and public.certificate_titled_name(coalesce(nullif(btrim(p.certificate_name), ''), nullif(btrim(o.name), ''), nullif(btrim(s.full_name), ''), nullif(btrim(p.full_name), ''), g.website_name)) is not null
    from grouped g
    left join public.profiles p on p.id = g.user_id
    left join lateral (select sp.full_name from public.speakers sp where sp.profile_id = p.id order by sp.published desc, sp.sort limit 1) s on true
    left join public.registrations r on r.user_id = g.user_id and r.edition_id = (select id from ed)
    left join public.certificate_overrides o on o.holder = g.holder and o.edition_id = (select id from ed)
$$;
revoke all on function public.certificate_people() from public, anon, authenticated;

-- As before, without the email paragraph, which is only for them.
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
    'parts', (select coalesce(jsonb_agg(p #- '{detail,citation}' #- '{detail,recognitionEmail}'), '[]'::jsonb) from jsonb_array_elements(x.parts) p));
end $$;
revoke all on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Prof Danny McLaughlin, in the words the committee approved. Only if his
-- certificate has no recognition yet, so later edits on the board stand.
-- ---------------------------------------------------------------------
insert into public.certificate_overrides (edition_id, holder, recognition, recognition_email, updated_at)
select public.current_edition_id(), x.holder,
       'as **INSPIRE Staff Lead**, played a major role in making the **INSPIRE Lincoln 2026 National Medical Research Conference** possible, supporting the organising committee throughout the months of planning',
       'INSPIRE Lincoln 2026 simply would not have happened without you. Over the months of planning you supported us at every step, and your backing is what made it possible for us to bring a national conference to Lincoln Medical School. On behalf of everyone on the committee, thank you. It''s a real pleasure to present you with a Certificate of Recognition.',
       now()
  from public.certificate_people() x
 where public.certificate_name_key(x.name) = 'danny mclaughlin'
 limit 1
on conflict (edition_id, holder) do update
  set recognition = coalesce(public.certificate_overrides.recognition, excluded.recognition),
      recognition_email = coalesce(public.certificate_overrides.recognition_email, excluded.recognition_email),
      updated_at = now();
