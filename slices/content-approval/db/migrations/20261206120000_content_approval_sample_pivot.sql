-- Dialogues and Listening Clips are gone (ADR 0019), so they are no longer sampled; the clip cursor goes with them.
-- Runs with search_path content_approval.

DELETE FROM sample WHERE kind IN ('dialogue', 'listening-clip');
DELETE FROM kind_state WHERE kind IN ('dialogue', 'listening-clip');

ALTER TABLE sample DROP CONSTRAINT sample_kind_check;
ALTER TABLE sample ADD CONSTRAINT sample_kind_check CHECK (kind IN ('example', 'japanese-explanation', 'grammar-fields', 'reading-passage', 'practice-text'));

ALTER TABLE kind_state DROP CONSTRAINT kind_state_kind_check;
ALTER TABLE kind_state ADD CONSTRAINT kind_state_kind_check CHECK (kind IN ('example', 'japanese-explanation', 'grammar-fields', 'reading-passage', 'practice-text'));

ALTER TABLE kind_state DROP COLUMN cursor;
