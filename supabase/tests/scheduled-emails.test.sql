-- Scheduled email tests. Run against a disposable database with every
-- migration applied, in a transaction that is rolled back. Ends by printing
-- ALL SCHEDULED EMAIL TESTS PASSED.
\set ON_ERROR_STOP on
begin;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000005e1', 'pres@x.test', '{"full_name":"Pat President"}'),
  ('00000000-0000-0000-0000-0000000005e2', 'dee@x.test', '{"full_name":"Dee Delegate"}');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000005e1';
update public.profiles set account_type = 'delegate', account_status = 'approved' where id = '00000000-0000-0000-0000-0000000005e2';

create or replace function pg_temp.as_user(uid text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  if uid is null then execute 'set role anon'; else execute 'set role authenticated'; end if;
end $$;
create or replace function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', msg; end if; raise notice 'ok - %', msg; end $$;

-- Someone who can send email schedules one, as themselves.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005e1');
insert into public.scheduled_emails (id, kind, send_at, fields, subject, audience, recipient_count, send_as, created_by, updated_by)
values ('00000000-0000-0000-0000-00000000a001', 'group', now() + interval '1 hour', '[["subject","Hello"],["body","Hello everyone, see you soon"]]', 'Hello', 'Delegates', 10,
        '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1');
select pg_temp.expect((select count(*) from public.scheduled_emails) = 1, 'a sender sees what they scheduled');
do $$ begin
  insert into public.scheduled_emails (kind, send_at, subject, send_as, created_by, updated_by)
  values ('group', now() + interval '1 hour', 'As someone else', '00000000-0000-0000-0000-0000000005e2', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1');
  raise exception 'FAILED: scheduled as someone else';
exception when insufficient_privilege then raise notice 'ok - cannot schedule as someone else'; end $$;
do $$ begin
  insert into public.scheduled_emails (kind, send_at, subject, status, send_as, created_by, updated_by)
  values ('group', now() + interval '1 hour', 'Already sent', 'sent', auth.uid(), auth.uid(), auth.uid());
  raise exception 'FAILED: added one marked sent';
exception when insufficient_privilege then raise notice 'ok - new ones start as scheduled'; end $$;
update public.scheduled_emails set subject = 'Hello again', updated_by = auth.uid() where id = '00000000-0000-0000-0000-00000000a001';
select pg_temp.expect((select subject from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a001') = 'Hello again', 'a sender can change one that has not gone');
do $$ begin
  update public.scheduled_emails set status = 'sent' where id = '00000000-0000-0000-0000-00000000a001';
  raise exception 'FAILED: marked it sent';
exception when insufficient_privilege then raise notice 'ok - a sender cannot mark one as sent'; end $$;
do $$ begin perform public.claim_scheduled_email(null); raise exception 'FAILED: signed-in user picked up an email';
exception when insufficient_privilege then raise notice 'ok - only the server picks up due emails'; end $$;
do $$ begin perform public.finish_scheduled_email('00000000-0000-0000-0000-00000000a001', true, 'x', 1); raise exception 'FAILED: signed-in user finished an email';
exception when insufficient_privilege then raise notice 'ok - only the server records results'; end $$;

-- A delegate can't see, add or cancel any.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005e2');
select pg_temp.expect((select count(*) from public.scheduled_emails) = 0, 'a delegate cannot see scheduled emails');
do $$ begin
  insert into public.scheduled_emails (kind, send_at, subject, send_as, created_by, updated_by) values ('group', now() + interval '1 hour', 'Nope', auth.uid(), auth.uid(), auth.uid());
  raise exception 'FAILED: delegate scheduled one';
exception when insufficient_privilege then raise notice 'ok - a delegate cannot schedule'; end $$;
do $$ begin perform public.cancel_scheduled_email('00000000-0000-0000-0000-00000000a001'); raise exception 'FAILED: delegate cancelled';
exception when insufficient_privilege then raise notice 'ok - a delegate cannot cancel'; end $$;
select pg_temp.as_user(null);
do $$ begin perform count(*) from public.scheduled_emails; raise exception 'FAILED: visitor read scheduled emails';
exception when insufficient_privilege then raise notice 'ok - visitors cannot see scheduled emails'; end $$;
reset role;

-- The server: nothing is due yet, then it is, and it's picked up once only.
set role service_role;
select pg_temp.expect((select count(*) from public.claim_scheduled_email(null)) = 0, 'nothing picked up before its time');
select pg_temp.expect((select checked_at from public.scheduled_email_heartbeat) is not null, 'each check is noted');
reset role;
update public.scheduled_emails set send_at = now() - interval '1 minute' where id = '00000000-0000-0000-0000-00000000a001';
set role service_role;
select pg_temp.expect((select count(*) from public.claim_scheduled_email(null) where status = 'sending') = 1, 'a due email is picked up and marked sending');
select pg_temp.expect((select count(*) from public.claim_scheduled_email(null)) = 0, 'it is not picked up twice');
reset role;

select pg_temp.as_user('00000000-0000-0000-0000-0000000005e1');
select pg_temp.expect(not public.cancel_scheduled_email('00000000-0000-0000-0000-00000000a001'), 'one that is sending cannot be cancelled');
update public.scheduled_emails set subject = 'Too late', updated_by = auth.uid() where id = '00000000-0000-0000-0000-00000000a001';
select pg_temp.expect((select subject from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a001') = 'Hello again', 'one that is sending cannot be changed');
reset role;

set role service_role;
select public.finish_scheduled_email('00000000-0000-0000-0000-00000000a001', true, 'Sent to 10 of 10 people.', 10);
reset role;
select pg_temp.expect((select status = 'sent' and delivered = 10 and finished_at is not null from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a001'), 'the result is recorded');
set role service_role;
select public.finish_scheduled_email('00000000-0000-0000-0000-00000000a001', false, 'Again', 0);
reset role;
select pg_temp.expect((select status from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a001') = 'sent', 'a finished one is not changed again');

-- Send now picks up that one only, even before its time.
insert into public.scheduled_emails (id, kind, send_at, subject, send_as, created_by, updated_by) values
  ('00000000-0000-0000-0000-00000000a002', 'direct', now() + interval '2 days', 'Later', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1'),
  ('00000000-0000-0000-0000-00000000a003', 'reminder', now() + interval '3 days', 'Cancel me', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1', '00000000-0000-0000-0000-0000000005e1');
set role service_role;
select pg_temp.expect((select id from public.claim_scheduled_email('00000000-0000-0000-0000-00000000a002')) = '00000000-0000-0000-0000-00000000a002', 'send now picks up that one');
reset role;

-- Cancelling: only while scheduled.
select pg_temp.as_user('00000000-0000-0000-0000-0000000005e1');
select pg_temp.expect(public.cancel_scheduled_email('00000000-0000-0000-0000-00000000a003'), 'a scheduled one can be cancelled');
select pg_temp.expect(not public.cancel_scheduled_email('00000000-0000-0000-0000-00000000a003'), 'it cannot be cancelled twice');
reset role;
select pg_temp.expect((select status = 'cancelled' and cancelled_by = '00000000-0000-0000-0000-0000000005e1' from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a003'), 'who cancelled it is recorded');
set role service_role;
reset role;
update public.scheduled_emails set send_at = now() - interval '1 hour' where id = '00000000-0000-0000-0000-00000000a003';
set role service_role;
select pg_temp.expect((select count(*) from public.claim_scheduled_email(null)) = 0, 'a cancelled one never goes');
reset role;

-- One stuck sending for 20 minutes is marked failed, never retried.
update public.scheduled_emails set started_at = now() - interval '25 minutes' where id = '00000000-0000-0000-0000-00000000a002';
set role service_role;
select count(*) from public.claim_scheduled_email(null);
reset role;
select pg_temp.expect((select status = 'failed' and result like 'It stopped part-way%' from public.scheduled_emails where id = '00000000-0000-0000-0000-00000000a002'), 'a stuck one is marked failed');

select pg_temp.expect((select count(*) from public.audit_events where entity = 'scheduled_emails') >= 3, 'changes are in the audit log');

\echo ALL SCHEDULED EMAIL TESTS PASSED
rollback;
