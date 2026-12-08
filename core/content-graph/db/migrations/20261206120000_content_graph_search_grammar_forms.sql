-- A Grammar Point is also found by its forms (ADR 0019: the Library searches by pattern, form or meaning).
-- src/read.ts SEARCH_TEXTS is the same rule for the fake. 'formTexts' is no field an override can name.
CREATE OR REPLACE VIEW search_text AS
WITH applied AS (
  SELECT DISTINCT ON (record_id, field) record_id, field, value
  FROM override
  WHERE approval = 'approved' AND NOT retired AND state = 'active'
  ORDER BY record_id, field, id DESC
),
base (study_item_id, record_id, field, value) AS (
  SELECT word_id, id, 'text', to_jsonb(text) FROM word_form WHERE approval = 'approved' AND NOT retired
  UNION ALL
  SELECT word_id, id, 'text', to_jsonb(text) FROM word_reading WHERE approval = 'approved' AND NOT retired
  UNION ALL
  SELECT word_id, id, 'glosses', to_jsonb(glosses) FROM word_sense WHERE approval = 'approved' AND NOT retired
  UNION ALL
  SELECT study_item_id, study_item_id, f.field, f.value
  FROM kanji, LATERAL (VALUES
    ('literal', to_jsonb(literal)), ('meanings', to_jsonb(meanings)),
    ('onReadings', to_jsonb(on_readings)), ('kunReadings', to_jsonb(kun_readings))) f (field, value)
  UNION ALL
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
