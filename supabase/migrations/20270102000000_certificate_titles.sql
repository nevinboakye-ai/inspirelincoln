-- =====================================================================
-- Certificates: speakers' and workshop leads' titles
-- =====================================================================
-- The Speakers page names everyone with their title ("Dr Andrew Prayle",
-- "Professor David O'Brien"), but someone with an account is printed as
-- their account (or chosen) name, which often leaves it out. A name with no
-- title now takes the title from their entry on the Speakers page, so every
-- speaker and workshop lead is printed (and greeted in the certificate
-- email) as the website names them. A title someone chose themselves is
-- kept as it is.
--
-- Run after 20270101000000_certificate_contact_email.sql. Safe to run twice.
-- =====================================================================

create or replace function public.certificate_titled_name(n text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when n is null or btrim(n) = '' then n
    when btrim(n) ~* '^(dr|prof|professor|mr|mrs|ms|miss|mx|sir|dame|rev|revd)\.?\s' then btrim(n)
    else coalesce(
      (select btrim(sp.full_name)
         from public.speakers sp
        where sp.published
          and btrim(sp.full_name) ~* '^(dr|prof|professor|sir|dame)\.?\s'
          and public.certificate_name_key(sp.full_name) = public.certificate_name_key(n)
        order by sp.sort nulls last
        limit 1),
      btrim(n))
  end
$$;
revoke all on function public.certificate_titled_name(text) from public, anon, authenticated;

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
           and public.certificate_titled_name(coalesce(nullif(btrim(p.certificate_name), ''), nullif(btrim(o.name), ''), nullif(btrim(s.full_name), ''), nullif(btrim(p.full_name), ''), g.website_name)) is not null
    from grouped g
    left join public.profiles p on p.id = g.user_id
    left join lateral (select sp.full_name from public.speakers sp where sp.profile_id = p.id order by sp.published desc, sp.sort limit 1) s on true
    left join public.registrations r on r.user_id = g.user_id and r.edition_id = (select id from ed)
    left join public.certificate_overrides o on o.holder = g.holder and o.edition_id = (select id from ed)
$$;
revoke all on function public.certificate_people() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- The two keynote talks' titles
-- ---------------------------------------------------------------------
-- The programme still had placeholders ("Keynote speaker 1" and "2"), so the
-- keynote certificates had no talk title to print. Only a placeholder is
-- replaced, so a title already set is never overwritten.
update public.sessions se
   set title = t.title
  from (values ('oltunde ashaolu', 'From Bedside to Algorithm'),
               ('jaspal phull', 'Robotics, AI and Digital Innovation')) as t(k, title),
       public.session_speakers ss,
       public.speakers sp
 where ss.session_id = se.id and sp.id = ss.speaker_id
   and public.certificate_name_key(sp.full_name) = t.k
   and se.category = 'keynote'
   and se.edition_id = public.current_edition_id()
   and public.certificate_talk_title(se.title) is null;
