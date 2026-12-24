-- Feedback is optional: people can skip it and still use the post-conference
-- hub, so the gallery no longer waits for feedback. Approved accounts see
-- accepted photos (and can add their own) whether or not they've given it.
create or replace function public.gallery_can_view()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_site_owner() or public.has_access('moderate_gallery') or exists (
    select 1 from public.profiles p
     where p.id = auth.uid() and p.account_status = 'approved'
  )
$$;
grant execute on function public.gallery_can_view() to authenticated;
