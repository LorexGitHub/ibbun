-- Batch Texts are no longer approved or sampled (ADR 0026). Runs with search_path content_approval.

DELETE FROM sample WHERE kind = 'reading-passage';
DELETE FROM kind_state WHERE kind = 'reading-passage';

ALTER TABLE sample DROP CONSTRAINT sample_kind_check;
ALTER TABLE sample ADD CONSTRAINT sample_kind_check CHECK (kind IN ('example', 'japanese-explanation', 'grammar-fields', 'practice-text'));

ALTER TABLE kind_state DROP CONSTRAINT kind_state_kind_check;
ALTER TABLE kind_state ADD CONSTRAINT kind_state_kind_check CHECK (kind IN ('example', 'japanese-explanation', 'grammar-fields', 'practice-text'));
