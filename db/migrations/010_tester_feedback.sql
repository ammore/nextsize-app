-- Migration 010: tester_feedback table for in-app bug/feedback reports
-- Beta testers submit free-text feedback from Settings → Report a problem.
-- Only the reporter can insert their own row; reads happen via service role
-- (Supabase SQL editor) for triage.

CREATE TABLE IF NOT EXISTS tester_feedback (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  household_id  UUID REFERENCES household (id) ON DELETE SET NULL,
  message       TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 5000),
  platform      TEXT CHECK (platform IN ('ios', 'android', 'web')),
  app_version   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tester_feedback_created_at_idx
  ON tester_feedback (created_at DESC);

ALTER TABLE tester_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tester_feedback_insert_self ON tester_feedback;
CREATE POLICY tester_feedback_insert_self
  ON tester_feedback FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());
