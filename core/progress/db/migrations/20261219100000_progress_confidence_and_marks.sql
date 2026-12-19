-- Batch Texts are shown with a Confidence instead of being approved (docs/adr/0026). Rows approved before it stay null.
ALTER TABLE texts ADD COLUMN confidence text
  CHECK (confidence IN ('high', 'medium', 'low'))
  CHECK (kind = 'batch' OR confidence IS NULL);

-- A Comprehension Mark is Learner data, never a Review. The latest mark per occurrence wins on read.
CREATE TABLE comprehension_marks (
  id uuid PRIMARY KEY,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  learner_id uuid NOT NULL,
  batch_text_id uuid NOT NULL,
  grammar_point_id uuid NOT NULL,
  occurrence integer NOT NULL CHECK (occurrence >= 0),
  mark text NOT NULL CHECK (mark IN ('understood', 'not_understood')),
  at timestamptz NOT NULL
);

CREATE INDEX comprehension_marks_text ON comprehension_marks (learner_id, batch_text_id, at, seq);
