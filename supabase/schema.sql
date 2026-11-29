-- P02 Hotel Guest Service Request App : schema, security, functions, seed
-- Guests are anonymous and identified only by a private device token (localStorage).
-- Staff sign in with Supabase Auth (email + password) and have a row in staff_profiles.

-- ---------- tables ----------
create table public.service_categories (
  id serial primary key,
  name_en text not null,
  name_hi text not null,
  sort_order int not null default 0
);

create table public.services (
  id serial primary key,
  category_id int not null references public.service_categories(id) on delete restrict,
  name_en text not null,
  name_hi text not null,
  target_minutes int not null check (target_minutes > 0),
  active boolean not null default true
);

create table public.staff_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('manager','supervisor','staff')),
  active boolean not null default true
);

create sequence public.request_no_seq start 1001;

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  request_no text not null unique default ('REQ-' || nextval('public.request_no_seq')),
  service_id int references public.services(id) on delete set null,
  service_name text not null,
  category_name text not null,
  room_no text not null,
  notes text,
  guest_token text not null,
  status text not null default 'Open' check (status in ('Open','In Progress','Completed')),
  target_minutes int not null,
  created_at timestamptz not null default now(),
  due_at timestamptz not null,
  assigned_to uuid references public.staff_profiles(id) on delete set null,
  assigned_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  is_late boolean,
  rating int check (rating between 1 and 5),
  rating_comment text,
  rated_at timestamptz
);
create index requests_status_created_idx on public.requests (status, created_at);
create index requests_token_idx on public.requests (guest_token);
create index requests_assigned_idx on public.requests (assigned_to);

create table public.offers (
  id serial primary key,
  title text not null,
  description text not null,
  valid_from date not null default current_date,
  valid_to date not null,
  active boolean not null default true,
  check (valid_to >= valid_from)
);

create table public.lost_items (
  id serial primary key,
  room_no text not null,
  found_date date not null default current_date,
  description text not null,
  status text not null default 'Found' check (status in ('Found','Returned')),
  returned_to text,
  returned_at timestamptz,
  logged_by uuid default auth.uid() references public.staff_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- helper functions ----------
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.staff_profiles where id = auth.uid() and active);
$$;

create or replace function public.has_role(roles text[]) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.staff_profiles where id = auth.uid() and active and role = any(roles));
$$;

-- ---------- row level security ----------
alter table public.service_categories enable row level security;
alter table public.services          enable row level security;
alter table public.staff_profiles    enable row level security;
alter table public.requests          enable row level security;
alter table public.offers            enable row level security;
alter table public.lost_items        enable row level security;

create policy cat_read   on public.service_categories for select to anon, authenticated using (true);
create policy cat_manage on public.service_categories for all to authenticated
  using (public.has_role(array['manager'])) with check (public.has_role(array['manager']));

create policy svc_read   on public.services for select to anon, authenticated
  using (active or public.has_role(array['manager']));
create policy svc_manage on public.services for all to authenticated
  using (public.has_role(array['manager'])) with check (public.has_role(array['manager']));

create policy staff_read on public.staff_profiles for select to authenticated
  using (id = auth.uid() or public.is_staff());

create policy req_staff_read on public.requests for select to authenticated using (public.is_staff());

create policy offer_read on public.offers for select to anon, authenticated
  using ((active and (now() at time zone 'Asia/Kolkata')::date between valid_from and valid_to)
         or public.has_role(array['manager']));
create policy offer_manage on public.offers for all to authenticated
  using (public.has_role(array['manager'])) with check (public.has_role(array['manager']));

create policy lost_read   on public.lost_items for select to authenticated using (public.is_staff());
create policy lost_insert on public.lost_items for insert to authenticated with check (public.is_staff());
create policy lost_update on public.lost_items for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Requests: no direct writes; staff may read everything except the private guest_token.
revoke all on public.requests from anon, authenticated;
grant select (id, request_no, service_id, service_name, category_name, room_no, notes, status,
              target_minutes, created_at, due_at, assigned_to, assigned_at, started_at,
              completed_at, is_late, rating, rating_comment, rated_at)
  on public.requests to authenticated;

revoke all on public.staff_profiles from anon;
revoke insert, update, delete on public.staff_profiles from authenticated;
revoke all on public.lost_items from anon;
revoke all on public.service_categories, public.services, public.offers from anon;
grant select on public.service_categories, public.services, public.offers to anon;

-- ---------- guest RPCs (anonymous, token based) ----------
create or replace function public.guest_submit_request(p_token text, p_service_id int, p_room text, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; r public.requests; room text := upper(btrim(coalesce(p_room,'')));
begin
  if p_token is null or length(p_token) < 16 then raise exception 'Invalid guest session'; end if;
  if room !~ '^[A-Z0-9-]{1,8}$' then raise exception 'Please enter a valid room number'; end if;
  select sv.*, c.name_en as cat into s from public.services sv join public.service_categories c on c.id = sv.category_id
    where sv.id = p_service_id and sv.active;
  if not found then raise exception 'Service not available'; end if;
  if (select count(*) from public.requests where guest_token = p_token and status <> 'Completed') >= 10 then
    raise exception 'You already have 10 open requests. Please wait for them to be completed.';
  end if;
  insert into public.requests (service_id, service_name, category_name, room_no, notes, guest_token, target_minutes, due_at)
  values (s.id, s.name_en, s.cat, room, nullif(left(btrim(coalesce(p_notes,'')),300),''), p_token, s.target_minutes,
          now() + make_interval(mins => s.target_minutes))
  returning * into r;
  return jsonb_build_object('id', r.id, 'request_no', r.request_no, 'status', r.status, 'service_name', r.service_name,
                            'room_no', r.room_no, 'target_minutes', r.target_minutes, 'created_at', r.created_at);
end $$;

create or replace function public.guest_my_requests(p_token text)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'request_no', request_no, 'service_name', service_name, 'service_id', service_id,
      'room_no', room_no, 'status', status, 'created_at', created_at, 'due_at', due_at,
      'started_at', started_at, 'completed_at', completed_at, 'rating', rating) order by created_at desc), '[]'::jsonb)
  from public.requests where p_token is not null and length(p_token) >= 16 and guest_token = p_token;
$$;

create or replace function public.guest_rate_request(p_token text, p_request_id uuid, p_rating int, p_comment text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Rating must be 1 to 5'; end if;
  update public.requests
     set rating = p_rating, rating_comment = nullif(left(btrim(coalesce(p_comment,'')),300),''), rated_at = now()
   where id = p_request_id and guest_token = p_token and status = 'Completed' and rating is null;
  if not found then raise exception 'This request cannot be rated (not completed, already rated, or not yours)'; end if;
end $$;

-- ---------- staff RPCs ----------
create or replace function public.staff_start_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.requests
     set status = 'In Progress', started_at = now(),
         assigned_to = coalesce(assigned_to, auth.uid()), assigned_at = coalesce(assigned_at, now())
   where id = p_id and status = 'Open';
  if not found then raise exception 'Request is not Open'; end if;
end $$;

create or replace function public.staff_complete_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.requests
     set status = 'Completed', completed_at = now(), is_late = (now() > due_at)
   where id = p_id and status = 'In Progress';
  if not found then raise exception 'Request is not In Progress'; end if;
end $$;

create or replace function public.staff_assign_request(p_id uuid, p_staff uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_role(array['manager','supervisor']) then raise exception 'Only supervisors can assign'; end if;
  if not exists (select 1 from public.staff_profiles where id = p_staff and active) then raise exception 'Unknown staff member'; end if;
  update public.requests set assigned_to = p_staff, assigned_at = now() where id = p_id and status <> 'Completed';
  if not found then raise exception 'Request not found or already completed'; end if;
end $$;

create or replace function public.manager_daily_report(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare out jsonb;
begin
  if not public.has_role(array['manager']) then raise exception 'Only the front office manager can view reports'; end if;
  with d as (
    select * from public.requests where (created_at at time zone 'Asia/Kolkata')::date = p_date
  )
  select jsonb_build_object(
    'date', p_date,
    'total', (select count(*) from d),
    'open', (select count(*) from d where status = 'Open'),
    'in_progress', (select count(*) from d where status = 'In Progress'),
    'completed', (select count(*) from d where status = 'Completed'),
    'late_completions', (select count(*) from d where status = 'Completed' and is_late),
    'avg_response_minutes', (select round((avg(extract(epoch from (started_at - created_at))) / 60)::numeric, 1) from d where started_at is not null),
    'avg_resolution_minutes', (select round((avg(extract(epoch from (completed_at - created_at))) / 60)::numeric, 1) from d where completed_at is not null),
    'avg_rating', (select round(avg(rating)::numeric, 2) from d where rating is not null),
    'by_category', coalesce((
        select jsonb_agg(jsonb_build_object('category', category_name, 'requests', n, 'rated', rated, 'avg_rating', avg_rating) order by category_name)
        from (select category_name, count(*) n, count(rating) rated, round(avg(rating)::numeric, 2) avg_rating from d group by category_name) x
    ), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- ---------- function privileges ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.guest_submit_request(text,int,text,text) to anon, authenticated;
grant execute on function public.guest_my_requests(text)                  to anon, authenticated;
grant execute on function public.guest_rate_request(text,uuid,int,text)   to anon, authenticated;
grant execute on function public.staff_start_request(uuid)                to authenticated;
grant execute on function public.staff_complete_request(uuid)             to authenticated;
grant execute on function public.staff_assign_request(uuid,uuid)          to authenticated;
grant execute on function public.manager_daily_report(date)               to authenticated;
-- is_staff / has_role are used inside RLS policies, which run as the calling role
grant execute on function public.is_staff()            to anon, authenticated;
grant execute on function public.has_role(text[])      to anon, authenticated;

-- ---------- seed: service catalogue (22 services, 5 categories) ----------
insert into public.service_categories (name_en, name_hi, sort_order) values
 ('Housekeeping','हाउसकीपिंग',1),
 ('In-Room Dining','इन-रूम डाइनिंग',2),
 ('Maintenance','रखरखाव',3),
 ('Front Desk','फ्रंट डेस्क',4),
 ('Laundry','लॉन्ड्री',5);

insert into public.services (category_id, name_en, name_hi, target_minutes) values
 (1,'Room cleaning','कमरे की सफाई',30),
 (1,'Extra towels','अतिरिक्त तौलिये',15),
 (1,'Extra pillows or blankets','अतिरिक्त तकिए या कंबल',15),
 (1,'Bed linen change','बिस्तर की चादर बदलना',20),
 (1,'Toiletries refill','टॉयलेटरीज़ दोबारा भरना',15),
 (2,'Breakfast order','नाश्ते का ऑर्डर',30),
 (2,'Lunch or dinner order','दोपहर या रात के खाने का ऑर्डर',45),
 (2,'Drinking water bottles','पीने के पानी की बोतलें',10),
 (2,'Tea or coffee set','चाय या कॉफी सेट',15),
 (2,'Extra cutlery and plates','अतिरिक्त कटलरी और प्लेटें',15),
 (3,'Air conditioner not working','एसी काम नहीं कर रहा',30),
 (3,'TV or remote issue','टीवी या रिमोट की समस्या',30),
 (3,'Plumbing or water leak','प्लंबिंग या पानी का रिसाव',30),
 (3,'Light or electrical fault','बिजली या लाइट की खराबी',30),
 (3,'Wi-Fi issue','वाई-फाई की समस्या',20),
 (4,'Wake-up call','वेक-अप कॉल',10),
 (4,'Taxi or cab booking','टैक्सी या कैब बुकिंग',30),
 (4,'Late checkout request','देर से चेक-आउट का अनुरोध',30),
 (4,'Luggage assistance','सामान में सहायता',15),
 (5,'Laundry pickup','लॉन्ड्री पिकअप',60),
 (5,'Ironing','कपड़ों की इस्त्री',45),
 (5,'Dry cleaning','ड्राई क्लीनिंग',120);

insert into public.offers (title, description, valid_from, valid_to) values
 ('Sunday Brunch Buffet','Unlimited brunch at the rooftop restaurant, 11 am to 3 pm. Ask the front desk to reserve a table.', current_date - 1, current_date + 60),
 ('Spa Evening Special','20 percent off all spa treatments after 5 pm. Book through reception.', current_date - 1, current_date + 30),
 ('Welcome Drink Week (ended)','A complimentary welcome drink for new arrivals.', current_date - 40, current_date - 10);


-- =====================================================================
-- Migration 2: aligned with "P02 User Stories Explained" brief
-- (run after everything above)
-- =====================================================================
alter table public.requests add column started_by uuid references public.staff_profiles(id) on delete set null;
alter table public.requests add column completed_by uuid references public.staff_profiles(id) on delete set null;
alter table public.staff_profiles add column department text;
grant select (started_by, completed_by) on public.requests to authenticated;

-- Request IDs look like R-0001
alter sequence public.request_no_seq restart with 1;
alter table public.requests alter column request_no
  set default ('R-' || lpad(nextval('public.request_no_seq')::text, 4, '0'));

-- Catalogue: 5 categories, 22 services
update public.service_categories set name_en='Food and Beverage', name_hi='खाना और पेय' where id=2;
update public.service_categories set name_en='Front Office',      name_hi='फ्रंट ऑफिस'   where id=4;
update public.services set name_en='Fresh towels',  name_hi='ताज़े तौलिये'      where id=2;
update public.services set name_en='Extra pillow',  name_hi='अतिरिक्त तकिया'    where id=3;
update public.services set category_id=1, name_en='Extra blanket', name_hi='अतिरिक्त कंबल', target_minutes=15 where id=10;
update public.services set name_en='Tea tray',      name_hi='चाय की ट्रे'        where id=9;
update public.services set name_en='Taxi booking',  name_hi='टैक्सी बुकिंग'      where id=17;
update public.services set target_minutes=5 where id=16; -- wake-up call

-- Staff departments
update public.staff_profiles set department='Front Office' where role='manager';
update public.staff_profiles set full_name='Padmavathi Naidu',   department='Housekeeping' where role='supervisor';
update public.staff_profiles set full_name='Ravi Teja', department='Maintenance'  where id=(select id from auth.users where email='staff1@hotel.demo');
update public.staff_profiles set full_name='Sravani Devi',    department='Housekeeping' where id=(select id from auth.users where email='staff2@hotel.demo');

-- US02: a double tap on Send returns the same request instead of creating a duplicate
create or replace function public.guest_submit_request(p_token text, p_service_id int, p_room text, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; r public.requests; room text := upper(btrim(coalesce(p_room,'')));
begin
  if p_token is null or length(p_token) < 16 then raise exception 'Invalid guest session'; end if;
  if room !~ '^[A-Z0-9-]{1,8}$' then raise exception 'Please enter a valid room number'; end if;
  select sv.*, c.name_en as cat into s from public.services sv join public.service_categories c on c.id = sv.category_id
    where sv.id = p_service_id and sv.active;
  if not found then raise exception 'Service not available'; end if;
  select * into r from public.requests
   where guest_token = p_token and service_id = s.id and room_no = room and status = 'Open'
     and created_at > now() - interval '2 minutes' order by created_at desc limit 1;
  if found then
    return jsonb_build_object('id', r.id, 'request_no', r.request_no, 'status', r.status, 'service_name', r.service_name,
                              'room_no', r.room_no, 'target_minutes', r.target_minutes, 'created_at', r.created_at, 'duplicate', true);
  end if;
  if (select count(*) from public.requests where guest_token = p_token and status <> 'Completed') >= 10 then
    raise exception 'You already have 10 open requests. Please wait for them to be completed.';
  end if;
  insert into public.requests (service_id, service_name, category_name, room_no, notes, guest_token, target_minutes, due_at)
  values (s.id, s.name_en, s.cat, room, nullif(left(btrim(coalesce(p_notes,'')),300),''), p_token, s.target_minutes,
          now() + make_interval(mins => s.target_minutes))
  returning * into r;
  return jsonb_build_object('id', r.id, 'request_no', r.request_no, 'status', r.status, 'service_name', r.service_name,
                            'room_no', r.room_no, 'target_minutes', r.target_minutes, 'created_at', r.created_at, 'duplicate', false);
end $$;

-- US04 + US07: record who did it; staff cannot start or complete someone else's request
create or replace function public.staff_start_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.requests
     set status = 'In Progress', started_at = now(), started_by = auth.uid(),
         assigned_to = coalesce(assigned_to, auth.uid()), assigned_at = coalesce(assigned_at, now())
   where id = p_id and status = 'Open'
     and (assigned_to is null or assigned_to = auth.uid() or public.has_role(array['manager','supervisor']));
  if not found then raise exception 'Request is not Open, or it is assigned to someone else'; end if;
end $$;

create or replace function public.staff_complete_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_staff() then raise exception 'Not allowed'; end if;
  update public.requests
     set status = 'Completed', completed_at = now(), completed_by = auth.uid(), is_late = (now() > due_at)
   where id = p_id and status = 'In Progress'
     and (assigned_to = auth.uid() or public.has_role(array['manager','supervisor']));
  if not found then raise exception 'Request is not In Progress, or it is assigned to someone else'; end if;
end $$;

-- US10: report now includes the overdue count and still-open count
create or replace function public.manager_daily_report(p_date date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare out jsonb;
begin
  if not public.has_role(array['manager']) then raise exception 'Only the front office manager can view reports'; end if;
  with d as (
    select * from public.requests where (created_at at time zone 'Asia/Kolkata')::date = p_date
  )
  select jsonb_build_object(
    'date', p_date,
    'total', (select count(*) from d),
    'completed', (select count(*) from d where status = 'Completed'),
    'still_open', (select count(*) from d where status <> 'Completed'),
    'overdue', (select count(*) from d where status <> 'Completed' and due_at < now()),
    'late_completions', (select count(*) from d where status = 'Completed' and is_late),
    'avg_response_minutes', (select round((avg(extract(epoch from (started_at - created_at))) / 60)::numeric, 1) from d where started_at is not null),
    'avg_rating', (select round(avg(rating)::numeric, 2) from d where rating is not null),
    'by_category', coalesce((
        select jsonb_agg(jsonb_build_object('category', category_name, 'requests', n, 'rated', rated, 'avg_rating', avg_rating) order by category_name)
        from (select category_name, count(*) n, count(rating) rated, round(avg(rating)::numeric, 2) avg_rating from d group by category_name) x
    ), '[]'::jsonb)
  ) into out;
  return out;
end $$;

update public.staff_profiles set full_name='Srinivas Reddy' where role='manager';


-- =====================================================================
-- Migration 3: demo-friendly tuning
-- Double-tap window is 10 seconds; limit is 25 open requests per device.
-- (Demo users are created in the Supabase dashboard, see README. No passwords are stored in this repo.)
-- =====================================================================
create or replace function public.guest_submit_request(p_token text, p_service_id int, p_room text, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; r public.requests; room text := upper(btrim(coalesce(p_room,'')));
begin
  if p_token is null or length(p_token) < 16 then raise exception 'Invalid guest session'; end if;
  if room !~ '^[A-Z0-9-]{1,8}$' then raise exception 'Please enter a valid room number'; end if;
  select sv.*, c.name_en as cat into s from public.services sv join public.service_categories c on c.id = sv.category_id
    where sv.id = p_service_id and sv.active;
  if not found then raise exception 'Service not available'; end if;
  select * into r from public.requests
   where guest_token = p_token and service_id = s.id and room_no = room and status = 'Open'
     and created_at > now() - interval '10 seconds' order by created_at desc limit 1;
  if found then
    return jsonb_build_object('id', r.id, 'request_no', r.request_no, 'status', r.status, 'service_name', r.service_name,
                              'room_no', r.room_no, 'target_minutes', r.target_minutes, 'created_at', r.created_at, 'duplicate', true);
  end if;
  if (select count(*) from public.requests where guest_token = p_token and status <> 'Completed') >= 25 then
    raise exception 'Too many open requests. Please wait for some to be completed.';
  end if;
  insert into public.requests (service_id, service_name, category_name, room_no, notes, guest_token, target_minutes, due_at)
  values (s.id, s.name_en, s.cat, room, nullif(left(btrim(coalesce(p_notes,'')),300),''), p_token, s.target_minutes,
          now() + make_interval(mins => s.target_minutes))
  returning * into r;
  return jsonb_build_object('id', r.id, 'request_no', r.request_no, 'status', r.status, 'service_name', r.service_name,
                            'room_no', r.room_no, 'target_minutes', r.target_minutes, 'created_at', r.created_at, 'duplicate', false);
end $$;


-- ===== Migration 4: guest can correct the room on a still-Open request =====
create or replace function public.guest_change_request_room(p_token text, p_request_id uuid, p_room text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare room text := upper(btrim(coalesce(p_room,'')));
begin
  if room !~ '^[A-Z0-9-]{1,8}$' then raise exception 'Please enter a valid room number'; end if;
  update public.requests set room_no = room
   where id = p_request_id and guest_token = p_token and status = 'Open';
  if not found then raise exception 'The room can only be changed while the request is still Open'; end if;
end $$;
revoke all on function public.guest_change_request_room(text, uuid, text) from public;
grant execute on function public.guest_change_request_room(text, uuid, text) to anon, authenticated;
