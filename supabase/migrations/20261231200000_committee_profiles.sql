-- =====================================================================
-- Committee profiles on the About page.
--
--   * committee_group: 'executive' (the executive committee) or
--     'supporting' (everyone else on the committee). The About page shows
--     the two as separate sections. Existing rows are the executive.
--   * contributions: what an executive committee member did for INSPIRE,
--     written in Admin > Committee, one contribution per line. Shown on
--     their profile page under "Contributions".
--
-- Safe to run more than once.
-- =====================================================================

alter table public.committee_members
  add column if not exists committee_group text not null default 'executive',
  add column if not exists contributions text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'committee_members_group_check'
  ) then
    alter table public.committee_members
      add constraint committee_members_group_check check (committee_group in ('executive', 'supporting'));
  end if;
end $$;
