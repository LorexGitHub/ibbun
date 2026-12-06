-- Grammar Points are the only Study Item (docs/adr/0019-grammar-points-are-the-only-study-item.md).
-- Kanji, Word and Listening Clip Reviews and every `lookup` Review are deleted, not Retired: no Learner
-- outside the team has studied in ibbun. The log stays append-only for everything else.

ALTER TABLE reviews DISABLE TRIGGER reviews_append_only;

DELETE FROM reviews WHERE kind = 'lookup';

-- Study Item types live in content-graph. A database without it has no Kanji, Words or Listening Clips.
DO $$
BEGIN
  IF to_regclass('content_graph.study_item') IS NOT NULL THEN
    DELETE FROM reviews
    WHERE study_item_id IN (SELECT id FROM content_graph.study_item WHERE type <> 'grammar_point');
  END IF;
END
$$;

ALTER TABLE reviews DROP CONSTRAINT reviews_kind_check;
ALTER TABLE reviews ADD CONSTRAINT reviews_kind_check
  CHECK (kind IN ('srs', 'manual', 'learn', 'wrap-up', 'ghost', 'cram'));
ALTER TABLE reviews ENABLE TRIGGER reviews_append_only;

-- Practice Texts are Reading Passages only (docs/adr/0013-practice-texts-after-a-cleared-level.md).
DELETE FROM texts WHERE kind = 'practice' AND detail->>'form' = 'dialogue';
UPDATE texts SET detail = detail - 'form' WHERE kind = 'practice';

-- A Batch Text is read once; Unread is a Batch Text with no row here (docs/adr/0020).
CREATE TABLE text_reads (
  text_id uuid PRIMARY KEY REFERENCES texts (id),
  learner_id uuid NOT NULL,
  at timestamptz NOT NULL
);

CREATE INDEX text_reads_learner ON text_reads (learner_id);

-- A Word's gloss or a Grammar Point opened in a text. Learner data, never a Review.
CREATE TABLE lookups (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  learner_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('word', 'grammar_point')),
  target_id uuid NOT NULL,
  passage_id uuid NOT NULL,
  at timestamptz NOT NULL
);

CREATE INDEX lookups_learner ON lookups (learner_id, at, seq);

-- The first time a level was cleared, so that it stays cleared (docs/adr/0013-practice-texts-after-a-cleared-level.md).
CREATE TABLE cleared_levels (
  learner_id uuid NOT NULL,
  level text NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  at timestamptz NOT NULL,
  PRIMARY KEY (learner_id, level)
);
