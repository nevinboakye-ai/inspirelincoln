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
update public.profiles set account_status = 'approved', account_type = 'executive_committee', committee_position = 'Treasurer' where id = '00000000-0000-0000-0000-0000000000d1';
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
update public.workshops set facilitator = 'Dr. Wendy Lead and Dr Olu Website'
 where edition_id = public.current_edition_id() and number = 1;
-- A keynote speaker on the Speakers page who never made an account.
insert into public.speakers (id, slug, full_name, published, session_type) values
  ('00000000-0000-0000-0000-00000000aa04', 'pat-public', 'Prof Pat Public', true, 'keynote');
-- The exec member also presented a poster.
update public.profiles set extra_types = array['poster_presenter']::public.account_type[], presentation_title = 'Committee poster'
 where id = '00000000-0000-0000-0000-0000000000d1';

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), true);
  if uid is null then execute 'set local role anon'; else execute 'set local role authenticated'; end if;
end $$;
create or replace function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.raises(q text, needle text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return position(needle in sqlerrm) > 0 or needle = ''; end $$;
-- The signed-in person's certificate: its parts, e.g. "attendance,award:oral,presentation:oral", or null if none issued.
create or replace function pg_temp.mine() returns jsonb language sql as $$
  select (public.my_certificates()) -> 'items' -> 0
$$;
create or replace function pg_temp.parts() returns text language sql as $$
  select case when (pg_temp.mine() ->> 'eligible')::boolean then
    (select string_agg(p ->> 'kind' || coalesce(nullif(':' || (p ->> 'ref'), ':'), ''), ',' order by p ->> 'kind', p ->> 'ref')
       from jsonb_array_elements(pg_temp.mine() -> 'parts') p) end
$$;

-- Numbers -----------------------------------------------------------------------
select pg_temp.expect(public.certificate_check_char('ATTK7MQ2XRP') = public.certificate_check_char('ATTK7MQ2XRP'), 'check character is stable');
select pg_temp.expect(public.certificate_check_char('ATTK7MQ2XRP') <> public.certificate_check_char('ATTK7MQ2XRQ'), 'one changed character changes the check');
select pg_temp.expect(public.new_certificate_serial('attendance', 2026) ~ '^IL26-ATT-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{5}$', 'serial format');
select pg_temp.expect(public.certificate_name_key('Prof. Jane O''Neil') = public.certificate_name_key('jane oneil'), 'names compare without titles or punctuation');
select pg_temp.expect(public.certificate_talk_title('Keynote speaker 1') is null and public.certificate_talk_title('Evidence at scale') = 'Evidence at scale', 'placeholder keynote titles are not printed');

-- One certificate each ------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(jsonb_array_length((public.my_certificates()) -> 'items') = 1, 'one certificate per person');
select pg_temp.expect(pg_temp.parts() = 'attendance', 'a checked-in delegate: attendance');
select pg_temp.expect(((public.my_certificates()) ->> 'released')::boolean = false, 'not released yet');
select pg_temp.expect(pg_temp.mine() ->> 'serial' is null, 'no number shown before release');
select pg_temp.expect(pg_temp.raises($$select public.certificates_board()$$, 'NOT_ALLOWED'), 'delegates cannot read the board');
select pg_temp.expect(pg_temp.raises($$select public.set_certificates_released(true)$$, 'NOT_ALLOWED'), 'delegates cannot release');
select pg_temp.expect(pg_temp.raises($$select * from public.certificates$$, 'permission denied'), 'nobody reads the numbers table directly');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.expect(pg_temp.parts() is null, 'a delegate who was not checked in gets none');
select pg_temp.expect(((public.my_certificates()) ->> 'checked_in')::boolean = false, 'and is told they were not checked in');

select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect(pg_temp.parts() = 'attendance,award:oral,presentation:oral', 'oral presenter: one certificate naming the talk and the prize');
select pg_temp.expect(pg_temp.mine() ->> 'kind' = 'award', 'led by the prize');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect(pg_temp.parts() = 'attendance,presentation:poster', 'poster presenter');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b3');
select pg_temp.expect(pg_temp.parts() = 'attendance', 'a presenter marked as not presenting keeps attendance only');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect(pg_temp.parts() = 'speaker', 'keynote speaker');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Prof Kay Note', 'staff are named as on the Speakers page');
select pg_temp.expect(pg_temp.mine() -> 'parts' -> 0 -> 'detail' ->> 'keynote' = 'true', 'marked as a keynote');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect(pg_temp.parts() like 'workshop:%', 'workshop lead found from the facilitator line');
-- Titles (needs 20270102000000_certificate_titles.sql): a name chosen without one takes the Speakers page's.
-- (Name changes are requests the committee approves: 20270106000000_certificate_name_requests.sql.)
select public.set_my_certificate_name('Wendy Lead');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.review_certificate_name('00000000-0000-0000-0000-0000000000a3', true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Dr Wendy Lead', 'a speaker''s title is kept when they leave it out');
select public.set_my_certificate_name('Professor Wendy Lead');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.review_certificate_name('00000000-0000-0000-0000-0000000000a3', true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Professor Wendy Lead', 'a title they chose is kept');
select public.set_my_certificate_name('');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Jo Judge', 'nobody gets a title the website doesn''t give them');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a3');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.parts() = 'judge', 'judges get theirs without being scanned in');

-- The committee -------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect(pg_temp.parts() = 'attendance,committee,presentation:poster', 'a committee member who presented: one certificate with both, issued without check-in');
select pg_temp.expect(pg_temp.mine() -> 'positions' = '["Treasurer"]'::jsonb, 'their position from their profile');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d2');
select pg_temp.expect(pg_temp.parts() = 'committee', 'every team gets one');
select pg_temp.expect(pg_temp.mine() -> 'parts' -> 0 -> 'detail' ->> 'team' = 'logistics_team', 'the most specific team is printed');

-- The board ----------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect((select count(*) from public.certificates_board() where holder like 'n:%') = 2, 'website-only workshop lead and keynote are listed');
select pg_temp.expect((select name from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'Dr Olu Website', 'named as on the website');
select pg_temp.expect((select eligible and serial is not null from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Pat Public')), 'and issued with a number');
select pg_temp.expect((select count(*) from public.certificates_board() where holder = 'u:00000000-0000-0000-0000-0000000000a3') = 1, 'a lead with an account is not listed twice');
select pg_temp.expect((select not eligible from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000c2'), 'the board includes people who were not checked in');
select public.set_certificate_override('u:00000000-0000-0000-0000-0000000000c2', true, 'Seen at the poster session', null, null);
select pg_temp.expect((select eligible and serial is not null from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000c2'), 'issuing anyway gives a number');
select public.set_certificate_override('u:00000000-0000-0000-0000-0000000000b2', false, 'Asked us not to', null, null);
select pg_temp.expect((select not eligible from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000b2'), 'holding back works');
select public.set_certificate_override('u:00000000-0000-0000-0000-0000000000d1', null, null, null, array['Treasurer', 'Finance Lead']);
select pg_temp.expect((select positions from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000d1') = array['Treasurer', 'Finance Lead'], 'positions can be set');
select public.set_certificate_override('n:' || public.certificate_name_key('Olu Website'), null, null, 'Dr Olúwaseun Website', null);
select pg_temp.expect((select name from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'Dr Olúwaseun Website', 'names can be corrected for people without an account');
select pg_temp.expect(pg_temp.raises($$select public.set_certificate_override('u:00000000-0000-0000-0000-0000000000d1', null, null, '<b>', null)$$, 'INVALID_NAME'), 'odd names are refused');

-- Email addresses for people without an account (needs 20270101000000_certificate_contact_email.sql).
select public.set_certificate_email('n:' || public.certificate_name_key('Olu Website'), '  Olu@Example.TEST ');
select pg_temp.expect((select email from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'olu@example.test', 'an email address can be added for someone without an account');
select pg_temp.expect(pg_temp.raises($$select public.set_certificate_email('n:x', 'not an email')$$, 'INVALID_EMAIL'), 'odd addresses are refused');
select pg_temp.expect(pg_temp.raises($$select public.set_certificate_email('u:00000000-0000-0000-0000-0000000000c1', 'a@b.co')$$, 'HAS_ACCOUNT'), 'people with an account keep their own address');
select public.set_certificate_override('n:' || public.certificate_name_key('Olu Website'), null, null, null, null);
select pg_temp.expect((select email from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'olu@example.test', 'resetting their other changes keeps the address');
select pg_temp.expect((select name from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'Dr Olu Website', 'and the name goes back to the website''s');
select pg_temp.expect((select email from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000c1') = 'delegate@example.test', 'people with an account: their account address');
select public.set_certificate_override('n:' || public.certificate_name_key('Olu Website'), null, null, 'Dr Olúwaseun Website', null);
-- Special recognition (needs 20270104000000_certificate_recognition.sql).
select public.set_certificate_recognition('n:' || public.certificate_name_key('Olu Website'), 'played a major role in making the conference possible.', 'The conference simply would not have happened without you. Thank you.');
select pg_temp.expect((select parts -> 0 -> 'detail' ->> 'recognition' from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) = 'played a major role in making the conference possible.', 'a recognition is carried on the certificate');
select pg_temp.expect(pg_temp.raises($$select public.set_certificate_recognition('n:x', 'too short', null)$$, 'INVALID_RECOGNITION'), 'a recognition needs real wording');
select public.set_certificate_email('n:' || public.certificate_name_key('Olu Website'), null);
select public.set_certificate_override('n:' || public.certificate_name_key('Olu Website'), null, null, null, null);
select pg_temp.expect((select parts -> 0 -> 'detail' ->> 'recognitionEmail' from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) like 'The conference simply%', 'clearing other changes keeps a recognition');
select public.set_certificate_recognition('n:' || public.certificate_name_key('Olu Website'), null, null);
select pg_temp.expect((select parts -> 0 -> 'detail' -> 'recognition' from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Olu Website')) is null, 'and clearing it puts the certificate back');
select public.set_certificate_email('n:' || public.certificate_name_key('Olu Website'), 'olu@example.test');
select public.set_certificate_override('n:' || public.certificate_name_key('Olu Website'), null, null, 'Dr Olúwaseun Website', null);
-- Making an account for a website-only keynote speaker keeps their certificate and its number.
select set_config('test.pat_serial', (select serial from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Pat Public')), true);
select public.set_certificate_email('n:' || public.certificate_name_key('Pat Public'), 'pat@example.test');
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'pat@example.test', '{"full_name":"Prof Pat Public","account_type":"speaker"}');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect(public.link_certificate_account('n:' || public.certificate_name_key('Pat Public'), '00000000-0000-0000-0000-0000000000e1') = 'u:00000000-0000-0000-0000-0000000000e1', 'a new account takes over a website-only certificate');
select pg_temp.expect((select serial from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000e1') = current_setting('test.pat_serial'), 'with the same number');
select pg_temp.expect((select count(*) from public.certificates_board() where holder = 'n:' || public.certificate_name_key('Pat Public')) = 0, 'and only once');
select pg_temp.expect((select parts::text like '%keynote%' and eligible and email = 'pat@example.test' from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000e1'), 'still for their keynote, issued, at their address');
reset role;
update public.profiles set created_at = now() - interval '2 days' where id = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.expect((select account_status = 'approved' and account_type = 'speaker' from public.profiles where id = '00000000-0000-0000-0000-0000000000e1'), 'the account is an approved speaker');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect(pg_temp.raises($$select public.link_certificate_account('n:' || public.certificate_name_key('Olu Website'), '00000000-0000-0000-0000-0000000000c1')$$, 'NOT_NEW_ACCOUNT'), 'an existing account can''t take over someone else''s certificate');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(pg_temp.raises($$select public.set_certificate_email('n:x', 'a@b.co')$$, 'NOT_ALLOWED'), 'only certificate managers can add addresses');
select pg_temp.expect((select count(*) from public.certificate_overrides) = 0, 'and only they can read them');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect(public.certificate_by_serial((select serial from public.certificates_board() where user_id = '00000000-0000-0000-0000-0000000000c1')) ->> 'name' = 'Amara Okafor', 'the committee can open anyone''s before release');

-- Release --------------------------------------------------------------------------
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate('IL26-ATT-AAAA-AAAAA') ->> 'status' = 'not_released', 'nothing verifies before release');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.set_certificates_released(true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(pg_temp.mine() ->> 'serial' is not null, 'numbers shown after release');
select set_config('test.serial', pg_temp.mine() ->> 'serial', true);
select pg_temp.expect(public.certificate_by_serial(current_setting('test.serial')) ->> 'kind' = 'attendance', 'owners open their own');
select pg_temp.expect(public.certificate_by_serial(lower(current_setting('test.serial'))) is not null, 'numbers are not case sensitive');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.expect(public.certificate_by_serial(current_setting('test.serial')) is null, 'nobody else opens it');
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'status' = 'valid', 'anyone can verify a number');
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'name' = 'Amara Okafor', 'verification shows the printed name');
select pg_temp.expect(public.verify_certificate('IL26-ATT-AAAA-AAAAA') ->> 'status' = 'not_found', 'unknown numbers are not found');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.expect(not (public.verify_certificate(pg_temp.mine() ->> 'serial')::text like '%citation%'), 'the judges'' line is not public');

-- Names ----------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(public.set_my_certificate_name('Dr Amara Okafor-Bénédicte') = 'requested', 'a new name is a request');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Amara Okafor', 'and the certificate keeps its name until it''s approved');
select pg_temp.expect(pg_temp.mine() ->> 'certificate_name_requested' = 'Dr Amara Okafor-Bénédicte', 'they can see what they asked for');
select pg_temp.expect(pg_temp.raises($$select public.review_certificate_name('00000000-0000-0000-0000-0000000000c1', true)$$, 'NOT_ALLOWED'), 'nobody approves their own');
select pg_temp.expect(pg_temp.raises($$select * from public.certificate_name_requests()$$, 'NOT_ALLOWED'), 'or sees everyone''s requests');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select pg_temp.expect((select requested from public.certificate_name_requests() where user_id = '00000000-0000-0000-0000-0000000000c1') = 'Dr Amara Okafor-Bénédicte', 'the committee sees the request');
select public.review_certificate_name('00000000-0000-0000-0000-0000000000c1', false);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Amara Okafor' and pg_temp.mine() ->> 'certificate_name_requested' is null, 'a declined request changes nothing');
select public.set_my_certificate_name('Dr Amara Okafor-Bénédicte');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.review_certificate_name('00000000-0000-0000-0000-0000000000c1', true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Dr Amara Okafor-Bénédicte', 'people choose how their name is printed, once approved');
select pg_temp.expect(pg_temp.raises($$select public.set_my_certificate_name('<script>')$$, 'INVALID_NAME'), 'odd characters are refused');
select public.set_my_certificate_name('');
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Amara Okafor', 'clearing it goes back to the account name');
-- Renaming yourself on your profile after release doesn't rename your certificate.
-- (As the app does it; the local test database has no table grants, so as the owner with their sign-in.)
reset role;
update public.profiles set full_name = 'Someone Else' where id = '00000000-0000-0000-0000-0000000000c1';
set local role authenticated;
select pg_temp.expect(pg_temp.mine() ->> 'name' = 'Amara Okafor', 'a profile rename doesn''t change the certificate');
select pg_temp.expect(pg_temp.mine() ->> 'certificate_name_requested' = 'Someone Else', 'it waits as a request instead');
select public.cancel_my_certificate_name_request();
select pg_temp.expect(pg_temp.mine() ->> 'certificate_name_requested' is null, 'and can be withdrawn');
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'serial' = current_setting('test.serial'), 'the number never changes');

-- Held back after release: withdrawn.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000d1');
select public.set_certificate_override('u:00000000-0000-0000-0000-0000000000c1', false, null, null, null);
select pg_temp.as_user(null);
select pg_temp.expect(public.verify_certificate(current_setting('test.serial')) ->> 'status' = 'withdrawn', 'a held-back certificate shows as withdrawn');

reset role;
rollback;
\echo ALL CERTIFICATE TESTS PASSED
