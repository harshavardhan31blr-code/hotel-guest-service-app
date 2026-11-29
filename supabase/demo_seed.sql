-- Serenity Inn demo data. Safe to re-run: it wipes requests / lost items and re-creates them
-- relative to the current time, so run it again just before a demo to get fresh timings.
-- (Run in Supabase SQL editor. Staff logins must already exist: manager, supervisor, staff1..staff8.)

-- Telugu staff names
update public.staff_profiles p set full_name = v.n
from auth.users u, (values
 ('srinivas','Srinivas Reddy'),('padmavathi','Padmavathi Naidu'),
 ('ravi','Ravi Teja'),('sravani','Sravani Devi'),('anusha','Anusha Chowdary'),('venkatesh','Venkatesh Goud'),
 ('harika','Harika Rao'),('karthik','Karthik Varma'),('bhavani','Bhavani Sastry'),('sai','Sai Kiran')) v(u,n)
where u.id = p.id and u.email = v.u || '@hotel.demo';

delete from public.requests;
delete from public.lost_items;
select setval('public.request_no_seq', 1, false);
update public.services set active = true;

insert into public.requests
 (service_id, service_name, category_name, room_no, notes, guest_token, status, target_minutes,
  created_at, due_at, assigned_to, assigned_at, started_at, started_by, completed_at, completed_by, is_late, rating, rating_comment, rated_at)
select sv.id, sv.name_en, c.name_en, x.room, x.notes, 'seed-' || x.n, x.status, sv.target_minutes,
  now() - x.created * interval '1 minute',
  now() - x.created * interval '1 minute' + sv.target_minutes * interval '1 minute',
  st.id,
  case when st.id is not null then now() - x.created * interval '1 minute' + interval '1 minute' end,
  case when x.started is not null then now() - x.started * interval '1 minute' end,
  case when x.started is not null then st.id end,
  case when x.done is not null then now() - x.done * interval '1 minute' end,
  case when x.done is not null then st.id end,
  case when x.done is not null then (now() - x.done * interval '1 minute') > (now() - x.created * interval '1 minute' + sv.target_minutes * interval '1 minute') end,
  x.rating, x.cmt,
  case when x.rating is not null then now() - x.done * interval '1 minute' + interval '2 minutes' end
from (values
 (1, 2,'204','Two extra please',                300,'Completed','sravani',296,290,5,'Very quick, thank you!'),
 (2,11,'310','AC making a noise',               280,'Completed','ravi',270,230,3,'Took a while but works now.'),
 (3, 6,'118','Idli and filter coffee',          240,'Completed','harika',235,215,4,'Hot and tasty.'),
 (4,20,'402','Five items',                      200,'Completed','bhavani',190,150,null,null),
 (5, 4,'215',null,                              150,'Completed','anusha',140,120,4,'Good, slightly late.'),
 (6,15,'507','Wi-Fi keeps disconnecting',        90,'Completed','venkatesh', 80, 72,5,'Fixed fast.'),
 (7,13,'305','Water leaking under the sink',     75,'In Progress','sai',20,null,null,null),
 (8, 5,'112',null,                               60,'Open',null,null,null,null,null),
 (9, 9,'221','Two cups, less sugar',             40,'Open','harika',null,null,null,null),
 (10,21,'408','Two shirts',                      20,'In Progress','bhavani',10,null,null,null),
 (11,14,'118','Bathroom light flickers',         10,'Open',null,null,null,null,null),
 (12, 7,'302','Veg thali, no onion',              6,'Open',null,null,null,null,null),
 (13,22,'209','One saree, one suit',              4,'Open',null,null,null,null,null),
 (14,17,'501','Airport at 6 am',                  3,'Open',null,null,null,null,null),
 (15, 1,'220',null,                               1,'Open',null,null,null,null,null)
) as x(n, svc, room, notes, created, status, who, started, done, rating, cmt)
join public.services sv on sv.id = x.svc
join public.service_categories c on c.id = sv.category_id
left join auth.users u on u.email = x.who || '@hotel.demo'
left join public.staff_profiles st on st.id = u.id
order by x.created desc;

insert into public.lost_items (room_no, found_date, description, status, returned_to, returned_at, logged_by)
select v.r, current_date - v.d, v.t, v.s, v.rt, case when v.s = 'Returned' then now() - interval '3 hours' end, p.id
from (values
 ('204',1,'Black umbrella','Found',null),
 ('310',2,'White phone charger','Returned','Mr. Narasimha Rao'),
 ('118',0,'Gold bracelet in bathroom','Found',null)) v(r,d,t,s,rt)
cross join (select id from public.staff_profiles where role = 'supervisor' limit 1) p;
