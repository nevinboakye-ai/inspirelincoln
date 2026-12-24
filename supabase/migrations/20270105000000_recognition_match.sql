-- Prof Danny McLaughlin's special recognition, matched more forgivingly.
--
-- The first seed (20270104000000) only matched a certificate named exactly
-- "Danny McLaughlin" once titles were dropped, so "Daniel McLaughlin",
-- "Prof D. McLaughlin", "Danny Mc Laughlin" or a name only on his account
-- were missed. This matches any certificate whose printed or account name
-- starts with a first name beginning with D and has McLaughlin after it, and gives
-- every such record (he may be on the board as both an account and a
-- website judge) the approved wording. Existing wording edited on the
-- board is kept. Safe to run more than once. Needs 20270104000000 first.

insert into public.certificate_overrides (edition_id, holder, recognition, recognition_email, updated_at)
select distinct public.current_edition_id(), x.holder,
       'as **INSPIRE Staff Lead**, played a major role in making the **INSPIRE Lincoln 2026 National Medical Research Conference** possible, supporting the organising committee throughout the months of planning',
       'INSPIRE Lincoln 2026 simply would not have happened without you. Over the months of planning you supported us at every step, and your backing is what made it possible for us to bring a national conference to Lincoln Medical School. On behalf of everyone on the committee, thank you. It''s a real pleasure to present you with a Certificate of Recognition.',
       now()
  from public.certificate_people() x
  cross join lateral unnest(array[x.name, x.account_name]) as n(nm)
 where replace(public.certificate_name_key(n.nm), ' ', '') ~ '^d[a-z]*mclaughlin'
on conflict (edition_id, holder) do update
  set recognition = coalesce(public.certificate_overrides.recognition, excluded.recognition),
      recognition_email = coalesce(public.certificate_overrides.recognition_email, excluded.recognition_email),
      updated_at = now();
