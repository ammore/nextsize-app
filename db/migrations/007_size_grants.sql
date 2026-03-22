-- size, item_group, and category have no RLS — in some Supabase setups
-- the anon/authenticated roles can't read them. Fix with explicit grants
-- AND enable RLS with an open read policy (belt + suspenders).

grant select on size       to authenticated, anon;
grant select on item_group to authenticated, anon;
grant select on category   to authenticated, anon;

alter table size       enable row level security;
alter table item_group enable row level security;
alter table category   enable row level security;

create policy "size: readable by all"       on size       for select using (true);
create policy "item_group: readable by all" on item_group for select using (true);
create policy "category: readable by all"   on category   for select using (true);
