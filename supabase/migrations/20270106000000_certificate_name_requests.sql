-- Certificate names become requests the committee approves.
--
-- Until now anyone could change the name printed on their own certificate
-- straight away, which would let someone print a certificate in the name of
-- a person who wasn't there. Now:
--   * set_my_certificate_name() files a request instead (going back to the
--     name on their account, or cancelling, still takes effect at once);
--   * once certificates are released, renaming yourself on your profile
--     doesn't change your certificate either: it keeps the name it had and
--     the new one waits as a request;
--   * certificate_name_requests() lists what's waiting, and
--     review_certificate_name() approves or declines one (committee only,
--     recorded in the audit log).
-- Safe to run more than once.

alter table public.profiles
  add column if not exists certificate_name_requested text,
  add column if not exists certificate_name_requested_at timestamptz;

-- Their own certificate name: a request, or straight back to their account name.
drop function if exists public.set_my_certificate_name(text);
create function public.set_my_certificate_name(p_name text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  v text := nullif(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), '');
  cur text;
begin
  if me is null then
    raise exception 'NOT_SIGNED_IN' using errcode = '42501';
  end if;
  if v is not null and (char_length(v) not between 2 and 80 or v !~ '^[[:alpha:]][[:alpha:] .''’-]*[[:alpha:].]$') then
    raise exception 'INVALID_NAME' using errcode = '22023';
  end if;
  select certificate_name into cur from public.profiles where id = me;
  if v is null then
    -- Back to the name on their account, and nothing waiting.
    update public.profiles set certificate_name = null, certificate_name_requested = null, certificate_name_requested_at = null where id = me;
    return 'reset';
  end if;
  if v = coalesce(cur, (select c.name from public.certificate_people() c where c.user_id = me limit 1)) then
    -- What's printed already: nothing to ask for.
    update public.profiles set certificate_name_requested = null, certificate_name_requested_at = null where id = me;
    return 'unchanged';
  end if;
  update public.profiles set certificate_name_requested = v, certificate_name_requested_at = now() where id = me;
  return 'requested';
end $$;
revoke all on function public.set_my_certificate_name(text) from public, anon;
grant execute on function public.set_my_certificate_name(text) to authenticated;

-- Withdraw a request they made.
create or replace function public.cancel_my_certificate_name_request()
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_SIGNED_IN' using errcode = '42501';
  end if;
  update public.profiles set certificate_name_requested = null, certificate_name_requested_at = null where id = auth.uid();
end $$;
revoke all on function public.cancel_my_certificate_name_request() from public, anon;
grant execute on function public.cancel_my_certificate_name_request() to authenticated;

-- Renaming yourself on your profile after release: the certificate keeps its
-- name, and the new one waits for the committee. Changes that only touch a
-- title, capitals or spacing go straight through, as do the committee's own edits.
create or replace function public.pin_certificate_name()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  printed text;
begin
  if new.full_name is not distinct from old.full_name then
    return new;
  end if;
  if auth.uid() is distinct from new.id or not public.certificates_released() then
    return new;
  end if;
  if public.certificate_name_key(new.full_name) = public.certificate_name_key(old.full_name) then
    return new;
  end if;
  if new.certificate_name is null then
    select c.name into printed from public.certificate_people() c where c.user_id = old.id limit 1;
    if printed is null then
      return new; -- no certificate, nothing to protect
    end if;
    new.certificate_name := printed;
  end if;
  if public.certificate_name_key(new.full_name) <> public.certificate_name_key(new.certificate_name) then
    new.certificate_name_requested := btrim(new.full_name);
    new.certificate_name_requested_at := now();
  end if;
  return new;
end $$;
drop trigger if exists pin_certificate_name on public.profiles;
create trigger pin_certificate_name before update of full_name on public.profiles
  for each row execute function public.pin_certificate_name();

-- What's waiting, for the committee.
create or replace function public.certificate_name_requests()
returns table (user_id uuid, holder text, printed text, account_name text, email text, requested text, requested_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  return query
    select p.id, 'u:' || p.id::text, coalesce(c.name, p.certificate_name, p.full_name), p.full_name, p.email,
           p.certificate_name_requested, p.certificate_name_requested_at
      from public.profiles p
      left join lateral (select x.name from public.certificate_people() x where x.user_id = p.id limit 1) c on true
     where p.certificate_name_requested is not null
     order by p.certificate_name_requested_at;
end $$;
revoke all on function public.certificate_name_requests() from public, anon;
grant execute on function public.certificate_name_requests() to authenticated;

-- Approve (the requested name is printed from now on) or decline (it isn't).
create or replace function public.review_certificate_name(p_user uuid, p_approve boolean)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  req text;
begin
  if auth.uid() is null or not public.can_manage_certificates() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  select certificate_name_requested into req from public.profiles where id = p_user;
  if req is null then
    raise exception 'NO_REQUEST' using errcode = '22023';
  end if;
  update public.profiles
     set certificate_name = case when p_approve then req else certificate_name end,
         certificate_name_requested = null,
         certificate_name_requested_at = null
   where id = p_user;
  insert into public.audit_events (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'update', 'certificates', null,
          jsonb_build_object('holder', 'u:' || p_user::text, 'name_request', case when p_approve then 'approved' else 'declined' end, 'name', req));
end $$;
revoke all on function public.review_certificate_name(uuid, boolean) from public, anon;
grant execute on function public.review_certificate_name(uuid, boolean) to authenticated;

-- As before, with the name waiting for approval.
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
    'certificate_name_requested', (select certificate_name_requested from public.profiles where id = me),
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
