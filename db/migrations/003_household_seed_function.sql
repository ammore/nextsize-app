-- Function to seed default staples for a new household.
-- Called after a household is created during onboarding.

create or replace function seed_household_staples(p_household_id uuid)
returns void language plpgsql security definer as $$
begin
  -- Copy the 5 default staples from system item_types into the household
  -- (as household-owned copies so the household can customize qty/thrift_ok)
  insert into item_type (household_id, category_id, label, default_target_qty, per_child, thrift_ok)
  select
    p_household_id,
    category_id,
    label,
    default_target_qty,
    per_child,
    thrift_ok
  from item_type
  where id in (
    '60000000-0000-0000-0000-000000000001',  -- Outerwear Jacket
    '60000000-0000-0000-0000-000000000013',  -- Insulated Pants
    '60000000-0000-0000-0000-000000000010',  -- Long Sleeve Shirt
    '60000000-0000-0000-0000-000000000012',  -- Pants / Leggings
    '60000000-0000-0000-0000-000000000015'   -- Everyday Shoes
  );
end;
$$;
