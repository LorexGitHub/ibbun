-- why: seq breaks ties between rows of the same moment, so its cache stays 1; a larger cache hands out numbers out of order
CREATE TABLE reviews (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE,
  learner_id uuid NOT NULL,
  study_item_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('srs', 'manual', 'learn', 'wrap-up', 'ghost', 'cram')),
  passed boolean NOT NULL,
  at timestamptz NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX reviews_learner_item ON reviews (learner_id, study_item_id, at, seq);

CREATE FUNCTION refuse_review_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the Review log is append-only';
END;
$$;

CREATE TRIGGER reviews_append_only BEFORE UPDATE OR DELETE ON reviews
  FOR EACH ROW EXECUTE FUNCTION refuse_review_change();

-- why: the runner skips this one on DSQL, which has no TRUNCATE
CREATE TRIGGER reviews_no_truncate BEFORE TRUNCATE ON reviews
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_review_change();

CREATE TABLE texts (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE,
  kind text NOT NULL CHECK (kind IN ('batch', 'practice')),
  learner_id uuid NOT NULL,
  level text NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1', 'unlevelled')),
  passage_id uuid NOT NULL,
  at timestamptz NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  confidence text CHECK (confidence IN ('high', 'medium', 'low')),
  CHECK (kind = 'batch' OR confidence IS NULL)
);
CREATE INDEX texts_learner_kind ON texts (learner_id, kind, at, seq);

CREATE TABLE text_reads (
  text_id uuid PRIMARY KEY REFERENCES texts (id),
  learner_id uuid NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX text_reads_learner ON text_reads (learner_id);

CREATE TABLE lookups (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE,
  learner_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('word', 'grammar_point')),
  target_id uuid NOT NULL,
  passage_id uuid NOT NULL,
  at timestamptz NOT NULL
);
CREATE INDEX lookups_learner ON lookups (learner_id, at, seq);

CREATE TABLE cleared_levels (
  learner_id uuid NOT NULL,
  level text NOT NULL CHECK (level IN ('N5', 'N4', 'N3', 'N2', 'N1')),
  at timestamptz NOT NULL,
  PRIMARY KEY (learner_id, level)
);

CREATE TABLE comprehension_marks (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE,
  learner_id uuid NOT NULL,
  batch_text_id uuid NOT NULL,
  grammar_point_id uuid NOT NULL,
  occurrence integer NOT NULL CHECK (occurrence >= 0),
  mark text NOT NULL CHECK (mark IN ('understood', 'not_understood')),
  at timestamptz NOT NULL
);
CREATE INDEX comprehension_marks_text ON comprehension_marks (learner_id, batch_text_id, at, seq);

CREATE TABLE learn_batches (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY (CACHE 1) UNIQUE,
  learner_id uuid NOT NULL,
  study_item_ids jsonb NOT NULL,
  at timestamptz NOT NULL,
  triggered_at timestamptz
);
CREATE INDEX learn_batches_learner ON learn_batches (learner_id, at, seq);
