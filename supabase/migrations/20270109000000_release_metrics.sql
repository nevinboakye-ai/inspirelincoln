-- =====================================================================
-- Release metrics: how the certificates and the post-conference booklet
-- are being used, for the committee.
--
--   * content_events: one row each time someone
--       booklet       opens the reader (view), reaches a page (page) or
--                     downloads the PDF (download)
--       certificate   opens their own certificate (view), downloads it
--                     (download), opens it to print (print), copies its
--                     number (copy) or adds it to LinkedIn (linkedin);
--                     or anyone checks a number on /verify (verify)
--   * Counted the same privacy-friendly way as page views (see
--     20261124000000_activity_and_metrics.sql): no cookies, the visitor is
--     a one-way hash with a salt that changes every day, raw IP addresses
--     are never stored, and Do Not Track and Global Privacy Control are
--     honoured. Certificate events by their owner also keep the owner's
--     account, so the committee can see who has and hasn't picked theirs
--     up. They go when the account is deleted.
--   * The same thing done twice by the same visitor within ten minutes
--     counts once (a double tap, a reload, a PDF viewer asking twice).
--   * Nothing is counted while the booklet or certificates are switched off
--     (only the committee can see them then), and the committee looking at
--     someone else's certificate isn't counted.
--   * Kept for 13 months, like page views.
--   * release_metrics(days): everything Committee dashboard > Release
--     metrics shows. For the platform dashboard and certificate managers;
--     the list of people who haven't opened theirs is for certificate
--     managers only.
--
-- Needs 20270107000000_booklet_release.sql first. Safe to run more than once.
-- =====================================================================

create table if not exists public.content_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  item text not null check (item in ('booklet', 'certificate')),
  action text not null check (action in ('view', 'page', 'download', 'print', 'copy', 'linkedin', 'verify')),
  -- Booklet: the page, from 1.
  page smallint check (page is null or page between 1 and 999),
  -- Certificate: its number.
  serial text check (serial is null or char_length(serial) <= 30),
  -- Certificate events by its owner: who. Null otherwise.
  user_id uuid references public.profiles (id) on delete cascade,
  -- A /verify check by the certificate's own owner (not someone else checking it).
  own boolean not null default false,
  visitor text not null,
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  country text check (char_length(country) <= 2),
  referrer text check (char_length(referrer) <= 200),
  signed_in boolean not null default false,
  check (item = 'certificate' or (action in ('view', 'page', 'download') and serial is null and user_id is null))
);
create index if not exists content_events_item_at_idx on public.content_events (item, at);
create index if not exists content_events_visitor_idx on public.content_events (visitor, at);
create index if not exists content_events_user_idx on public.content_events (user_id) where user_id is not null;
alter table public.content_events enable row level security;
revoke all on public.content_events from anon, authenticated;
-- No policies: written and read only through the functions below.

create or replace function public.record_content_event(
  p_item text, p_action text, p_serial text, p_page integer,
  p_device text, p_country text, p_referrer text, p_ident text, p_signed_in boolean default false
)
returns void language plpgsql volatile security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  s text;
  v text;
  owner uuid;
  uid uuid := auth.uid();
  mine boolean := false;
  pg smallint;
begin
  if p_item = 'booklet' then
    if p_action not in ('view', 'page', 'download') then return; end if;
    if not coalesce((select enabled from public.site_switches where key = 'booklet_release'), false) then return; end if;
    if p_action = 'page' then
      if p_page is null or p_page < 1 or p_page > 999 then return; end if;
      pg := p_page;
    end if;
    p_serial := null;
  elsif p_item = 'certificate' then
    if p_action not in ('view', 'download', 'print', 'copy', 'linkedin', 'verify') then return; end if;
    if not public.certificates_released() then return; end if;
    p_serial := upper(btrim(coalesce(p_serial, '')));
    select k.user_id into owner from public.certificates k where k.serial = p_serial;
    if not found then return; end if;
    mine := uid is not null and owner is not distinct from uid;
    -- Only the owner's own use of their certificate counts; checks on /verify count from anyone.
    if p_action <> 'verify' and not mine then return; end if;
  else
    return;
  end if;

  -- Today's salt, shared with page views.
  select salt into s from public.analytics_salts where day = today;
  if s is null then
    insert into public.analytics_salts (day, salt) values (today, gen_random_uuid()::text || gen_random_uuid()::text)
      on conflict (day) do nothing;
    select salt into s from public.analytics_salts where day = today;
    delete from public.content_events where at < now() - interval '13 months';
  end if;
  v := encode(sha256(convert_to(s || '|' || coalesce(p_ident, ''), 'UTF8')), 'hex');

  if exists (
    select 1 from public.content_events e
     where e.visitor = v and e.at > now() - interval '10 minutes'
       and e.item = p_item and e.action = p_action
       and e.serial is not distinct from nullif(p_serial, '')
       and e.page is not distinct from pg
  ) then
    return;
  end if;

  insert into public.content_events (item, action, page, serial, user_id, own, visitor, device, country, referrer, signed_in)
  values (
    p_item, p_action, pg, nullif(p_serial, ''),
    case when mine and p_action <> 'verify' then uid end,
    mine and p_action = 'verify',
    v,
    case when p_device in ('mobile', 'tablet', 'desktop') then p_device else 'desktop' end,
    case when p_country ~ '^[A-Z]{2}$' then p_country end,
    nullif(left(lower(p_referrer), 200), ''),
    coalesce(p_signed_in, false) or uid is not null
  );
end $$;
revoke all on function public.record_content_event(text, text, text, integer, text, text, text, text, boolean) from public;
grant execute on function public.record_content_event(text, text, text, integer, text, text, text, text, boolean) to anon, authenticated;

-- Everything the Release metrics page shows. Days are UK days.
create or replace function public.release_metrics(p_days integer default 30)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  d integer := greatest(1, least(coalesce(p_days, 30), 400));
  since timestamptz := date_trunc('day', now() at time zone 'Europe/London') at time zone 'Europe/London' - make_interval(days => d - 1);
  prev timestamptz := since - make_interval(days => d);
  ed uuid := public.current_edition_id();
  managers boolean := public.can_manage_certificates();
  pages integer;
  out jsonb;
begin
  if auth.uid() is null or not (public.can_manage_platform() or managers) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  -- Make sure everyone who should have a number has one, as the certificates page does.
  perform public.issue_certificate_numbers(null);

  create temporary table if not exists release_metrics_people (holder text, user_id uuid, name text, email text, main_kind text, serial text) on commit drop;
  truncate release_metrics_people;
  insert into release_metrics_people
  select x.holder, x.user_id, x.name, x.email, x.main_kind, k.serial
    from public.certificate_people() x
    join public.certificates k on k.edition_id = ed and k.holder = x.holder
   where x.eligible;

  pages := coalesce((select max(page) from public.content_events where item = 'booklet' and action = 'page'), 0);

  with e as (
    select *, (at at time zone 'Europe/London')::date as day from public.content_events where at >= prev
  ),
  b as (select * from e where item = 'booklet' and at >= since),
  bo as (select * from e where item = 'booklet' and at < since),
  c as (select * from e where item = 'certificate' and at >= since),
  co as (select * from e where item = 'certificate' and at < since),
  -- A reader: one visitor on one day who opened the booklet or turned to a page.
  readers as (select day, visitor, count(distinct page) filter (where action = 'page') pages_seen from b where action in ('view', 'page') group by day, visitor),
  -- Owners' use of their certificate, all time (certificates are released once).
  owned as (
    select ce.user_id, ce.action, ce.at
      from public.content_events ce
      join release_metrics_people pp on pp.user_id = ce.user_id
     where ce.item = 'certificate' and ce.user_id is not null
  )
  select jsonb_build_object(
    'days', d,
    'booklet', jsonb_build_object(
      'released', coalesce((select enabled from public.site_switches where key = 'booklet_release'), false),
      'views', (select count(*) from b where action = 'view'),
      'readers', (select count(*) from readers),
      'downloads', (select count(*) from b where action = 'download'),
      'downloaders', (select count(distinct (day, visitor)) from b where action = 'download'),
      'prev_readers', (select count(distinct (day, visitor)) from bo where action in ('view', 'page')),
      'prev_downloads', (select count(*) from bo where action = 'download'),
      'pages_per_reader', coalesce((select round(avg(pages_seen), 1) from readers where pages_seen > 0), 0),
      'signed_in_readers', (select count(distinct (day, visitor)) from b where action in ('view', 'page') and signed_in),
      'all_time', jsonb_build_object(
        'views', (select count(*) from public.content_events where item = 'booklet' and action = 'view'),
        'downloads', (select count(*) from public.content_events where item = 'booklet' and action = 'download')
      ),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('day', g.day, 'readers', coalesce(r.n, 0), 'downloads', coalesce(dl.n, 0)) order by g.day)
          from (select generate_series((since at time zone 'Europe/London')::date, (now() at time zone 'Europe/London')::date, interval '1 day')::date as day) g
          left join (select day, count(*) n from readers group by day) r on r.day = g.day
          left join (select day, count(*) n from b where action = 'download' group by day) dl on dl.day = g.day
      ), '[]'::jsonb),
      -- How far people read: for each page, how many readers reached it.
      'reach', coalesce((
        select jsonb_agg(jsonb_build_object('page', g.p, 'readers', coalesce(r.n, 0)) order by g.p)
          from generate_series(1, pages) g(p)
          left join (select page, count(distinct (day, visitor)) n from b where action = 'page' group by page) r on r.page = g.p
      ), '[]'::jsonb),
      'devices', coalesce((
        select jsonb_agg(x order by x.readers desc) from (
          select device, count(distinct (day, visitor)) readers from b where action in ('view', 'page', 'download') group by device
        ) x
      ), '[]'::jsonb),
      'referrers', coalesce((
        select jsonb_agg(x order by x.readers desc) from (
          select coalesce(referrer, 'Direct or unknown') source, count(distinct (day, visitor)) readers
            from b where action in ('view', 'download') group by 1 order by 2 desc limit 8
        ) x
      ), '[]'::jsonb)
    ),
    'certificates', jsonb_build_object(
      'released', public.certificates_released(),
      'people', (select count(*) from release_metrics_people),
      'with_account', (select count(*) from release_metrics_people where user_id is not null),
      'opened', (select count(distinct user_id) from owned),
      'downloaded', (select count(distinct user_id) from owned where action in ('download', 'print')),
      'linkedin', (select count(distinct user_id) from owned where action = 'linkedin'),
      'views', (select count(*) from c where action = 'view'),
      'downloads', (select count(*) from c where action = 'download'),
      'prints', (select count(*) from c where action = 'print'),
      'prev_downloads', (select count(*) from co where action in ('download', 'print')),
      'verifications', (select count(*) from c where action = 'verify' and not own),
      'prev_verifications', (select count(*) from co where action = 'verify' and not own),
      'verified_certificates', (select count(distinct serial) from public.content_events where item = 'certificate' and action = 'verify' and not own),
      'first_open_hours', (
        select round((percentile_cont(0.5) within group (order by extract(epoch from f.first - k.issued_at) / 3600))::numeric, 1)
          from (select user_id, min(at) first from owned group by user_id) f
          join public.certificates k on k.edition_id = ed and k.user_id = f.user_id
         where f.first >= k.issued_at
      ),
      'series', coalesce((
        select jsonb_agg(jsonb_build_object('day', g.day, 'opened', coalesce(o.n, 0), 'downloads', coalesce(dl.n, 0), 'verifications', coalesce(v.n, 0)) order by g.day)
          from (select generate_series((since at time zone 'Europe/London')::date, (now() at time zone 'Europe/London')::date, interval '1 day')::date as day) g
          left join (select day, count(distinct user_id) n from c where user_id is not null group by day) o on o.day = g.day
          left join (select day, count(*) n from c where action in ('download', 'print') group by day) dl on dl.day = g.day
          left join (select day, count(*) n from c where action = 'verify' and not own group by day) v on v.day = g.day
      ), '[]'::jsonb),
      'kinds', coalesce((
        select jsonb_agg(x order by x.people desc) from (
          select pp.main_kind kind, count(*) people,
                 count(*) filter (where exists (select 1 from owned o where o.user_id = pp.user_id)) opened,
                 count(*) filter (where exists (select 1 from owned o where o.user_id = pp.user_id and o.action in ('download', 'print'))) downloaded
            from release_metrics_people pp group by pp.main_kind
        ) x
      ), '[]'::jsonb),
      'verify_sources', coalesce((
        select jsonb_agg(x order by x.checks desc) from (
          select coalesce(referrer, 'Direct or unknown') source, count(*) checks
            from c where action = 'verify' and not own group by 1 order by 2 desc limit 8
        ) x
      ), '[]'::jsonb),
      -- Who hasn't opened theirs yet, to nudge. Certificate managers only.
      'not_opened', case when managers then coalesce((
        select jsonb_agg(jsonb_build_object('name', pp.name, 'email', pp.email, 'kind', pp.main_kind, 'serial', pp.serial) order by lower(pp.name))
          from release_metrics_people pp
         where pp.user_id is not null and not exists (select 1 from owned o where o.user_id = pp.user_id)
      ), '[]'::jsonb) end
    )
  ) into out;
  return out;
end $$;
revoke all on function public.release_metrics(integer) from public, anon;
grant execute on function public.release_metrics(integer) to authenticated;
