-- The Release page: the post-conference booklet to read and download.
-- Starts off, so the site owner can look at it (at /release) before it goes public.
insert into public.site_switches (key, enabled) values ('booklet_release', false) on conflict do nothing;
