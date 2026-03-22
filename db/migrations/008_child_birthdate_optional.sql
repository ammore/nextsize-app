-- Remove birth_date requirement — we don't collect this data
ALTER TABLE child ALTER COLUMN birth_date DROP NOT NULL;
