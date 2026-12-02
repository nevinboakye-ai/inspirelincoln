-- =====================================================================
-- Gallery: who took a photo, likes and comments.
--
--   * A photo can now name the person who took it, separately from the
--     person who shared it ("Shared by Nevin B. (Captured by Akul)").
--     Every photo the site owner Nevin has shared so far was taken by
--     Akul, so those are marked when this file runs. Photos Nevin adds
--     afterwards are shown as Nevin's alone.
--   * Anyone signed in with an approved account can like a photo and
--     comment on it. Everyone, signed in or not, sees the likes and the
--     comments. People can delete their own comments; the committee
--     members who moderate the gallery can delete any.
--   * A photo that is taken down takes its likes and comments with it
--     out of view, and deleting a photo deletes them.
--
-- Run after 20261229000000_public_gallery.sql. Safe to run more than once
-- (the "Captured by Akul" marking only touches photos that exist when it
-- first runs and have no photographer yet).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Who took the photo
-- ---------------------------------------------------------------------
alter table public.gallery_photos add column if not exists captured_by text check (char_length(captured_by) <= 80);

update public.gallery_photos g
   set captured_by = 'Akul'
  from public.profiles p
 where p.id = g.uploaded_by
   and p.role = 'admin'
   and p.full_name ilike 'nevin%'
   and g.captured_by is null;

-- The public feed now says who took each photo, with the likes and comments counted.
drop function if exists public.gallery_public_feed();
create or replace function public.gallery_public_feed()
returns table (id uuid, path text, width int, height int, caption text, credit text, captured_by text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.path, g.width, g.height, g.caption,
         coalesce(public.gallery_short_name(p.full_name), 'An INSPIRE delegate'), g.captured_by, g.created_at
    from public.gallery_photos g
    left join public.profiles p on p.id = g.uploaded_by
   where g.status = 'accepted'
   order by g.created_at, g.id
$$;
revoke all on function public.gallery_public_feed() from public;
grant execute on function public.gallery_public_feed() to anon, authenticated;

drop function if exists public.gallery_feed();
create or replace function public.gallery_feed()
returns table (id uuid, path text, width int, height int, caption text, credit text, captured_by text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = public as $$
  select g.id, g.path, g.width, g.height, g.caption,
         coalesce(nullif(btrim(p.full_name), ''), 'An INSPIRE delegate'), g.captured_by, g.created_at, g.uploaded_by = auth.uid()
    from public.gallery_photos g
    left join public.profiles p on p.id = g.uploaded_by
   where g.status = 'accepted' and public.gallery_can_view()
   order by g.created_at, g.id
$$;
revoke all on function public.gallery_feed() from public, anon;
grant execute on function public.gallery_feed() to authenticated;

-- ---------------------------------------------------------------------
-- Likes and comments
-- ---------------------------------------------------------------------
create table if not exists public.gallery_likes (
  photo_id uuid not null references public.gallery_photos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (photo_id, user_id)
);
create index if not exists gallery_likes_user_idx on public.gallery_likes (user_id);
alter table public.gallery_likes enable row level security;
revoke all on public.gallery_likes from anon, authenticated;

create table if not exists public.gallery_comments (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references public.gallery_photos(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists gallery_comments_photo_idx on public.gallery_comments (photo_id, created_at);
create index if not exists gallery_comments_user_idx on public.gallery_comments (user_id, created_at);
alter table public.gallery_comments enable row level security;
revoke all on public.gallery_comments from anon, authenticated;

drop trigger if exists gallery_comments_audit on public.gallery_comments;
create trigger gallery_comments_audit after update or delete on public.gallery_comments for each row execute function public.audit_row_change();

/** Who may like and comment: approved accounts and the site owner. */
create or replace function public.gallery_can_react()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_site_owner() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.account_status = 'approved')
$$;
grant execute on function public.gallery_can_react() to authenticated;

/** Likes and comments on every accepted photo, and which ones the person viewing has liked. */
create or replace function public.gallery_social()
returns table (id uuid, likes int, comments int, liked boolean)
language sql stable security definer set search_path = public as $$
  select g.id,
         (select count(*)::int from public.gallery_likes l where l.photo_id = g.id),
         (select count(*)::int from public.gallery_comments c where c.photo_id = g.id),
         auth.uid() is not null and exists (select 1 from public.gallery_likes l where l.photo_id = g.id and l.user_id = auth.uid())
    from public.gallery_photos g
   where g.status = 'accepted'
$$;
revoke all on function public.gallery_social() from public;
grant execute on function public.gallery_social() to anon, authenticated;

/** The comments on one accepted photo, oldest first. Names are a first name and last initial. */
create or replace function public.gallery_comments_for(p_photo uuid)
returns table (id uuid, body text, author text, created_at timestamptz, mine boolean, can_delete boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.body, coalesce(public.gallery_short_name(p.full_name), 'An INSPIRE delegate'), c.created_at,
         c.user_id = auth.uid(),
         auth.uid() is not null and (c.user_id = auth.uid() or public.has_access('moderate_gallery') or public.is_site_owner())
    from public.gallery_comments c
    join public.gallery_photos g on g.id = c.photo_id and g.status = 'accepted'
    left join public.profiles p on p.id = c.user_id
   where c.photo_id = p_photo
   order by c.created_at, c.id
   limit 300
$$;
revoke all on function public.gallery_comments_for(uuid) from public;
grant execute on function public.gallery_comments_for(uuid) to anon, authenticated;

/** Like or unlike an accepted photo. Returns the new number of likes, or -1 if not allowed. */
create or replace function public.gallery_like(p_photo uuid, p_on boolean)
returns int language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.gallery_can_react() then return -1; end if;
  if not exists (select 1 from public.gallery_photos g where g.id = p_photo and g.status = 'accepted') then return -1; end if;
  if p_on then
    insert into public.gallery_likes (photo_id, user_id) values (p_photo, auth.uid()) on conflict do nothing;
  else
    delete from public.gallery_likes where photo_id = p_photo and user_id = auth.uid();
  end if;
  return (select count(*)::int from public.gallery_likes where photo_id = p_photo);
end
$$;
revoke all on function public.gallery_like(uuid, boolean) from public, anon;
grant execute on function public.gallery_like(uuid, boolean) to authenticated;

/** Add a comment to an accepted photo. At most 30 comments an hour per person. */
create or replace function public.gallery_comment_add(p_photo uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  clean text := btrim(coalesce(p_body, ''));
  new_id uuid;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'signed_out'); end if;
  if not public.gallery_can_react() then return jsonb_build_object('error', 'not_allowed'); end if;
  if char_length(clean) < 1 or char_length(clean) > 500 then return jsonb_build_object('error', 'length'); end if;
  if not exists (select 1 from public.gallery_photos g where g.id = p_photo and g.status = 'accepted') then return jsonb_build_object('error', 'missing'); end if;
  if (select count(*) from public.gallery_comments where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('error', 'too_many');
  end if;
  insert into public.gallery_comments (photo_id, user_id, body) values (p_photo, auth.uid(), clean) returning id into new_id;
  return jsonb_build_object('id', new_id);
end
$$;
revoke all on function public.gallery_comment_add(uuid, text) from public, anon;
grant execute on function public.gallery_comment_add(uuid, text) to authenticated;

/** Delete a comment: your own, or any if you moderate the gallery. */
create or replace function public.gallery_comment_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  delete from public.gallery_comments
   where id = p_id and (user_id = auth.uid() or public.has_access('moderate_gallery') or public.is_site_owner());
  return found;
end
$$;
revoke all on function public.gallery_comment_delete(uuid) from public, anon;
grant execute on function public.gallery_comment_delete(uuid) to authenticated;
