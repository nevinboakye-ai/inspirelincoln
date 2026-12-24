-- Release metrics tests. Run after the migrations and seed, in a disposable
-- database or a rolled-back transaction:
--   psql "$DATABASE_URL" -f supabase/tests/release-metrics.test.sql
-- Ends with ALL RELEASE METRICS TESTS PASSED.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'reader1@example.test', '{"full_name":"Rhea Reader"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'reader2@example.test', '{"full_name":"Sam Slow"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'manager@example.test', '{"full_name":"Max Manager"}');
update public.profiles set account_status = 'approved', account_type = 'delegate' where id in ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2');
update public.profiles set account_status = 'approved', account_type = 'executive_committee' where id = '00000000-0000-0000-0000-0000000000e3';
insert into public.registrations (edition_id, user_id, status, checked_in_at)
select public.current_edition_id(), u, 'confirmed', now()
  from unnest(array['00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2']::uuid[]) u;

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), true);
  if uid is null then execute 'set local role anon'; else execute 'set local role authenticated'; end if;
end $$;
create or replace function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.raises(q text, needle text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(needle in sqlerrm) > 0 or needle = ''; end $$;
create or replace function pg_temp.events() returns bigint language sql as $$ select count(*) from public.content_events $$;
create or replace function pg_temp.ev(i text, a text, s text, p int, who text) returns void language sql as $$
  select public.record_content_event(i, a, s, p, 'mobile', 'GB', 'LinkedIn.com', who, false)
$$;

-- Numbers for the two readers.
select public.issue_certificate_numbers(null);
select set_config('test.s1', (select serial from public.certificates where user_id = '00000000-0000-0000-0000-0000000000e1'), true);
select set_config('test.s2', (select serial from public.certificates where user_id = '00000000-0000-0000-0000-0000000000e2'), true);
select pg_temp.expect(current_setting('test.s1') <> '' and current_setting('test.s2') <> '', 'both readers have a certificate');

-- Switched off: nothing counts --------------------------------------------------------
update public.site_switches set enabled = false where key in ('certificates', 'booklet_release');
select pg_temp.as_user(null);
select pg_temp.ev('booklet', 'view', null, null, 'ip1|ua');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select pg_temp.ev('certificate', 'view', current_setting('test.s1'), null, 'ip1|ua');
reset role;
select pg_temp.expect(pg_temp.events() = 0, 'nothing is counted while the booklet and certificates are switched off');

update public.site_switches set enabled = true where key in ('certificates', 'booklet_release');

-- Booklet -------------------------------------------------------------------------
select pg_temp.as_user(null);
select pg_temp.ev('booklet', 'view', null, null, 'ip1|ua');
select pg_temp.ev('booklet', 'view', null, null, 'ip1|ua');
select pg_temp.ev('booklet', 'page', null, 1, 'ip1|ua');
select pg_temp.ev('booklet', 'page', null, 2, 'ip1|ua');
select pg_temp.ev('booklet', 'page', null, 2, 'ip1|ua');
select pg_temp.ev('booklet', 'page', null, 0, 'ip1|ua');
select pg_temp.ev('booklet', 'download', null, null, 'ip1|ua');
select pg_temp.ev('booklet', 'view', null, null, 'ip2|ua');
select pg_temp.ev('booklet', 'page', null, 1, 'ip2|ua');
select pg_temp.ev('booklet', 'linkedin', null, null, 'ip2|ua');
select pg_temp.expect(pg_temp.raises('select * from public.content_events', 'permission denied'), 'visitors cannot read the events');
reset role;
select pg_temp.expect((select count(*) from public.content_events where item = 'booklet') = 6, 'repeats within ten minutes count once, and bad events are ignored');
select pg_temp.expect((select count(distinct visitor) from public.content_events) = 2, 'one anonymous code per visitor');
select pg_temp.expect(not exists (select 1 from public.content_events where visitor like '%ip1%' or referrer <> 'linkedin.com'), 'no raw IP is stored; referrers are tidied');

-- Certificates --------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select pg_temp.ev('certificate', 'view', current_setting('test.s1'), null, 'ip3|ua');
select pg_temp.ev('certificate', 'download', lower(current_setting('test.s1')), null, 'ip3|ua');
select pg_temp.ev('certificate', 'linkedin', current_setting('test.s1'), null, 'ip3|ua');
select pg_temp.ev('certificate', 'verify', current_setting('test.s1'), null, 'ip3|ua');
-- Someone else's certificate: only a check on /verify counts.
select pg_temp.ev('certificate', 'view', current_setting('test.s2'), null, 'ip3|ua');
select pg_temp.ev('certificate', 'download', current_setting('test.s2'), null, 'ip3|ua');
select pg_temp.ev('certificate', 'verify', 'IL26-ATT-AAAA-AAAAA', null, 'ip3|ua');
select pg_temp.as_user(null);
select pg_temp.ev('certificate', 'verify', current_setting('test.s1'), null, 'ip4|ua');
select pg_temp.ev('certificate', 'view', current_setting('test.s1'), null, 'ip4|ua');
reset role;
select pg_temp.expect((select count(*) from public.content_events where item = 'certificate' and user_id = '00000000-0000-0000-0000-0000000000e1') = 3, 'the owner''s own use is linked to their account');
select pg_temp.expect((select count(*) from public.content_events where item = 'certificate' and user_id is distinct from '00000000-0000-0000-0000-0000000000e1') = 2, 'only checks on /verify count for someone else''s certificate');
select pg_temp.expect((select count(*) from public.content_events where action = 'verify' and own) = 1, 'the owner checking their own is marked as theirs');

-- The metrics page ------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select pg_temp.expect(pg_temp.raises('select public.release_metrics(30)', 'NOT_ALLOWED'), 'a delegate cannot see release metrics');
select pg_temp.as_user(null);
select pg_temp.expect(pg_temp.raises('select public.release_metrics(30)', ''), 'visitors cannot see release metrics');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e3');
select set_config('test.m', public.release_metrics(30)::text, true);
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{booklet,readers}')::int = 2, 'two booklet readers');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{booklet,downloads}')::int = 1, 'one booklet download');
select pg_temp.expect(current_setting('test.m')::jsonb #> '{booklet,reach}' = '[{"page": 1, "readers": 2}, {"page": 2, "readers": 1}]', 'how far people read');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{booklet,pages_per_reader}')::numeric = 1.5, 'pages per reader');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{certificates,opened}')::int = 1, 'one person opened theirs');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{certificates,downloaded}')::int = 1, 'one person downloaded theirs');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{certificates,linkedin}')::int = 1, 'one LinkedIn add');
select pg_temp.expect((current_setting('test.m')::jsonb #>> '{certificates,verifications}')::int = 1, 'checks by others, not the owner');
select pg_temp.expect(current_setting('test.m')::jsonb #> '{certificates,not_opened}' @> '[{"name": "Sam Slow"}]'
                      and not current_setting('test.m')::jsonb #> '{certificates,not_opened}' @> '[{"name": "Rhea Reader"}]', 'who hasn''t opened theirs');
select pg_temp.expect(jsonb_typeof(public.release_metrics(1) #> '{certificates,series}') = 'array', 'works for today');
reset role;

-- Deleting an account takes its certificate events with it.
delete from public.profiles where id = '00000000-0000-0000-0000-0000000000e1';
select pg_temp.expect(not exists (select 1 from public.content_events where user_id = '00000000-0000-0000-0000-0000000000e1'), 'events go with the account');

rollback;
\echo ALL RELEASE METRICS TESTS PASSED
