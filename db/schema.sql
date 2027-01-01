-- Next Size — Plain PostgreSQL Schema & Seed Data (Neon / Self-Hosted Postgres + Better Auth)
-- Idempotent: safe to re-run.

create extension if not exists "pgcrypto";

-- ── Better Auth Core Tables ───────────────────────────────────────────────────

create table if not exists public."user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists public."session" (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references public."user"(id) on delete cascade
);

create table if not exists public."account" (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references public."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create table if not exists public."verification" (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

create index if not exists idx_session_user_id on public."session"("userId");
create index if not exists idx_account_user_id on public."account"("userId");

-- ── Reference / Lookup Tables ─────────────────────────────────────────────────

create table if not exists public.item_group (
  id    uuid primary key default gen_random_uuid(),
  label text not null unique
);

create table if not exists public.category (
  id            uuid primary key default gen_random_uuid(),
  label         text not null,
  item_group_id uuid not null references public.item_group(id)
);

create table if not exists public.size (
  id            uuid primary key default gen_random_uuid(),
  label         text not null,
  unit          text not null,
  item_group_id uuid not null references public.item_group(id),
  sort_order    int  not null,
  size_us       text,
  size_eu       text,
  size_uk       text
);

-- ── Household & User Tables ───────────────────────────────────────────────────

create table if not exists public.household (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  plan       text not null default 'pro' check (plan in ('free', 'pro')),
  created_at timestamptz not null default now()
);

create table if not exists public.household_member (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.household(id) on delete cascade,
  user_id      text not null references public."user"(id) on delete cascade,
  joined_at    timestamptz not null default now(),
  unique(household_id, user_id)
);

create table if not exists public.household_invite (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.household(id) on delete cascade,
  invited_by   text not null references public."user"(id) on delete cascade,
  token        text not null unique,
  expires_at   timestamptz not null,
  accepted_at  timestamptz
);

create table if not exists public.user_profile (
  id           text primary key references public."user"(id) on delete cascade,
  email        text not null,
  display_name text not null default '',
  avatar_url   text not null default '',
  created_at   timestamptz not null default now()
);

-- ── Wardrobe Tables ───────────────────────────────────────────────────────────

create table if not exists public.child (
  id                       uuid primary key default gen_random_uuid(),
  household_id             uuid not null references public.household(id) on delete cascade,
  name                     text not null,
  birth_date               date,
  current_clothing_size_id uuid references public.size(id),
  current_shoe_size_id     uuid references public.size(id),
  look_ahead_count         int  not null default 3
);

create table if not exists public.brand (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid references public.household(id) on delete cascade,
  label        text not null,
  user_created boolean not null default false
);

create table if not exists public.source (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid references public.household(id) on delete cascade,
  label        text not null,
  user_created boolean not null default false
);

create table if not exists public.item_type (
  id                 uuid primary key default gen_random_uuid(),
  household_id       uuid references public.household(id) on delete cascade,
  category_id        uuid not null default '10000000-0000-0000-0000-000000000001' references public.category(id),
  label              text not null,
  default_target_qty int  not null default 1,
  per_child          boolean not null default true,
  thrift_ok          boolean not null default true,
  gender             text check (gender in ('girls', 'boys', 'unisex'))
);

create table if not exists public.item_type_size_target (
  id           uuid primary key default gen_random_uuid(),
  item_type_id uuid not null references public.item_type(id) on delete cascade,
  size_id      uuid not null references public.size(id),
  target_qty   int  not null,
  unique(item_type_id, size_id)
);

create table if not exists public.item (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.household(id) on delete cascade,
  item_type_id uuid not null references public.item_type(id),
  size_id      uuid not null references public.size(id),
  fit_size_id  uuid references public.size(id),
  child_id     uuid references public.child(id) on delete set null,
  brand_id     uuid not null references public.brand(id),
  source_id    uuid not null references public.source(id),
  condition    text not null check (condition in ('new','like_new','good','fair','poor')),
  gender       text check (gender in ('girls', 'boys', 'unisex')),
  photo_url    text,
  notes        text,
  created_at   timestamptz not null default now()
);

create table if not exists public.tester_feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null references public."user"(id) on delete cascade,
  household_id uuid references public.household(id) on delete set null,
  message      text not null check (char_length(message) between 1 and 5000),
  platform     text check (platform in ('ios', 'android', 'web')),
  app_version  text,
  created_at   timestamptz not null default now()
);

create index if not exists idx_household_member_user on public.household_member(user_id);
create index if not exists idx_child_household on public.child(household_id);
create index if not exists idx_item_household on public.item(household_id, created_at desc);
create index if not exists idx_item_type_household on public.item_type(household_id);
create index if not exists idx_tester_feedback_created on public.tester_feedback(created_at desc);

-- ── Seed Data ─────────────────────────────────────────────────────────────────

insert into public.item_group (id, label) values
  ('00000000-0000-0000-0000-000000000001', 'clothing'),
  ('00000000-0000-0000-0000-000000000002', 'shoe')
on conflict do nothing;

insert into public.category (id, label, item_group_id) values
  ('10000000-0000-0000-0000-000000000001', 'outerwear', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'layers',    '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000003', 'tops',      '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000004', 'bottoms',   '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000005', 'swim',      '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000006', 'footwear',  '00000000-0000-0000-0000-000000000002')
on conflict do nothing;

insert into public.size (id, label, unit, item_group_id, sort_order) values
  ('20000000-0000-0000-0000-000000000100', 'Preemie', 'months', '00000000-0000-0000-0000-000000000001',  1),
  ('20000000-0000-0000-0000-000000000101', 'Newborn', 'months', '00000000-0000-0000-0000-000000000001',  2),
  ('20000000-0000-0000-0000-000000000001', '0-3m',    'months', '00000000-0000-0000-0000-000000000001',  3),
  ('20000000-0000-0000-0000-000000000002', '3-6m',    'months', '00000000-0000-0000-0000-000000000001',  4),
  ('20000000-0000-0000-0000-000000000102', '6-9m',    'months', '00000000-0000-0000-0000-000000000001',  5),
  ('20000000-0000-0000-0000-000000000003', '6-12m',   'months', '00000000-0000-0000-0000-000000000001',  6),
  ('20000000-0000-0000-0000-000000000004', '12-18m',  'months', '00000000-0000-0000-0000-000000000001',  7),
  ('20000000-0000-0000-0000-000000000005', '18-24m',  'months', '00000000-0000-0000-0000-000000000001',  8),
  ('20000000-0000-0000-0000-000000000006', '2T',      'T',      '00000000-0000-0000-0000-000000000001',  9),
  ('20000000-0000-0000-0000-000000000007', '3T',      'T',      '00000000-0000-0000-0000-000000000001', 10),
  ('20000000-0000-0000-0000-000000000008', '4T',      'T',      '00000000-0000-0000-0000-000000000001', 11),
  ('20000000-0000-0000-0000-000000000009', '5T',      'T',      '00000000-0000-0000-0000-000000000001', 12),
  ('20000000-0000-0000-0000-000000000010', '6',       'kids',   '00000000-0000-0000-0000-000000000001', 13),
  ('20000000-0000-0000-0000-000000000011', '7',       'kids',   '00000000-0000-0000-0000-000000000001', 14),
  ('20000000-0000-0000-0000-000000000012', '8',       'kids',   '00000000-0000-0000-0000-000000000001', 15),
  ('20000000-0000-0000-0000-000000000013', '10',      'kids',   '00000000-0000-0000-0000-000000000001', 16),
  ('20000000-0000-0000-0000-000000000014', '12',      'kids',   '00000000-0000-0000-0000-000000000001', 17),
  ('20000000-0000-0000-0000-000000000103', '14',      'kids',   '00000000-0000-0000-0000-000000000001', 18),
  ('20000000-0000-0000-0000-000000000104', '16',      'kids',   '00000000-0000-0000-0000-000000000001', 19),
  ('20000000-0000-0000-0000-000000000105', '18',      'kids',   '00000000-0000-0000-0000-000000000001', 20)
on conflict do nothing;

insert into public.size (id, label, unit, item_group_id, sort_order, size_us, size_eu, size_uk) values
  ('30000000-0000-0000-0000-000000000001', '1',    'US', '00000000-0000-0000-0000-000000000002',  1, '1',    '16', '0.5'),
  ('30000000-0000-0000-0000-000000000002', '2',    'US', '00000000-0000-0000-0000-000000000002',  2, '2',    '17', '1'),
  ('30000000-0000-0000-0000-000000000003', '3',    'US', '00000000-0000-0000-0000-000000000002',  3, '3',    '18', '2'),
  ('30000000-0000-0000-0000-000000000004', '4',    'US', '00000000-0000-0000-0000-000000000002',  4, '4',    '19', '3'),
  ('30000000-0000-0000-0000-000000000005', '5',    'US', '00000000-0000-0000-0000-000000000002',  5, '5',    '21', '4'),
  ('30000000-0000-0000-0000-000000000006', '6',    'US', '00000000-0000-0000-0000-000000000002',  6, '6',    '22', '5'),
  ('30000000-0000-0000-0000-000000000007', '7',    'US', '00000000-0000-0000-0000-000000000002',  7, '7',    '23', '6'),
  ('30000000-0000-0000-0000-000000000008', '8',    'US', '00000000-0000-0000-0000-000000000002',  8, '8',    '25', '7'),
  ('30000000-0000-0000-0000-000000000009', '9',    'US', '00000000-0000-0000-0000-000000000002',  9, '9',    '26', '8'),
  ('30000000-0000-0000-0000-000000000010', '10',   'US', '00000000-0000-0000-0000-000000000002', 10, '10',   '27', '9'),
  ('30000000-0000-0000-0000-000000000011', '11',   'US', '00000000-0000-0000-0000-000000000002', 11, '11',   '28', '10'),
  ('30000000-0000-0000-0000-000000000012', '12',   'US', '00000000-0000-0000-0000-000000000002', 12, '12',   '30', '11'),
  ('30000000-0000-0000-0000-000000000013', '12.5', 'US', '00000000-0000-0000-0000-000000000002', 13, '12.5', '30', '11.5'),
  ('30000000-0000-0000-0000-000000000014', '13',   'US', '00000000-0000-0000-0000-000000000002', 14, '13',   '31', '12'),
  ('30000000-0000-0000-0000-000000000015', '13.5', 'US', '00000000-0000-0000-0000-000000000002', 15, '13.5', '31', '12.5'),
  ('30000000-0000-0000-0000-000000000016', '1Y',   'US', '00000000-0000-0000-0000-000000000002', 16, '1Y',   '32', '13'),
  ('30000000-0000-0000-0000-000000000017', '2Y',   'US', '00000000-0000-0000-0000-000000000002', 17, '2Y',   '33', '1'),
  ('30000000-0000-0000-0000-000000000018', '3Y',   'US', '00000000-0000-0000-0000-000000000002', 18, '3Y',   '35', '2'),
  ('30000000-0000-0000-0000-000000000019', '4Y',   'US', '00000000-0000-0000-0000-000000000002', 19, '4Y',   '36', '3')
on conflict do nothing;

insert into public.brand (id, household_id, label, user_created) values
  ('40000000-0000-0000-0000-000000000001', null, 'Patagonia',     false),
  ('40000000-0000-0000-0000-000000000002', null, 'Burton',        false),
  ('40000000-0000-0000-0000-000000000003', null, 'Roxy',          false),
  ('40000000-0000-0000-0000-000000000004', null, 'Bogs',          false),
  ('40000000-0000-0000-0000-000000000005', null, 'Birkenstock',   false),
  ('40000000-0000-0000-0000-000000000006', null, 'Keen',          false),
  ('40000000-0000-0000-0000-000000000007', null, 'Merrell',       false),
  ('40000000-0000-0000-0000-000000000008', null, 'See Kai Run',   false),
  ('40000000-0000-0000-0000-000000000009', null, 'Crocs',         false),
  ('40000000-0000-0000-0000-000000000010', null, 'Other',         false)
on conflict do nothing;

insert into public.source (id, household_id, label, user_created) values
  ('50000000-0000-0000-0000-000000000001', null, 'Bought New',     false),
  ('50000000-0000-0000-0000-000000000002', null, 'Thrifted',       false),
  ('50000000-0000-0000-0000-000000000003', null, 'Poshmark',       false),
  ('50000000-0000-0000-0000-000000000004', null, 'eBay',           false),
  ('50000000-0000-0000-0000-000000000005', null, 'FB Marketplace', false),
  ('50000000-0000-0000-0000-000000000006', null, 'Hand-me-down',   false),
  ('50000000-0000-0000-0000-000000000007', null, 'Gift',           false)
on conflict do nothing;

insert into public.item_type (id, household_id, category_id, label, default_target_qty, per_child, thrift_ok) values
  ('60000000-0000-0000-0000-000000000001', null, '10000000-0000-0000-0000-000000000001', 'Outerwear Jacket',           1, false, true),
  ('60000000-0000-0000-0000-000000000002', null, '10000000-0000-0000-0000-000000000001', 'Patagonia Down Jacket',      1, false, true),
  ('60000000-0000-0000-0000-000000000003', null, '10000000-0000-0000-0000-000000000001', 'Patagonia Down Snowsuit',    1, false, true),
  ('60000000-0000-0000-0000-000000000004', null, '10000000-0000-0000-0000-000000000001', 'Roxy Snowsuit',              1, false, true),
  ('60000000-0000-0000-0000-000000000005', null, '10000000-0000-0000-0000-000000000001', 'Burton Snowsuit',            1, false, true),
  ('60000000-0000-0000-0000-000000000006', null, '10000000-0000-0000-0000-000000000001', 'Patagonia Puffball Jacket',  1, false, true),
  ('60000000-0000-0000-0000-000000000007', null, '10000000-0000-0000-0000-000000000001', 'Rain Jacket',                1, false, true),
  ('60000000-0000-0000-0000-000000000008', null, '10000000-0000-0000-0000-000000000002', 'Sherpa Zip Fleece',          1, false, true),
  ('60000000-0000-0000-0000-000000000009', null, '10000000-0000-0000-0000-000000000002', 'Zip Fleece',                 1, false, true),
  ('60000000-0000-0000-0000-000000000010', null, '10000000-0000-0000-0000-000000000003', 'Long Sleeve Shirt',          5, true,  true),
  ('60000000-0000-0000-0000-000000000011', null, '10000000-0000-0000-0000-000000000003', 'Short Sleeve Shirt',         5, true,  true),
  ('60000000-0000-0000-0000-000000000012', null, '10000000-0000-0000-0000-000000000004', 'Pants / Leggings',           4, true,  true),
  ('60000000-0000-0000-0000-000000000013', null, '10000000-0000-0000-0000-000000000004', 'Insulated Pants',            1, false, true),
  ('60000000-0000-0000-0000-000000000014', null, '10000000-0000-0000-0000-000000000005', 'Swimsuit',                   2, true,  false),
  ('60000000-0000-0000-0000-000000000015', null, '10000000-0000-0000-0000-000000000006', 'Everyday Shoes',             1, false, true),
  ('60000000-0000-0000-0000-000000000016', null, '10000000-0000-0000-0000-000000000006', 'Birkenstock Sandals',        1, false, true),
  ('60000000-0000-0000-0000-000000000017', null, '10000000-0000-0000-0000-000000000006', 'Bogs Boots',                 1, false, true),
  ('60000000-0000-0000-0000-000000000018', null, '10000000-0000-0000-0000-000000000006', 'Hiking Shoes',               1, false, true),
  ('60000000-0000-0000-0000-000000000019', null, '10000000-0000-0000-0000-000000000006', 'Water Shoes — Keen',         1, false, true),
  ('60000000-0000-0000-0000-000000000020', null, '10000000-0000-0000-0000-000000000006', 'Crocs',                      1, false, false),
  ('60000000-0000-0000-0000-000000000021', null, '10000000-0000-0000-0000-000000000006', 'Velcro Sneakers',            1, false, true)
on conflict do nothing;

create or replace function public.seed_household_staples(p_household_id uuid)
returns void language plpgsql as $$
begin
  insert into public.item_type (household_id, category_id, label, default_target_qty, per_child, thrift_ok)
  select
    p_household_id,
    category_id,
    label,
    default_target_qty,
    per_child,
    thrift_ok
  from public.item_type
  where id in (
    '60000000-0000-0000-0000-000000000001',
    '60000000-0000-0000-0000-000000000013',
    '60000000-0000-0000-0000-000000000010',
    '60000000-0000-0000-0000-000000000012',
    '60000000-0000-0000-0000-000000000015'
  );
end;
$$;
