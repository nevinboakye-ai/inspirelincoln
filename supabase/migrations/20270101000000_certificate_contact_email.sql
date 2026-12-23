-- =====================================================================
-- Certificates: an email address for people without an account
-- =====================================================================
-- Workshop leads and speakers known only from the website have a
-- certificate but no account, so no email address. The committee can now
-- add one, and the certificate email then reaches them too, with their
-- certificate attached. Only people who manage certificates can see or
-- change these addresses (the table is theirs alone under row-level
-- security, and the board below checks the same permission).
--
-- Run after 20261231100000_certificates_one_per_person.sql. Safe to run twice.
-- =====================================================================

alter table public.certificate_overrides
  add column if not exists email text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'certificate_overrides_email_check' and conrelid = 'public.certificate_overrides'::regclass) then
    alter table public.certificate_overrides
      add constraint certificate_overrides_email_check
      check (email is null or (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));
  end if;
end $$;

-- Sets (or, with null or blank, clears) the email address for someone
-- without an account. People with an account use the address they signed up with.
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
     and o.include is null and o.note is null and o.name is null and o.positions is null and o.email is null;
end $$;
revoke all on function public.set_certificate_email(text, text) from public, anon;
grant execute on function public.set_certificate_email(text, text) to authenticated;

-- Hand-made changes, as before, except that going back to "as recorded"
-- keeps an email address added for someone without an account.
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
    -- Back to as recorded, but an email address added for them stays.
    delete from public.certificate_overrides where edition_id = ed and holder = p_holder and email is null;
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

-- The committee's board, as before, with the address added for anyone
-- without an account (people with one: the address on their account).
create or replace function public.certificates_board()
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
    select x.holder, x.user_id, x.name, x.account_name, case when x.user_id is null then o.email else x.email end, x.roles, x.parts, x.positions, x.main_kind,
           x.checked_in_at, x.needs_check_in, x.override_include, x.override_note, o.name, o.positions,
           x.eligible, k.serial, k.issued_at
      from public.certificate_people() x
      left join public.certificates k on k.edition_id = ed and k.holder = x.holder
      left join public.certificate_overrides o on o.edition_id = ed and o.holder = x.holder
     order by lower(x.name), x.holder;
end $$;
revoke all on function public.certificates_board() from public, anon;
grant execute on function public.certificates_board() to authenticated;


-- ---------------------------------------------------------------------
-- An account for someone known only from the website
-- ---------------------------------------------------------------------
-- When the committee sends a speaker or workshop lead their certificate with
-- login details, the site makes them an account (with the service key) and
-- then calls this to hand it what the website knew: approved as a speaker,
-- named as printed, linked to their entry on the Speakers page, and given the
-- certificate (same number) and any changes made to it. Only for an account
-- the committee has just made, that has no certificate yet.
create or replace function public.link_certificate_account(p_holder text, p_user uuid)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  ed uuid := public.current_edition_id();
  k text := substr(p_holder, 3);
  pr public.profiles;
  o public.certificate_overrides;
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_holder !~ '^n:.+' then
    raise exception 'INVALID_HOLDER' using errcode = '22023';
  end if;
  select * into pr from public.profiles where id = p_user;
  if not found or pr.created_at < now() - interval '1 hour'
     or exists (select 1 from public.certificates c where c.edition_id = ed and c.holder = 'u:' || p_user::text and c.issued_at < now() - interval '1 hour') then
    raise exception 'NOT_NEW_ACCOUNT' using errcode = '22023';
  end if;
  select * into o from public.certificate_overrides where edition_id = ed and holder = p_holder;
  -- (Once the account exists, the website-only entry no longer shows in
  -- certificate_people, since the name now belongs to an account.)
  if not exists (select 1 from public.certificates c where c.edition_id = ed and c.holder = p_holder) then
    raise exception 'NOT_FOUND' using errcode = '22023';
  end if;

  -- Approved as a speaker (workshop leads too), named as printed on the
  -- certificate (the site makes the account with that name), which is also
  -- how the workshop and the Speakers page find them.
  perform set_config('inspire.roster_apply', 'on', true);
  update public.profiles
     set full_name = coalesce(o.name, full_name),
         account_type = case when account_type = 'delegate' then 'speaker'::public.account_type else account_type end,
         account_status = 'approved',
         review_note = 'Account made by the committee with their certificate',
         reviewed_at = now()
   where id = p_user;
  perform set_config('inspire.roster_apply', '', true);
  update public.speakers s set profile_id = p_user
   where s.profile_id is null and public.certificate_name_key(s.full_name) = k;

  -- The certificate keeps its number. Anything issued to the new account in
  -- the meantime makes way for it.
  delete from public.certificates c where c.edition_id = ed and c.holder = 'u:' || p_user::text;
  update public.certificates c set holder = 'u:' || p_user::text, user_id = p_user
   where c.edition_id = ed and c.holder = p_holder;
  -- Hand-made changes move across, except the name (now on the account) and the address (theirs now).
  delete from public.certificate_overrides where edition_id = ed and holder = 'u:' || p_user::text;
  if o.holder is not null then
    if o.include is not null or o.note is not null or o.positions is not null then
      insert into public.certificate_overrides (edition_id, holder, include, note, positions, updated_by, updated_at)
      values (ed, 'u:' || p_user::text, o.include, o.note, o.positions, auth.uid(), now());
    end if;
    delete from public.certificate_overrides where edition_id = ed and holder = p_holder;
  end if;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'certificates', p_user, jsonb_build_object('linked', p_holder));
  return 'u:' || p_user::text;
end $$;
revoke all on function public.link_certificate_account(text, uuid) from public, anon;
grant execute on function public.link_certificate_account(text, uuid) to authenticated;
