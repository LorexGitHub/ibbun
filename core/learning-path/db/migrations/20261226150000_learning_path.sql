CREATE TABLE learner_path (
  learner_id uuid PRIMARY KEY,
  seed text NOT NULL,
  active_levels jsonb NOT NULL CHECK (jsonb_typeof(active_levels) = 'array')
);
