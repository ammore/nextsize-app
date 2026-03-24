-- Migration 009: add gender to item and item_type
-- gender: 'girls' | 'boys' | 'unisex' — nullable (unset = unisex / not filtered)

ALTER TABLE item
  ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('girls', 'boys', 'unisex'));

ALTER TABLE item_type
  ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('girls', 'boys', 'unisex'));
