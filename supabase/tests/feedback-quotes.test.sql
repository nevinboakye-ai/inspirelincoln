-- Feedback quotes on the homepage. Run against a disposable database with every migration and
-- the seed applied. Ends by printing ALL FEEDBACK QUOTE TESTS PASSED.
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'pres@x.test', '{"full_name":"President"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'dana@x.test', '{"full_name":"Dana Delegate"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'pat@x.test', '{"full_name":"Pat Poster"}'),
  ('00000000-0000-0000-0000-0000000000a4', 'nia@x.test', '{"full_name":"Nia Nope"}');
update public.profiles set account_type = 'president', account_status = 'approved' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set account_type = 'delegate', account_status = 'approved' where id in ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a4');
update public.profiles set account_type = 'poster_presenter', account_status = 'approved' where id = '00000000-0000-0000-0000-0000000000a3';

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if; end $$;
create or replace function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;
create or replace function pg_temp.ref(uid text) returns text language sql as $$
  select public.feedback_ref(uid::uuid, public.current_edition_id()) $$;

-- Dana and Pat are happy to be quoted; Nia isn't.
insert into public.conference_feedback (edition_id, user_id, roles, overall, recommend, highlight_note, improve_note, comments, quote_ok, created_at) values
  (public.current_edition_id(), '00000000-0000-0000-0000-0000000000a2', '{delegate}', 5, 10, 'Best day of the year', 'More coffee', 'Thank you all', true, now()),
  (public.current_edition_id(), '00000000-0000-0000-0000-0000000000a3', '{poster_presenter}', 5, 9, 'Presenting was brilliant', null, null, true, now()),
  (public.current_edition_id(), '00000000-0000-0000-0000-0000000000a4', '{delegate}', 4, 8, 'Not for sharing', null, null, false, now());

-- 1. Delegates can't choose quotes, and can't read the table
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a2');
do $$ begin perform public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a2'), 'highlight_note', true); raise exception 'FAILED: delegate chose a quote';
exception when sqlstate 'P0001' then if sqlerrm like 'FAILED%' then raise; end if; raise notice 'ok - delegate cannot choose quotes'; end $$;
do $$ begin perform 1 from public.feedback_quotes; raise exception 'FAILED: delegate read feedback_quotes';
exception when insufficient_privilege then raise notice 'ok - feedback_quotes is not readable directly'; end $$;

-- 2. The committee sees a reference for each answer, and can choose quotable comments only
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select count(*) from jsonb_array_elements(public.conference_feedback_summary()->'rows') r where length(r->>'ref') = 32) = 3, 'summary gives every answer a reference');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a2'), 'comments', true) = 'ok', 'committee shows a comment');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a3'), 'highlight_note', true) = 'ok', 'committee shows a best bit');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a3'), 'highlight_note', true) = 'ok', 'showing twice is harmless');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a2'), 'improve_note', true) = 'not_quotable', '"To change" can never be shown');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a4'), 'highlight_note', true) = 'not_quotable', 'someone who did not agree cannot be quoted');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a3'), 'comments', true) = 'not_found', 'an empty comment cannot be shown');
select pg_temp.expect(public.feedback_quote_set(md5('nobody'), 'comments', true) = 'not_found', 'an unknown reference is refused');
select pg_temp.expect((select r->'featured' from jsonb_array_elements(public.conference_feedback_summary()->'rows') r where r->>'ref' = pg_temp.ref('00000000-0000-0000-0000-0000000000a2')) = '["comments"]', 'summary says which comments are shown');

-- 3. Visitors see the chosen comments without names, in the order chosen
select pg_temp.as_user(null);
select pg_temp.expect((select array_agg(quote || '|' || who) from public.public_feedback_quotes()) = array['Thank you all|delegate', 'Presenting was brilliant|presenter'], 'visitors see the chosen quotes');

-- 4. Taking one off, and removing an account, take it off the homepage
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(public.feedback_quote_set(pg_temp.ref('00000000-0000-0000-0000-0000000000a2'), 'comments', false) = 'ok', 'committee takes a comment off');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a3';
select pg_temp.as_user(null);
select pg_temp.expect(not exists (select 1 from public.public_feedback_quotes()), 'nothing left on the homepage');
reset role;

select 'ALL FEEDBACK QUOTE TESTS PASSED';
