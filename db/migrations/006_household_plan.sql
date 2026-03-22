-- Add plan gating to household for AI features (voice logging, photo matching)
ALTER TABLE household ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'free'
  CHECK (plan IN ('free', 'pro'));
