-- Storage bucket for item photos
-- Run in Supabase SQL editor OR configure via dashboard:
-- Storage → New bucket → name: item-photos, Public: false

insert into storage.buckets (id, name, public)
values ('item-photos', 'item-photos', false)
on conflict do nothing;

-- RLS: users can read/write photos scoped to their household
-- Path convention: households/{household_id}/items/{item_id}.jpg

create policy "item-photos: read own household"
  on storage.objects for select
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = 'households'
    and (storage.foldername(name))[2] = my_household_id()::text
  );

create policy "item-photos: upload own household"
  on storage.objects for insert
  with check (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = 'households'
    and (storage.foldername(name))[2] = my_household_id()::text
  );

create policy "item-photos: delete own household"
  on storage.objects for delete
  using (
    bucket_id = 'item-photos'
    and (storage.foldername(name))[1] = 'households'
    and (storage.foldername(name))[2] = my_household_id()::text
  );
