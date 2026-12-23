-- =====================================================================
-- History timeline: 2023 in Leicester, 2024 in Nottingham, 2025 in Norwich.
--
--   * The 2023 entry now says the conference was hosted in Leicester (the
--     Leicester INSPIRE MedAll page, and the dinner at Leicester's Grand
--     Hotel).
--   * Adds 2024 (University of Nottingham) and 2025 (University of East
--     Anglia), as confirmed by the committee. No public record of either
--     was found, so they say only who hosted. Add dates, themes or
--     speakers in Committee dashboard > History timeline.
--   * The timeline is shown oldest first, by year; sort order doesn't
--     matter. Safe to run more than once.
-- =====================================================================

update public.timeline_events
   set title = 'Leicester: four universities, one conference',
       description = 'Leicester hosted the INSPIRE Conference on 18 November 2023, run by a collaboration of the Universities of Leicester, Nottingham, Lincoln and East Anglia. It was free for medical students of every year group, with oral and poster presentations, workshops, keynote speakers and prizes, followed by a three-course dinner at the Grand Hotel in Leicester.'
 where year = '2023' and title = 'Four universities, one conference';

insert into public.timeline_events (year, title, description, verified, published, sort)
select '2025', 'Back to Norwich', 'The University of East Anglia hosted the 2025 conference in Norwich, the last stop in the rotation before INSPIRE came to Lincoln in 2026.', true, true, 1
 where not exists (select 1 from public.timeline_events x where x.year = '2025');

insert into public.timeline_events (year, title, description, verified, published, sort)
select '2024', 'Nottingham''s turn', 'The University of Nottingham hosted the 2024 conference, taking its turn in the rotation between the partner medical schools that has run since INSPIRE began.', true, true, 1
 where not exists (select 1 from public.timeline_events x where x.year = '2024');
