-- Next Size schema
-- Run this in the Supabase SQL editor before seed.sql

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ─── ITEM_GROUP ───────────────────────────────────────────────────────────────
create table item_group (
  id    uuid primary key default gen_random_uuid(),
  label text not null unique  -- 'clothing' | 'shoe'
);

-- ─── CATEGORY ─────────────────────────────────────────────────────────────────
create table category (
  id            uuid primary key default gen_random_uuid(),
  label         text not null,
  item_group_id uuid not null references item_group(id)
);

-- ─── SIZE ─────────────────────────────────────────────────────────────────────
create table size (
  id            uuid primary key default gen_random_uuid(),
  label         text not null,
  unit          text not null,
  item_group_id uuid not null references item_group(id),
  sort_order    int  not null,
  size_us       text,  -- shoes only
  size_eu       text,  -- shoes only
  size_uk       text   -- shoes only
);

-- ─── HOUSEHOLD ────────────────────────────────────────────────────────────────
create table household (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz not null default now()
);

-- ─── HOUSEHOLD_MEMBER ─────────────────────────────────────────────────────────
create table household_member (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references household(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  joined_at    timestamptz not null default now(),
  unique(household_id, user_id)
);

-- ─── HOUSEHOLD_INVITE ─────────────────────────────────────────────────────────
create table household_invite (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references household(id) on delete cascade,
  invited_by   uuid not null references auth.users(id),
  token        text not null unique,
  expires_at   timestamptz not null,
  accepted_at  timestamptz
);

-- ─── USER PROFILE ─────────────────────────────────────────────────────────────
-- Mirrors auth.users with display info. Created via trigger on sign-up.
create table user_profile (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  display_name text not null default '',
  avatar_url   text not null default '',
  created_at   timestamptz not null default now()
);

-- ─── CHILD ────────────────────────────────────────────────────────────────────
create table child (
  id                       uuid primary key default gen_random_uuid(),
  household_id             uuid not null references household(id) on delete cascade,
  name                     text not null,
  birth_date               date not null,
  current_clothing_size_id uuid references size(id),
  current_shoe_size_id     uuid references size(id),
  look_ahead_count         int  not null default 3
);

-- ─── BRAND ────────────────────────────────────────────────────────────────────
create table brand (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid references household(id) on delete cascade,  -- null = system default
  label        text not null,
  user_created boolean not null default false
);

-- ─── SOURCE ───────────────────────────────────────────────────────────────────
create table source (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid references household(id) on delete cascade,  -- null = system default
  label        text not null,
  user_created boolean not null default false
);

-- ─── ITEM_TYPE ────────────────────────────────────────────────────────────────
create table item_type (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid references household(id) on delete cascade,  -- null = system default
  category_id        uuid not null references category(id),
  label              text not null,
  default_target_qty int  not null default 1,
  per_child          boolean not null default true,
  thrift_ok          boolean not null default true
);

-- ─── ITEM_TYPE_SIZE_TARGET ────────────────────────────────────────────────────
-- Per-size target qty overrides for a staple
create table item_type_size_target (
  id           uuid primary key default gen_random_uuid(),
  item_type_id uuid not null references item_type(id) on delete cascade,
  size_id      uuid not null references size(id),
  target_qty   int  not null,
  unique(item_type_id, size_id)
);

-- ─── ITEM ─────────────────────────────────────────────────────────────────────
create table item (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references household(id) on delete cascade,
  item_type_id uuid not null references item_type(id),
  size_id      uuid not null references size(id),
  child_id     uuid references child(id),
  brand_id     uuid not null references brand(id),
  source_id    uuid not null references source(id),
  condition    text not null check (condition in ('new','like_new','good','fair','poor')),
  photo_url    text,
  notes        text,
  created_at   timestamptz not null default now()
);

-- ─── TRIGGERS ─────────────────────────────────────────────────────────────────
-- Auto-create user_profile on sign-up
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into user_profile (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ─── RLS ──────────────────────────────────────────────────────────────────────
alter table household          enable row level security;
alter table household_member   enable row level security;
alter table household_invite   enable row level security;
alter table user_profile       enable row level security;
alter table child              enable row level security;
alter table brand              enable row level security;
alter table source             enable row level security;
alter table item_type          enable row level security;
alter table item_type_size_target enable row level security;
alter table item               enable row level security;

-- Helper: get current user's household_id
create or replace function my_household_id()
returns uuid language sql security definer stable as $$
  select household_id from household_member where user_id = auth.uid() limit 1;
$$;

-- HOUSEHOLD: members can see their household
create policy "household: members read"
  on household for select
  using (id = my_household_id());

create policy "household: members update"
  on household for update
  using (id = my_household_id());

-- HOUSEHOLD_MEMBER: members can see their household's members
create policy "household_member: read"
  on household_member for select
  using (household_id = my_household_id());

create policy "household_member: insert own"
  on household_member for insert
  with check (user_id = auth.uid());

-- HOUSEHOLD_INVITE: members can create and read invites for their household
create policy "household_invite: read"
  on household_invite for select
  using (household_id = my_household_id());

create policy "household_invite: insert"
  on household_invite for insert
  with check (household_id = my_household_id());

create policy "household_invite: update"
  on household_invite for update
  using (household_id = my_household_id());

-- USER_PROFILE: users can read/update their own profile
create policy "user_profile: read own"
  on user_profile for select
  using (id = auth.uid());

create policy "user_profile: update own"
  on user_profile for update
  using (id = auth.uid());

-- CHILD: scoped to household
create policy "child: household access"
  on child for all
  using (household_id = my_household_id())
  with check (household_id = my_household_id());

-- BRAND: system brands (household_id null) visible to all; household brands scoped
create policy "brand: read"
  on brand for select
  using (household_id is null or household_id = my_household_id());

create policy "brand: write"
  on brand for insert
  with check (household_id = my_household_id());

create policy "brand: update"
  on brand for update
  using (household_id = my_household_id());

create policy "brand: delete"
  on brand for delete
  using (household_id = my_household_id());

-- SOURCE: same pattern as brand
create policy "source: read"
  on source for select
  using (household_id is null or household_id = my_household_id());

create policy "source: write"
  on source for insert
  with check (household_id = my_household_id());

create policy "source: update"
  on source for update
  using (household_id = my_household_id());

create policy "source: delete"
  on source for delete
  using (household_id = my_household_id());

-- ITEM_TYPE: system item types (null household) + household staples
create policy "item_type: read"
  on item_type for select
  using (household_id is null or household_id = my_household_id());

create policy "item_type: write"
  on item_type for insert
  with check (household_id = my_household_id());

create policy "item_type: update"
  on item_type for update
  using (household_id = my_household_id());

create policy "item_type: delete"
  on item_type for delete
  using (household_id = my_household_id());

-- ITEM_TYPE_SIZE_TARGET: accessible if the item_type is accessible
create policy "item_type_size_target: read"
  on item_type_size_target for select
  using (
    item_type_id in (
      select id from item_type
      where household_id is null or household_id = my_household_id()
    )
  );

create policy "item_type_size_target: write"
  on item_type_size_target for all
  using (
    item_type_id in (
      select id from item_type where household_id = my_household_id()
    )
  )
  with check (
    item_type_id in (
      select id from item_type where household_id = my_household_id()
    )
  );

-- ITEM: scoped to household
create policy "item: household access"
  on item for all
  using (household_id = my_household_id())
  with check (household_id = my_household_id());
