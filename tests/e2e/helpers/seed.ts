import { createClient } from '@supabase/supabase-js';

const admin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } },
);

export async function seedTestHousehold(userId: string) {
  // Create household
  const { data: household } = await admin
    .from('household')
    .insert({ name: 'Test Household', plan: 'pro' })
    .select()
    .single();

  // Add user as member
  await admin.from('household_member').insert({
    household_id: household.id,
    user_id: userId,
  });

  // Add a child
  const { data: child } = await admin
    .from('child')
    .insert({
      household_id: household.id,
      name: 'Test Child',
      current_clothing_size_id: '20000000-0000-0000-0000-000000000008', // 4T
      current_shoe_size_id: '30000000-0000-0000-0000-000000000006',
      look_ahead_count: 2,
    })
    .select()
    .single();

  // Add a staple (item_type)
  const { data: staple } = await admin
    .from('item_type')
    .insert({
      household_id: household.id,
      label: 'Rain Jacket',
      default_target_qty: 1,
      per_child: false,
      thrift_ok: true,
    })
    .select()
    .single();

  return { household, child, staple };
}

export async function cleanupTestHousehold(householdId: string) {
  await admin.from('tester_feedback').delete().eq('household_id', householdId);
  await admin.from('item').delete().eq('household_id', householdId);
  await admin.from('item_type').delete().eq('household_id', householdId);
  await admin.from('child').delete().eq('household_id', householdId);
  await admin.from('household_member').delete().eq('household_id', householdId);
  await admin.from('household').delete().eq('id', householdId);
}
