-- =====================================================================
-- No-shows and prize winners on the public Presenters page.
--
--   * Some presenters confirmed they'd come but didn't present. The
--     committee can now mark them "Didn't present" on Committee dashboard
--     > Presenters page. They disappear from the public Presenters page
--     (and their photo stops being public), but nothing else about them
--     changes: their account, submissions, marks and attendance stay as
--     they are, and they come back if the mark is taken off.
--   * The committee can also award prizes: a winner, runner-up or highly
--     commended for the best oral presentation and the best poster, with
--     an optional line from the judges. Winners are shown first on the
--     Presenters page with a card of their own.
--   * Anyone with the "Judging results" permission (and the site owner)
--     can make these changes. Visitors only ever see the result.
--   * Needs 20261226000000_public_poster_presenters.sql first. Safe to run
--     more than once.
-- =====================================================================

create table if not exists public.presenter_outcomes (
  edition_id uuid not null references public.editions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('oral', 'poster')),
  -- Confirmed they'd come but didn't present: left off the public page.
  no_show boolean not null default false,
  award text check (award in ('winner', 'runner_up', 'highly_commended')),
  -- An optional line from the judges, shown on the winner's card.
  citation text check (citation is null or char_length(citation) <= 200),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (edition_id, user_id, kind),
  constraint presenter_outcomes_no_award_for_no_show check (not (no_show and award is not null))
);

comment on table public.presenter_outcomes is
  'After the conference: presenters who did not present (hidden from the public Presenters page) and prize winners.';

alter table public.presenter_outcomes enable row level security;
drop policy if exists "presenter outcomes: managers read" on public.presenter_outcomes;
drop policy if exists "presenter outcomes: managers write" on public.presenter_outcomes;
create policy "presenter outcomes: managers read" on public.presenter_outcomes
  for select using (public.can_manage_judging());
create policy "presenter outcomes: managers write" on public.presenter_outcomes
  for all using (public.can_manage_judging()) with check (public.can_manage_judging());
grant select, insert, update, delete on public.presenter_outcomes to authenticated;

-- Everyone who could be on the Presenters page, whether or not they're shown
-- right now, with what the committee decided about them. Internal: visitors
-- read public_student_presenters() and the committee presenter_outcomes_board().
drop function if exists public.student_presenter_candidates();
create function public.student_presenter_candidates()
returns table (
  id uuid,
  kind text,
  full_name text,
  institution text,
  year_of_study text,
  presentation_title text,
  bio text,
  avatar_path text,
  room_name text,
  talk int,
  ord bigint,
  self_listed boolean,
  no_show boolean,
  award text,
  citation text
)
language sql stable security definer set search_path = public as $$
  with shown as (
    select p.*
      from public.profiles p
     where p.account_status = 'approved'
       and nullif(btrim(p.full_name), '') is not null
       and not exists (select 1 from public.abstract_not_accepted n where n.email = lower(p.email))
  ),
  base as (
    -- Oral presenters: placed in an oral presentation room, in running order.
    select p.id, 'oral'::text as kind, btrim(p.full_name) as full_name, p.institution, p.year_of_study,
           coalesce(nullif(btrim(p.presentation_title), ''),
                    (select s2.title from public.presentation_submissions s2
                      where s2.user_id = p.id and s2.kind = 'slides' order by s2.version desc limit 1)) as presentation_title,
           nullif(btrim(p.bio), '') as bio, p.avatar_path,
           regexp_replace(rm.name, '\s*\([^)]*\)', '', 'g') as room_name, o.position as talk,
           row_number() over (order by s.starts_at nulls last, s.sort, o.position) as ord,
           (p.network_listed and p.public_oral_listed) as self_listed
      from public.oral_allocations o
      join shown p on lower(p.email) = o.email
      join public.sessions s on s.id = o.session_id
      left join public.rooms rm on rm.id = s.room_id
     where o.edition_id = public.current_edition_id()
       and o.session_id is not null
       and p.account_type <> 'oral_waitlist'
       and 'oral_presenter' = any(public.all_types(p.account_type, p.extra_types))
    union all
    -- Poster presenters, by name.
    select p.id, 'poster'::text, btrim(p.full_name), p.institution, p.year_of_study,
           coalesce((select nullif(btrim(s2.title), '') from public.presentation_submissions s2
                      where s2.user_id = p.id and s2.kind = 'poster' order by s2.version desc limit 1),
                    case when not ('oral_presenter' = any(public.all_types(p.account_type, p.extra_types)))
                         then nullif(btrim(p.presentation_title), '') end),
           nullif(btrim(p.bio), ''), p.avatar_path, null::text, null::int,
           100000 + row_number() over (order by lower(btrim(p.full_name))),
           (p.network_listed and p.public_oral_listed)
      from shown p
     where public.all_types(p.account_type, p.extra_types) && array['poster_presenter', 'oral_waitlist']::public.account_type[]
       and not exists (select 1 from public.presenter_attendance a where a.user_id = p.id and a.response = 'unavailable')
  )
  select b.id, b.kind, b.full_name, b.institution, b.year_of_study, b.presentation_title, b.bio, b.avatar_path,
         b.room_name, b.talk, b.ord, b.self_listed,
         coalesce(x.no_show, false), x.award, nullif(btrim(x.citation), '')
    from base b
    left join public.presenter_outcomes x
      on x.edition_id = public.current_edition_id() and x.user_id = b.id and x.kind = b.kind
   order by b.ord
$$;
revoke all on function public.student_presenter_candidates() from public, anon, authenticated;

-- Everyone shown on the Presenters page, one row per kind of presentation.
-- Leaves out anyone the committee marked as not having presented.
drop function if exists public.public_student_presenters();
create function public.public_student_presenters()
returns table (
  id uuid,
  kind text,
  full_name text,
  institution text,
  year_of_study text,
  presentation_title text,
  bio text,
  avatar_path text,
  room_name text,
  talk int,
  award text,
  citation text
)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.full_name, c.institution, c.year_of_study, c.presentation_title, c.bio, c.avatar_path,
         c.room_name, c.talk, c.award, c.citation
    from public.student_presenter_candidates() c
   where coalesce((select enabled from public.site_switches where key = 'oral_presenters_public'), false)
     and c.self_listed
     and not c.no_show
   order by c.ord
$$;
revoke all on function public.public_student_presenters() from public;
grant execute on function public.public_student_presenters() to anon, authenticated;

-- Visitors may open the photos of everyone on the page, and no others, so a
-- no-show's photo stops being public too.
create or replace function public.is_public_oral_avatar(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.public_student_presenters() x where x.avatar_path = p_path)
$$;

-- The committee's list: everyone who could be on the page, including those
-- hidden by themselves or marked as not having presented.
drop function if exists public.presenter_outcomes_board();
create function public.presenter_outcomes_board()
returns table (
  id uuid,
  kind text,
  full_name text,
  institution text,
  presentation_title text,
  avatar_path text,
  room_name text,
  talk int,
  self_listed boolean,
  no_show boolean,
  award text,
  citation text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_manage_judging() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  return query
    select c.id, c.kind, c.full_name, c.institution, c.presentation_title, c.avatar_path,
           c.room_name, c.talk, c.self_listed, c.no_show, c.award, c.citation
      from public.student_presenter_candidates() c
     order by c.ord;
end
$$;
revoke all on function public.presenter_outcomes_board() from public, anon;
grant execute on function public.presenter_outcomes_board() to authenticated;
