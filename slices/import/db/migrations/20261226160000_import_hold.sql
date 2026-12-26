CREATE TABLE hold (
  name text PRIMARY KEY,
  token integer NOT NULL,
  machine text NOT NULL,
  task text NOT NULL,
  since timestamptz NOT NULL
);
