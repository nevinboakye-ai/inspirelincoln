-- =====================================================================
-- Quotes from the conference feedback on the homepage.
--
--   * Some people ticked "INSPIRE can quote my comments without my name"
--     on the feedback form. On Committee dashboard > Conference feedback,
--     each "Best bits" or "Anything else" comment from those people now
--     has a "Show on homepage" button. Comments under "To change" can't be
--     shown, and neither can anything from someone who didn't tick the box.
--   * The homepage shows the chosen comments without names, only whether
--     they came from a delegate, a presenter or the committee.
--   * A comment comes off the homepage straight away if it's taken off in
--     the dashboard, or if the person's account is removed.
--   * Anyone with the "Conference feedback" permission can choose.
--
-- Run after 20261224000000_feedback_workshops_and_research_interest.sql.
-- Safe to run more than once.
-- =====================================================================

create table if not exists public.feedback_quotes (
  edition_id uuid not null,
  user_id uuid not null,
  field text not null check (field in ('highlight_note', 'comments')),
  featured_by uuid references public.profiles (id) on delete set null,
  featured_at timestamptz not null default now(),
  primary key (edition_id, user_id, field),
  foreign key (edition_id, user_id) references public.conference_feedback (edition_id, user_id) on delete cascade
);
alter table public.feedback_quotes enable row level security;
-- Nobody reads or writes the table directly: the functions below do.
revoke all on public.feedback_quotes from anon, authenticated;

/** A fixed, nameless reference for one answer, so the committee can pick a comment without seeing whose it is. */
create or replace function public.feedback_ref(p_user uuid, p_edition uuid)
returns text language sql immutable set search_path = public as $$
  select md5(p_user::text || p_edition::text)
$$;

/**
 * Every answer for the current edition, as before, now with a nameless
 * reference for each one and which of its comments are on the homepage.
 */
create or replace function public.conference_feedback_summary()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.has_access('view_feedback') then jsonb_build_object(
    'accounts', (select count(*) from public.profiles p where p.account_status = 'approved'),
    'workshops', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'number', w.number, 'title', w.title, 'facilitator', w.facilitator) order by w.number)
        from public.workshops w where w.edition_id = public.current_edition_id() and w.published
    ), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ref', public.feedback_ref(f.user_id, f.edition_id),
        'roles', f.roles, 'overall', f.overall, 'recommend', f.recommend, 'parts', f.parts,
        'highlights', f.highlights, 'highlight_note', f.highlight_note,
        'improvements', f.improvements, 'improve_note', f.improve_note,
        'comments', f.comments, 'quote_ok', f.quote_ok, 'day', f.created_at::date,
        'workshops', f.workshops, 'research', f.research_interest,
        'featured', coalesce((select jsonb_agg(q.field) from public.feedback_quotes q
                               where q.edition_id = f.edition_id and q.user_id = f.user_id), '[]'::jsonb)
      ) order by md5(f.user_id::text || f.edition_id::text))
      from public.conference_feedback f where f.edition_id = public.current_edition_id()
    ), '[]'::jsonb)
  ) end
$$;
revoke all on function public.conference_feedback_summary() from public, anon;
grant execute on function public.conference_feedback_summary() to authenticated;

/**
 * Shows one comment on the homepage, or takes it off. Only "Best bits" and
 * "Anything else" comments from people who said they can be quoted.
 */
create or replace function public.feedback_quote_set(p_ref text, p_field text, p_on boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  f public.conference_feedback;
begin
  if not public.has_access('view_feedback') then raise exception 'not authorised'; end if;
  if p_field not in ('highlight_note', 'comments') then return 'not_quotable'; end if;
  select * into f from public.conference_feedback c
   where c.edition_id = public.current_edition_id() and public.feedback_ref(c.user_id, c.edition_id) = p_ref;
  if f.user_id is null then return 'not_found'; end if;
  if not p_on then
    delete from public.feedback_quotes q where q.edition_id = f.edition_id and q.user_id = f.user_id and q.field = p_field;
    return 'ok';
  end if;
  if not f.quote_ok then return 'not_quotable'; end if;
  if (case p_field when 'highlight_note' then f.highlight_note else f.comments end) is null then return 'not_found'; end if;
  insert into public.feedback_quotes (edition_id, user_id, field, featured_by)
  values (f.edition_id, f.user_id, p_field, auth.uid())
  on conflict do nothing;
  return 'ok';
end $$;
revoke all on function public.feedback_quote_set(text, text, boolean) from public, anon;
grant execute on function public.feedback_quote_set(text, text, boolean) to authenticated;

/**
 * The comments chosen for the homepage, in the order they were chosen,
 * without names: only whether each came from a presenter, a delegate or
 * the committee.
 */
create or replace function public.public_feedback_quotes()
returns table (quote text, who text)
language sql stable security definer set search_path = public as $$
  select case q.field when 'highlight_note' then f.highlight_note else f.comments end,
         case when f.roles && array['oral_presenter', 'poster_presenter']::public.account_type[] then 'presenter'
              when f.roles && array['delegate', 'oral_waitlist']::public.account_type[] then 'delegate'
              else 'committee' end
    from public.feedback_quotes q
    join public.conference_feedback f on f.edition_id = q.edition_id and f.user_id = q.user_id
   where q.edition_id = public.current_edition_id()
     and f.quote_ok
     and (case q.field when 'highlight_note' then f.highlight_note else f.comments end) is not null
   order by q.featured_at, q.field
$$;
revoke all on function public.public_feedback_quotes() from public;
grant execute on function public.public_feedback_quotes() to anon, authenticated;
