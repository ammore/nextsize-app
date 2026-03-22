-- Add fit_size_id to item for tracking actual fit vs tag size
-- Nullable — only set when the item fits differently than labeled
ALTER TABLE item ADD COLUMN IF NOT EXISTS fit_size_id uuid REFERENCES size(id);
