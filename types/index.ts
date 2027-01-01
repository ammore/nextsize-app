export type Condition = 'new' | 'like_new' | 'good' | 'fair' | 'poor';
export type ItemGroup = 'clothing' | 'shoe';
export type Gender = 'girls' | 'boys' | 'unisex';

export interface Household {
  id: string;
  name: string;
  plan: 'free' | 'pro';
  created_at: string;
}

export interface HouseholdMember {
  id: string;
  household_id: string;
  user_id: string;
  joined_at: string;
}

export interface HouseholdInvite {
  id: string;
  household_id: string;
  invited_by: string;
  token: string;
  expires_at: string;
  accepted_at: string | null;
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string;
  created_at: string;
}

export interface Child {
  id: string;
  household_id: string;
  name: string;
  birth_date: string | null;
  current_clothing_size_id: string | null;
  current_shoe_size_id: string | null;
  look_ahead_count: number;
}

export interface Size {
  id: string;
  label: string;
  unit: string;
  item_group_id: string;
  sort_order: number;
  size_us: string | null;
  size_eu: string | null;
  size_uk: string | null;
}

export interface Category {
  id: string;
  label: string;
  item_group_id: string;
}

export interface Brand {
  id: string;
  household_id: string | null;
  label: string;
  user_created: boolean;
}

export interface Source {
  id: string;
  household_id: string | null;
  label: string;
  user_created: boolean;
}

export interface ItemType {
  id: string;
  household_id: string | null;
  category_id: string;
  label: string;
  default_target_qty: number;
  per_child: boolean;
  thrift_ok: boolean;
  gender: Gender | null;
}

export interface ItemTypeSizeTarget {
  id: string;
  item_type_id: string;
  size_id: string;
  target_qty: number;
}

export interface Item {
  id: string;
  household_id: string;
  item_type_id: string;
  size_id: string;
  child_id: string | null;
  brand_id: string;
  source_id: string;
  condition: Condition;
  fit_size_id: string | null;
  photo_url: string | null;
  photo_signed_url?: string | null;
  notes: string | null;
  gender: Gender | null;
  created_at: string;
}

export interface GapRow {
  item_type_id: string;
  item_type_label: string;
  size_id: string;
  size_label: string;
  thrift_ok: boolean;
  per_child: boolean;
  target: number;
  have: number;
  gap: number;
  child_id: string | null;
}
