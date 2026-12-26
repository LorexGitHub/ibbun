CREATE TABLE import_run (
  id uuid PRIMARY KEY,
  dataset text NOT NULL,
  upstream_version text NOT NULL,
  checksum text NOT NULL,
  status text NOT NULL,
  counts jsonb NOT NULL DEFAULT '{}',
  applied_at timestamptz
);

CREATE TABLE provenance (
  id uuid PRIMARY KEY,
  source jsonb NOT NULL CHECK (source->>'kind' IN ('import', 'derived', 'generated', 'authored', 'fixture')),
  licence text NOT NULL CHECK (licence IN (
    'edrdg', 'cc-by-sa-4.0', 'cc-by-sa-3.0', 'cc-by-2.0-fr', 'cc-by-4.0', 'cc-by',
    'bsd-3-clause', 'voicevox', 'cc0', 'ibbun')),
  author text,
  source_url text,
  inputs jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(inputs) = 'array')
);

CREATE DOMAIN approval AS text CHECK (VALUE IN ('draft', 'approved', 'rejected'));

CREATE TABLE study_item (
  id uuid PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('grammar_point')),
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);

CREATE TABLE kanji (
  id uuid PRIMARY KEY,
  literal text NOT NULL UNIQUE,
  grade integer,
  level text CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1'))
);

CREATE TABLE word (
  id uuid PRIMARY KEY,
  priority_tags jsonb NOT NULL CHECK (jsonb_typeof(priority_tags) = 'array'),
  usually_kana boolean NOT NULL DEFAULT false,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);

CREATE TABLE word_form (
  id uuid PRIMARY KEY,
  word_id uuid NOT NULL REFERENCES word,
  position integer NOT NULL,
  text text NOT NULL,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX word_form_word ON word_form (word_id);

CREATE TABLE word_reading (
  id uuid PRIMARY KEY,
  word_id uuid NOT NULL REFERENCES word,
  position integer NOT NULL,
  text text NOT NULL,
  pitch_accent jsonb CHECK (jsonb_typeof(pitch_accent) = 'array'),
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX word_reading_word ON word_reading (word_id);

CREATE TABLE word_sense (
  id uuid PRIMARY KEY,
  word_id uuid NOT NULL REFERENCES word,
  position integer NOT NULL,
  parts_of_speech jsonb NOT NULL CHECK (jsonb_typeof(parts_of_speech) = 'array'),
  glosses jsonb NOT NULL CHECK (jsonb_typeof(glosses) = 'array'),
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX word_sense_word ON word_sense (word_id);

CREATE TABLE grammar_point (
  study_item_id uuid PRIMARY KEY REFERENCES study_item,
  title text NOT NULL,
  forms jsonb NOT NULL,
  formation jsonb NOT NULL,
  register text NOT NULL CHECK (register IN ('casual', 'neutral', 'polite', 'formal')),
  meaning text NOT NULL,
  notes text,
  matcher_rule jsonb
);

CREATE TABLE japanese_explanation (
  id uuid PRIMARY KEY,
  word_sense_id uuid REFERENCES word_sense,
  grammar_point_id uuid REFERENCES grammar_point,
  text text NOT NULL,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance,
  CHECK ((word_sense_id IS NULL) <> (grammar_point_id IS NULL))
);
CREATE INDEX japanese_explanation_sense ON japanese_explanation (word_sense_id);
CREATE INDEX japanese_explanation_grammar ON japanese_explanation (grammar_point_id);

CREATE TABLE sentence (
  id uuid PRIMARY KEY,
  text text NOT NULL,
  translation_en text,
  tokens jsonb NOT NULL DEFAULT '[]',
  unlevelled_word_count integer NOT NULL DEFAULT 0,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);

CREATE TABLE reading_passage (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  form text NOT NULL CHECK (form IN ('prose', 'dialogue')),
  comprehension_questions jsonb NOT NULL DEFAULT '[]',
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance,
  CHECK (form = 'dialogue' OR comprehension_questions = '[]')
);

CREATE TABLE example (
  id uuid PRIMARY KEY,
  sentence_id uuid NOT NULL REFERENCES sentence,
  study_item_id uuid NOT NULL REFERENCES study_item,
  span_start integer NOT NULL,
  span_end integer NOT NULL CHECK (span_end >= span_start),
  target_sense_id uuid REFERENCES word_sense,
  hint text,
  comprehension_question jsonb,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX example_study_item ON example (study_item_id);

CREATE TABLE example_answer (
  id uuid PRIMARY KEY,
  example_id uuid NOT NULL REFERENCES example,
  kind text NOT NULL CHECK (kind IN ('accepted', 'alternate', 'known_wrong')),
  written text NOT NULL,
  reading text,
  message text,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX example_answer_example ON example_answer (example_id);

CREATE TABLE sentence_uses_word (
  id uuid PRIMARY KEY,
  sentence_id uuid NOT NULL REFERENCES sentence,
  word_id uuid NOT NULL REFERENCES word,
  form_id uuid REFERENCES word_form,
  reading_id uuid REFERENCES word_reading,
  sense_id uuid REFERENCES word_sense,
  span_start integer NOT NULL,
  span_end integer NOT NULL,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX sentence_uses_word_sentence ON sentence_uses_word (sentence_id);
CREATE INDEX sentence_uses_word_word ON sentence_uses_word (word_id);

CREATE TABLE sentence_demonstrates_grammar (
  id uuid PRIMARY KEY,
  sentence_id uuid NOT NULL REFERENCES sentence,
  grammar_point_id uuid NOT NULL REFERENCES grammar_point,
  span_start integer NOT NULL,
  span_end integer NOT NULL,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX sentence_demonstrates_grammar_sentence ON sentence_demonstrates_grammar (sentence_id);
CREATE INDEX sentence_demonstrates_grammar_point ON sentence_demonstrates_grammar (grammar_point_id);

CREATE TABLE passage_contains_sentence (
  id uuid PRIMARY KEY,
  passage_id uuid NOT NULL REFERENCES reading_passage,
  sentence_id uuid NOT NULL REFERENCES sentence,
  position integer NOT NULL,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance,
  speaker text CHECK (speaker IN ('男', '女'))
);
CREATE INDEX passage_contains_sentence_passage ON passage_contains_sentence (passage_id);

CREATE TABLE grammar_relates_to (
  id uuid PRIMARY KEY,
  from_id uuid NOT NULL REFERENCES grammar_point,
  to_id uuid NOT NULL REFERENCES grammar_point,
  kind text NOT NULL CHECK (kind IN ('see_also', 'contrast')),
  comparison text,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX grammar_relates_to_from ON grammar_relates_to (from_id);
CREATE INDEX grammar_relates_to_to ON grammar_relates_to (to_id);

CREATE TABLE word_superseded_by (
  id uuid PRIMARY KEY,
  retired_word_id uuid NOT NULL REFERENCES word,
  word_id uuid NOT NULL REFERENCES word,
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);

CREATE TABLE source_key (
  dataset text NOT NULL,
  upstream_key text NOT NULL,
  record_id uuid NOT NULL,
  PRIMARY KEY (dataset, upstream_key)
);
CREATE INDEX source_key_record ON source_key (record_id);

CREATE TABLE override (
  id uuid PRIMARY KEY,
  record_id uuid NOT NULL,
  field text NOT NULL,
  value jsonb NOT NULL,
  based_on jsonb,
  state text NOT NULL CHECK (state IN ('active', 'stale', 'orphaned')),
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX override_record ON override (record_id);

CREATE TABLE level_candidate (
  id uuid PRIMARY KEY,
  study_item_id uuid NOT NULL,
  level text NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  kind text NOT NULL CHECK (kind IN ('editorial', 'list', 'derived')),
  approval approval NOT NULL,
  retired boolean NOT NULL DEFAULT false,
  provenance_id uuid NOT NULL REFERENCES provenance
);
CREATE INDEX level_candidate_item ON level_candidate (study_item_id);
CREATE INDEX level_candidate_level ON level_candidate (level);

CREATE TABLE level_process (
  process text PRIMARY KEY,
  version text NOT NULL,
  provenance_id uuid NOT NULL REFERENCES provenance
);

CREATE TABLE computed_level (
  record_id uuid PRIMARY KEY,
  record_table text NOT NULL CHECK (record_table IN ('study_item', 'word', 'sentence', 'reading_passage')),
  level text CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  unlevelled_word_count integer NOT NULL DEFAULT 0
);
CREATE INDEX computed_level_level ON computed_level (record_table, level);

CREATE TABLE approval_decision (
  id uuid PRIMARY KEY,
  record_table text NOT NULL,
  record_id uuid NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('approved', 'rejected', 'escalated', 'retired')),
  decider jsonb NOT NULL CHECK (decider->>'kind' IN ('reviewer', 'supervisor', 'derived')),
  verdicts jsonb NOT NULL DEFAULT '[]',
  reason text,
  at timestamptz NOT NULL
);
CREATE INDEX approval_decision_record ON approval_decision (record_id, at);

CREATE FUNCTION approval_decision_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'approval_decision is append-only';
END $$;

CREATE TRIGGER approval_decision_append_only BEFORE UPDATE OR DELETE ON approval_decision
  FOR EACH ROW EXECUTE FUNCTION approval_decision_append_only();

CREATE TABLE generation_request (
  id uuid PRIMARY KEY,
  target_id uuid NOT NULL,
  kind text NOT NULL,
  reason text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL CHECK (status IN ('open', 'in review', 'done', 'failed'))
);
-- why: idempotent per (target, kind) while one is open
CREATE UNIQUE INDEX generation_request_live ON generation_request (target_id, kind)
  WHERE status IN ('open', 'in review');

CREATE TABLE generation_run (
  id uuid PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES generation_request,
  model text NOT NULL,
  prompt_template_version text NOT NULL,
  inputs jsonb NOT NULL,
  tokens integer NOT NULL,
  cost double precision NOT NULL,
  at timestamptz NOT NULL,
  input_tokens integer,
  output_tokens integer
);

CREATE TABLE queue_entry (
  id uuid PRIMARY KEY,
  reason text NOT NULL,
  record_id uuid,
  import_run_id uuid REFERENCES import_run,
  generation_run_id uuid REFERENCES generation_run,
  generation_request_id uuid REFERENCES generation_request,
  detail jsonb,
  resolved boolean NOT NULL DEFAULT false,
  at timestamptz NOT NULL
);
CREATE INDEX queue_entry_open ON queue_entry (reason) WHERE NOT resolved;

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
  SELECT id AS record_id, provenance_id FROM level_candidate;

-- why: read.ts SEARCH_TEXTS is the same rule for the fake; the contract tests hold the two together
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
