DROP VIEW search_text;
DROP VIEW record_provenance;

CREATE TEMPORARY TABLE removed (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO removed SELECT id FROM study_item WHERE type IN ('kanji', 'listening_clip');
INSERT INTO removed SELECT id FROM example WHERE study_item_id IN (SELECT id FROM study_item WHERE type <> 'grammar_point');
INSERT INTO removed SELECT id FROM example_answer WHERE example_id IN (SELECT id FROM removed);
INSERT INTO removed SELECT id FROM level_candidate WHERE study_item_id IN (SELECT id FROM study_item WHERE type IN ('kanji', 'listening_clip'));
INSERT INTO removed SELECT id FROM word_contains_kanji;
INSERT INTO removed SELECT id FROM clip_voices_sentence;

ALTER TABLE kanji ADD COLUMN level text CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1'));
UPDATE kanji k SET level = (
  SELECT c.level FROM level_candidate c
  WHERE c.study_item_id = k.study_item_id AND c.approval = 'approved' AND NOT c.retired AND c.kind <> 'derived'
  ORDER BY c.kind = 'editorial' DESC, c.id DESC
  LIMIT 1
);

DROP TABLE word_contains_kanji;
DROP TABLE clip_voices_sentence;
DROP TABLE listening_clip;

DELETE FROM kanji WHERE study_item_id IN (SELECT id FROM study_item WHERE type = 'kanji' AND retired);
ALTER TABLE kanji DROP CONSTRAINT kanji_study_item_id_fkey;
ALTER TABLE kanji RENAME COLUMN study_item_id TO id;
ALTER TABLE kanji
  DROP COLUMN meanings, DROP COLUMN on_readings, DROP COLUMN kun_readings, DROP COLUMN frequency,
  DROP COLUMN stroke_count, DROP COLUMN components, DROP COLUMN strokes, DROP COLUMN known_wrong_meanings;

ALTER TABLE word
  ADD COLUMN approval approval,
  ADD COLUMN retired boolean NOT NULL DEFAULT false,
  ADD COLUMN provenance_id uuid REFERENCES provenance;
UPDATE word w SET approval = s.approval, retired = s.retired, provenance_id = s.provenance_id
FROM study_item s WHERE s.id = w.study_item_id;
ALTER TABLE word ALTER COLUMN approval SET NOT NULL, ALTER COLUMN provenance_id SET NOT NULL;
ALTER TABLE word DROP CONSTRAINT word_study_item_id_fkey;
ALTER TABLE word RENAME COLUMN study_item_id TO id;

ALTER TABLE level_candidate DROP CONSTRAINT level_candidate_study_item_id_fkey;

DELETE FROM example_answer WHERE id IN (SELECT id FROM removed);
DELETE FROM example WHERE id IN (SELECT id FROM removed);
DELETE FROM level_candidate WHERE id IN (SELECT id FROM removed);
DELETE FROM override WHERE record_id IN (SELECT id FROM removed);
DELETE FROM queue_entry WHERE record_id IN (SELECT id FROM removed);
DELETE FROM computed_level WHERE record_id IN (SELECT id FROM removed);
DELETE FROM source_key WHERE dataset = 'kanjivg';
DELETE FROM study_item WHERE type <> 'grammar_point';

ALTER TABLE computed_level DROP CONSTRAINT computed_level_record_table_check;
UPDATE computed_level SET record_table = 'word' WHERE record_id IN (SELECT id FROM word);
ALTER TABLE computed_level ADD CONSTRAINT computed_level_record_table_check
  CHECK (record_table IN ('study_item', 'word', 'sentence', 'reading_passage'));

ALTER TABLE study_item DROP CONSTRAINT study_item_type_check;
ALTER TABLE study_item ADD CONSTRAINT study_item_type_check CHECK (type IN ('grammar_point'));

CREATE VIEW record_provenance AS
  SELECT id AS record_id, provenance_id FROM study_item
  UNION ALL
  SELECT id AS record_id, provenance_id FROM word
  UNION ALL
  SELECT id AS record_id, provenance_id FROM word_form
  UNION ALL
  SELECT id AS record_id, provenance_id FROM word_reading
  UNION ALL
  SELECT id AS record_id, provenance_id FROM word_sense
  UNION ALL
  SELECT id AS record_id, provenance_id FROM japanese_explanation
  UNION ALL
  SELECT id AS record_id, provenance_id FROM sentence
  UNION ALL
  SELECT id AS record_id, provenance_id FROM reading_passage
  UNION ALL
  SELECT id AS record_id, provenance_id FROM example
  UNION ALL
  SELECT id AS record_id, provenance_id FROM example_answer
  UNION ALL
  SELECT id AS record_id, provenance_id FROM sentence_uses_word
  UNION ALL
  SELECT id AS record_id, provenance_id FROM sentence_demonstrates_grammar
  UNION ALL
  SELECT id AS record_id, provenance_id FROM passage_contains_sentence
  UNION ALL
  SELECT id AS record_id, provenance_id FROM grammar_relates_to
  UNION ALL
  SELECT id AS record_id, provenance_id FROM word_superseded_by
  UNION ALL
  SELECT id AS record_id, provenance_id FROM override
  UNION ALL
  SELECT id AS record_id, provenance_id FROM level_candidate
;

CREATE VIEW search_text AS
WITH applied AS (
  SELECT DISTINCT ON (record_id, field) record_id, field, value
  FROM override
  WHERE approval = 'approved' AND NOT retired AND state = 'active'
  ORDER BY record_id, field, id DESC
),
base (study_item_id, record_id, field, value) AS (
  SELECT study_item_id, study_item_id, f.field, f.value
  FROM grammar_point, LATERAL (VALUES
    ('title', to_jsonb(title)), ('meaning', to_jsonb(meaning)),
    ('formTexts', (SELECT coalesce(jsonb_agg(form -> 'text'), '[]'::jsonb) FROM jsonb_array_elements(forms) AS form))) f (field, value)
),
current AS (
  SELECT b.study_item_id, coalesce(a.value, b.value) AS value
  FROM base b LEFT JOIN applied a ON a.record_id = b.record_id AND a.field = b.field
)
SELECT c.study_item_id, t.text
FROM current c
JOIN study_item s ON s.id = c.study_item_id AND s.approval = 'approved' AND NOT s.retired
CROSS JOIN LATERAL jsonb_array_elements_text(
  CASE jsonb_typeof(c.value) WHEN 'array' THEN c.value ELSE jsonb_build_array(c.value) END
) AS t (text);
