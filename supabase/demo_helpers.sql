-- Demo helpers. Run in Supabase Dashboard > SQL Editor. None of these change the app itself.

-- 1) Start the demo clean: removes all requests and lost items, next request will be R-0001
delete from public.requests;
delete from public.lost_items;
select setval('public.request_no_seq', 1, false);

-- 2) Show the Overdue flag instantly (instead of waiting for the target time):
--    makes the newest Open request overdue. Refresh the staff dashboard afterwards.
update public.requests set due_at = now() - interval '5 minutes'
 where id = (select id from public.requests where status <> 'Completed' order by created_at desc limit 1);

-- 3) Put the catalogue back to the original 22 active services
update public.services set active = true;
