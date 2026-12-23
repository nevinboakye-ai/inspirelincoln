-- =====================================================================
-- Slides and posters on the public website.
--
--   * A new "Slides & posters" section (/presenters/work) shows the slides
--     and posters that presenters uploaded in My Hub > My submission, so
--     visitors can read them in the browser. Each presenter's profile on the
--     Presenters page links to theirs.
--   * Only presenters shown on the public Presenters page are included
--     (public_student_presenters(): accepted, didn't hide themselves, not
--     marked as "didn't present", and the Presenters page switched on).
--   * Presenters are told first (by email), and anyone can take their work
--     off the page in My Hub > My submission (profiles.share_presentation:
--     null not answered, true yes, false no). Work is shown unless they say
--     no.
--   * The site owner's "Slides & posters" switch hides the whole section,
--     and starts off, so the notice can go out before anything is public.
--   * The file shown is the latest version the committee approved, or the
--     latest upload if none was approved. Keynote files can't be shown in a
--     browser, so they're left out.
--   * Files stay in the private "submissions" folder. Visitors can open only
--     the files currently shown, through links that last an hour.
--   * Needs 20261227000000_presenter_no_shows_and_winners.sql first. Safe to
--     run more than once.
-- =====================================================================

alter table public.profiles add column if not exists share_presentation boolean;
comment on column public.profiles.share_presentation is
  'Their slides or poster on the public Slides & posters page: true yes, false no, null not answered yet. Set in My Hub > My submission.';

insert into public.site_switches (key, enabled) values ('presentation_library', false) on conflict do nothing;

-- The file each presenter would show for each kind of presentation: the
-- latest approved version, otherwise their latest upload. Keynote is left out.
create or replace function public.presentation_library_file(p_user uuid, p_kind text)
returns table (
  submission_id uuid,
  title text,
  file_path text,
  file_name text,
  file_type text,
  file_size bigint,
  version int,
  submitted_at timestamptz,
  approved boolean
)
language sql stable security definer set search_path = public as $$
  select s.id, nullif(btrim(s.title), ''), s.file_path, s.file_name, s.file_type, s.file_size, s.version, s.created_at,
         s.status = 'approved'
    from public.presentation_submissions s
   where s.user_id = p_user
     and s.kind = (case when p_kind = 'oral' then 'slides' else 'poster' end)::public.submission_kind
     and s.edition_id = public.current_edition_id()
     and s.file_type not ilike '%keynote%'
     and lower(s.file_name) not like '%.key'
   order by (s.status = 'approved') desc, s.version desc
   limit 1
$$;
revoke all on function public.presentation_library_file(uuid, text) from public, anon, authenticated;

-- Everything on the public Slides & posters page, in the Presenters page's order.
drop function if exists public.public_presentations();
create function public.public_presentations()
returns table (
  presenter_id uuid,
  kind text,
  full_name text,
  institution text,
  year_of_study text,
  title text,
  bio text,
  avatar_path text,
  room_name text,
  talk int,
  award text,
  citation text,
  file_path text,
  file_name text,
  file_type text,
  file_size bigint,
  submitted_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select x.id, x.kind, x.full_name, x.institution, x.year_of_study,
         coalesce(f.title, x.presentation_title), x.bio, x.avatar_path, x.room_name, x.talk, x.award, x.citation,
         f.file_path, f.file_name, f.file_type, f.file_size, f.submitted_at
    from public.public_student_presenters() x
    join public.profiles p on p.id = x.id
    cross join lateral public.presentation_library_file(x.id, x.kind) f
   where coalesce((select enabled from public.site_switches where key = 'presentation_library'), false)
     and p.share_presentation is distinct from false
$$;
revoke all on function public.public_presentations() from public;
grant execute on function public.public_presentations() to anon, authenticated;

-- Whether a file is one currently shown on the page.
create or replace function public.is_public_presentation_file(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.public_presentations() x where x.file_path = p_path)
$$;
revoke all on function public.is_public_presentation_file(text) from public;
grant execute on function public.is_public_presentation_file(text) to anon, authenticated;

-- Visitors may make a short-lived link to those files, and no others.
drop policy if exists "submissions files: public library" on storage.objects;
create policy "submissions files: public library" on storage.objects for select using (
  bucket_id = 'submissions' and public.is_public_presentation_file(name)
);

-- For the committee's Presenters page: each presenter's file and choice,
-- and whether their work is on the page (or would be, once the section is
-- switched on).
drop function if exists public.presentation_library_board();
create function public.presentation_library_board()
returns table (
  presenter_id uuid,
  kind text,
  has_file boolean,
  keynote_only boolean,
  share_presentation boolean,
  shown boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_manage_judging() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  return query
    select c.id, c.kind,
           exists (select 1 from public.presentation_library_file(c.id, c.kind)),
           not exists (select 1 from public.presentation_library_file(c.id, c.kind))
             and exists (select 1 from public.presentation_submissions s
                          where s.user_id = c.id and s.edition_id = public.current_edition_id()
                            and s.kind = (case when c.kind = 'oral' then 'slides' else 'poster' end)::public.submission_kind),
           p.share_presentation,
           p.share_presentation is distinct from false
             and exists (select 1 from public.presentation_library_file(c.id, c.kind))
             and exists (select 1 from public.public_student_presenters() x where x.id = c.id and x.kind = c.kind)
      from public.student_presenter_candidates() c
      join public.profiles p on p.id = c.id;
end
$$;
revoke all on function public.presentation_library_board() from public, anon;
grant execute on function public.presentation_library_board() to authenticated;
