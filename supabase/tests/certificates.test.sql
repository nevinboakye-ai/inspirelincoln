-- Certificate tests. Run after the migrations and seed, in a disposable
-- database or a rolled-back transaction:
--   psql "$DATABASE_URL" -f supabase/tests/certificates.test.sql
-- Ends with ALL CERTIFICATE TESTS PASSED.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'delegate@example.test', '{"full_name":"Amara Okafor"}'),
  ('00000000-0000-0000-0000-0000000000c2', 'absent@example.test', '{"full_name":"Absent Delegate"}'),
  ('00000000-0000-0000-0000-0000000000b1', 'oral@example.test', '{"full_name":"Oral Presenter"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'poster@example.test', '{"full_name":"Poster Presenter"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'noshow@example.test', '{"full_name":"No Show"}'),
  ('00000000-0000-0000-0000-0000000000a1', 'judge@example.test', '{"full_name":"Jo Judge"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'keynote@example.test', '{"full_name":"Kay Note"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'lead@example.test', '{"full_name":"Wendy Lead"}'),
  ('00000000-0000-0000-0000-0000000000d1', 'exec@example.test', '{"full_name":"Exec Member"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'team@example.test', '{"full_name":"Team Member"}');
update public.profiles set account_status = 'approved', account_type = 'delegate' where id in ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2');
update public.profiles set account_status = 'approved', account_type = 'oral_presenter', presentation_title = 'Triage by algorithm' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set account_status = 'approved', account_type = 'poster_presenter', presentation_title = 'Wearables in clinic' where id in ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b3');
update public.profiles set account_status = 'approved', account_type = 'judge' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set account_status = 'approved', account_type = 'speaker' where id in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3');
update public.profiles set account_status = 'approved', account_type = 'executive_committee' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set account_status = 'approved', account_type = 'supporting_committee', extra_types = array['logistics_team']::public.account_type[],
       committee_position = 'Logistics Officer' where id = '00000000-0000-0000-0000-0000000000d2';

-- On the day: everyone checked in except the absent delegate and the judge.
insert into public.registrations (edition_id, user_id, status, checked_in_at)
select public.current_edition_id(), u, 'confirmed', now()
  from unnest(array['00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2',
                    '00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a3']::uuid[]) u;

-- The oral presenter has a room; the second poster presenter didn't present.
insert into public.oral_allocations (edition_id, email, session_id, position)
select public.current_edition_id(), 'oral@example.test', id, 1 from public.sessions
 where edition_id = public.current_edition_id() and category = 'research' order by starts_at limit 1;
insert into public.presenter_outcomes (edition_id, user_id, kind, no_show, award, citation) values
  (public.current_edition_id(), '00000000-0000-0000-0000-0000000000b1', 'oral', false, 'winner', 'Clear and rigorous'),
  (public.current_edition_id(), '00000000-0000-0000-0000-0000000000b3', 'poster', true, null, null);

-- A keynote speaker on a keynote session, and a workshop lead named as facilitator.
insert into public.speakers (id, slug, full_name, published) values
  ('00000000-0000-0000-0000-00000000aa02', 'kay-note', 'Prof Kay Note', true),
  ('00000000-0000-0000-0000-00000000aa03', 'wendy-lead', 'Dr Wendy Lead', true);
update public.speakers set profile_id = '00000000-0000-0000-0000-0000000000a2' where id = '00000000-0000-0000-0000-00000000aa02';
update public.speakers set profile_id = '00000000-0000-0000-0000-0000000000a3' where id = '00000000-0000-0000-0000-00000000aa03';
insert into public.session_speakers (session_id, speaker_id)
select id, '00000000-0000-0000-0000-00000000aa02' from public.sessions
 where edition_id = public.current_edition_id() and category = 'keynote' order by starts_at limit 1;
update public.workshops set facilitator = 'Dr. Wendy Lead and Someone Else'
 where edition_id = public.current_edition_id() and number = 1;

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), true);
  if uid is null then execute 'set local role anon'; else execute 'set local role authenticated'; end if;
end $$;
create or replace function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.raises(q text, needle text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(needle in sqlerrm) > 0 or needle = ''; end $$;
create or replace function pg_temp.kinds(uid text) returns text language sql as $$
  select string_agg(i ->> 'kind' || coalesce(nullif(':' || (i ->> 'ref'), ':'), ''), ',' order by i ->> 'kind', i ->> 'ref')
    from jsonb_array_elements((select public.my_certificates()) -> 'items') i where (i ->> 'eligible')::boolean
$$;

-- Numbers -----------------------------------------------------------------------
select pg_temp.expect(public.certificate_check_char('ATTK7MQ2XRP') = public.certificate_check_char('ATTK7MQ2XRP'), 'check character is stable');
select pg_temp.expect(public.certificate_check_char('ATTK7MQ2XRP') <> public.certificate_check_char('ATTK7MQ2XRQ'), 'one changed character changes the check');
select pg_temp.expect(public.new_certificate_serial('attendance', 2026) ~ '^IL26-ATT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}$', 'serial format');
select pg_temp.expect(public.certificate_name_key('Prof. Jane O''Neil') = public.certificate_name_key('jane oneil'), 'names compare without titles or punctuation');

-- Before release ------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(pg_temp.kinds('c1') = 'attendance', 'a checked-in delegate gets an attendance certificate');
select pg_temp.expect(((public.my_certificates()) ->> 'released')::boolean = false, 'not released yet');
select pg_temp.expect(((public.my_certificates()) -> 'items' -> 0 ->> 'serial') is null, 'no number shown before release');
select pg_temp.expect(pg_temp.raises($$select public.certificates_board()$$, 'NOT_ALLOWED'), 'delegates cannot read the board');
select pg_temp.expect(pg_temp.raises($$select public.set_certificates_released(true)$$, 'NOT_ALLOWED'), 'delegates cannot release');
select pg_temp.expect(pg_temp.raises($$select * from public.certificates$$, 'permission denied'), 'nobody reads the numbers table directly');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.expect(pg_temp.kinds('c2') is null, 'someone who was not checked in gets none');
select pg_temp.expect(((public.my_certificates()) ->> 'checked_in')::boolean = false, 'and is told they were not checked in');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect(pg_temp.kinds('b1') = 'attendance,award:oral,presentation:oral', 'oral presenter: attendance, presentation and prize');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect(pg_temp.kinds('b2') = 'attendance,presentation:poster', 'poster presenter: attendance and presentation');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b3');
select pg_temp.expect(pg_temp.kinds('b3') = 'attendance', 'a presenter marked as not presenting keeps attendance only');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect(pg_temp.kinds('a2') = 'speaker', 'keynote speaker');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 ->> 'name' = 'Prof Kay Note', 'staff are named as on the Speakers page');
select pg_temp.expect(((public.my_certificates()) -> 'items' -> 0 -> 'detail' ->> 'title') is not null, 'keynote title from the programme');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect(pg_temp.kinds('a3') like 'workshop:%', 'workshop lead found from the facilitator line');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.kinds('a1') is null, 'a judge who was never scanned in gets none yet');

-- The committee -------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect(pg_temp.kinds('d1') = 'committee', 'the executive get a committee certificate without being scanned in');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 -> 'detail' ->> 'team' = 'executive_committee', 'printed with their team');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
select pg_temp.expect(pg_temp.kinds('d2') = 'committee', 'every team gets one, once');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 -> 'detail' ->> 'team' = 'logistics_team', 'the most specific team is printed');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 -> 'detail' ->> 'position' = 'Logistics Officer', 'with their position');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect((select count(*) from public.certificates_board()) >= 9, 'the board lists every possible certificate');
select pg_temp.expect((select count(*) from public.certificates_board() where not eligible and user_id = '00000000-0000-0000-0000-0000000000a1') = 1, 'including people who were not checked in');
select public.set_certificate_override('00000000-0000-0000-0000-0000000000a1', true, 'Judged all morning; missed the scanner');
select pg_temp.expect((select eligible and serial is not null from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000a1'), 'issuing anyway gives a number');
select public.set_certificate_override('00000000-0000-0000-0000-0000000000b2', false, 'Asked us not to');
select pg_temp.expect((select bool_and(not eligible) from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000b2'), 'holding back works');
select pg_temp.expect(public.certificate_by_serial((select serial from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000c1')) ->> 'name' = 'Amara Okafor', 'the committee can open anyone''s before release');

-- Release --------------------------------------------------------------------------
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate('IL26-ATT-AAAA-AAAAA') ->> 'status' = 'not_released', 'nothing verifies before release');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.set_certificates_released(true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(((public.my_certificates()) -> 'items' -> 0 ->> 'serial') is not null, 'numbers shown after release');
select set_config('test.serial', (public.my_certificates()) -> 'items' -> 0 ->> 'serial', true);
select pg_temp.expect(public.certificate_by_serial(current_setting('test.serial')) ->> 'kind' = 'attendance', 'owners open their own');
select pg_temp.expect(public.certificate_by_serial(lower(current_setting('test.serial'))) is not null, 'numbers are not case sensitive');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.expect(public.certificate_by_serial(current_setting('test.serial')) is null, 'nobody else opens it');
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'status' = 'valid', 'anyone can verify a number');
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'name' = 'Amara Okafor', 'verification shows the printed name');
select pg_temp.expect(public.verify_certificate('IL26-ATT-AAAA-AAAAA') ->> 'status' = 'not_found', 'unknown numbers are not found');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect(not ((public.verify_certificate((select i ->> 'serial' from jsonb_array_elements((public.my_certificates()) -> 'items') i where i ->> 'kind' = 'award')) -> 'detail') ? 'citation'), 'the judges'' line is not public');

-- Names ----------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select public.set_my_certificate_name('Dr Amara Okafor-Bénédicte');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 ->> 'name' = 'Dr Amara Okafor-Bénédicte', 'people choose how their name is printed');
select pg_temp.expect(pg_temp.raises($$select public.set_my_certificate_name('<script>')$$, 'INVALID_NAME'), 'odd characters are refused');
select public.set_my_certificate_name('');
select pg_temp.expect((public.my_certificates()) -> 'items' -> 0 ->> 'name' = 'Amara Okafor', 'clearing it goes back to the account name');
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'serial' = current_setting('test.serial'), 'the number never changes');

-- Held back after release: withdrawn.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.set_certificate_override('00000000-0000-0000-0000-0000000000c1', false, null);
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'status' = 'withdrawn', 'a held-back certificate shows as withdrawn');

reset role;
rollback;
\echo ALL CERTIFICATE TESTS PASSED
