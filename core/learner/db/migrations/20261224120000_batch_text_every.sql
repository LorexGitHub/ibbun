-- A Batch Text comes every 3 or 5 Learn batches (ADR 0027, #504). Rows from before the preference get the default, 3.

ALTER TABLE preferences ADD COLUMN batch_text_every integer NOT NULL DEFAULT 3 CHECK (batch_text_every IN (3, 5));
