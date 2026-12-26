-- The completed Learn batches a Batch Text trigger counts (docs/adr/0027). A batch with no triggered_at still waits for its texts.
CREATE TABLE learn_batches (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  learner_id uuid NOT NULL,
  study_item_ids jsonb NOT NULL,
  at timestamptz NOT NULL,
  triggered_at timestamptz
);

CREATE INDEX learn_batches_learner ON learn_batches (learner_id, at, seq);
