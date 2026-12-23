-- =====================================================================
-- The supporting committee on the public About page.
--
--   * Everyone with an approved account on the academic, publicity,
--     finance or logistics team (or the general supporting committee) is
--     listed in the "Supporting committee" section of the About page, by
--     team, with their name, committee position, university, year, bio
--     and profile photo from their account. Each gets a profile page.
--   * Anyone who is also on the executive (president, vice president or
--     executive committee) is left out here: the executive is listed from
--     Admin > Committee instead.
--   * Profile photos stay in the private "avatars" folder. Visitors can
--     open only the photos of the people listed, through links that last
--     an hour.
--   * Every one of them also gets a row in Admin > Committee, linked to
--     their account, so their contributions (and anything else) can be
--     written there. A blank biography, photo or institution in that row
--     uses the one from their account. New team members who join later are
--     listed automatically; run the insert at the end again to give them a
--     row too.
--   * Safe to run more than once. Includes the columns from
--     20261231200000_committee_profiles.sql, so either order works.
-- =====================================================================

drop function if exists public.public_supporting_committee();
create function public.public_supporting_committee()
returns table (
  id uuid,
  full_name text,
  team text,
  committee_position text,
  institution text,
  year_of_study text,
  bio text,
  avatar_path text
)
language sql stable security definer set search_path = public as $$
  with people as (
    select p.*, public.all_types(p.account_type, p.extra_types) as types
      from public.profiles p
     where p.account_status = 'approved'
       and nullif(btrim(p.full_name), '') is not null
  )
  select p.id,
         btrim(p.full_name),
         -- Their team: the first named team they're on, else the general supporting committee.
         (select t::text
            from unnest(array['academic_team', 'publicity_team', 'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[]) with ordinality as x(t, n)
           where x.t = any(p.types)
           order by x.n limit 1),
         nullif(btrim(p.committee_position), ''),
         p.institution,
         p.year_of_study,
         nullif(btrim(p.bio), ''),
         p.avatar_path
    from people p
   where p.types && array['academic_team', 'publicity_team', 'finance_team', 'logistics_team', 'supporting_committee']::public.account_type[]
     and not (p.types && array['president', 'vice_president', 'executive_committee']::public.account_type[])
   order by 3, lower(btrim(p.full_name))
$$;
revoke all on function public.public_supporting_committee() from public;
grant execute on function public.public_supporting_committee() to anon, authenticated;

-- Visitors may open the photos of the people listed, and no others.
create or replace function public.is_public_committee_avatar(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.public_supporting_committee() x where x.avatar_path = p_path)
$$;
revoke all on function public.is_public_committee_avatar(text) from public;
grant execute on function public.is_public_committee_avatar(text) to anon, authenticated;

drop policy if exists "avatars: public supporting committee" on storage.objects;
create policy "avatars: public supporting committee" on storage.objects for select using (
  bucket_id = 'avatars' and public.is_public_committee_avatar(name)
);

-- Committee rows, linked to accounts, for writing contributions.
alter table public.committee_members
  add column if not exists committee_group text not null default 'executive',
  add column if not exists contributions text,
  add column if not exists profile_id uuid references public.profiles (id) on delete set null;
create unique index if not exists committee_members_profile_id_key on public.committee_members (profile_id) where profile_id is not null;

insert into public.committee_members (name, role, committee_group, profile_id, published, sort)
select s.full_name,
       coalesce(s.committee_position, case s.team
         when 'academic_team' then 'Academic Team'
         when 'publicity_team' then 'Publicity Team'
         when 'finance_team' then 'Finance Team'
         when 'logistics_team' then 'Logistics Team'
         else 'Supporting committee' end),
       'supporting', s.id, true, 100
  from public.public_supporting_committee() s
 where not exists (select 1 from public.committee_members c where c.profile_id = s.id)
   and not exists (select 1 from public.committee_members c where lower(btrim(c.name)) = lower(s.full_name));
