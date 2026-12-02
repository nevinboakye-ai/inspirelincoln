-- =====================================================================
-- The photo gallery is open to everyone.
--
--   * Accepted gallery photos can now be seen without an account, on the
--     public Gallery page (/gallery). Photos waiting for the committee,
--     rejected ones and ones someone has asked to be taken down stay
--     private, exactly as before.
--   * gallery_public_feed() lists the accepted photos for anyone. Who
--     shared each one is shown as a first name and last initial
--     ("Ama M."), so full names of delegates aren't published openly.
--   * A new storage rule lets anyone open the file of an accepted photo,
--     so the public page can link to it. Nothing else in the folder can
--     be opened without an account.
--   * Adding photos, and asking for one to be taken down, still need an
--     INSPIRE account (and feedback given), as before.
--
-- Run after 20261223000000_post_conference_feedback_and_gallery.sql.
-- Safe to run more than once.
-- =====================================================================

/** "Ama Mensah" -> "Ama M.", "Ama" -> "Ama", blank -> null. */
create or replace function public.gallery_short_name(p_name text)
returns text language sql immutable set search_path = public as $$
  select case
    when coalesce(btrim(p_name), '') = '' then null
    when position(' ' in btrim(p_name)) = 0 then btrim(p_name)
    else split_part(btrim(p_name), ' ', 1) || ' ' || upper(left(regexp_replace(btrim(p_name), '^.*\s', ''), 1)) || '.'
  end
$$;

/** The accepted photos, oldest first, for anyone (no account needed). */
create or replace function public.gallery_public_feed()
returns table (id uuid, path text, width int, height int, caption text, credit text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.path, g.width, g.height, g.caption,
         coalesce(public.gallery_short_name(p.full_name), 'An INSPIRE delegate'), g.created_at
    from public.gallery_photos g
    left join public.profiles p on p.id = g.uploaded_by
   where g.status = 'accepted'
   order by g.created_at, g.id
$$;
revoke all on function public.gallery_public_feed() from public;
grant execute on function public.gallery_public_feed() to anon, authenticated;

/** Whether a file in the gallery folder belongs to an accepted photo. */
create or replace function public.gallery_file_is_public(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gallery_photos g where g.path = p_path and g.status = 'accepted')
$$;
revoke all on function public.gallery_file_is_public(text) from public;
grant execute on function public.gallery_file_is_public(text) to anon, authenticated;

-- Anyone may open the file of an accepted photo. The bucket itself stays
-- private, so pending, rejected and reported photos can't be opened.
drop policy if exists "gallery files: accepted are public" on storage.objects;
create policy "gallery files: accepted are public" on storage.objects for select to anon, authenticated using (
  bucket_id = 'gallery' and public.gallery_file_is_public(name)
);
