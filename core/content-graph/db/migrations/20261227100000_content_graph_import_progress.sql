CREATE TABLE import_progress (
  import_run_id uuid PRIMARY KEY,
  done integer NOT NULL,
  notes jsonb NOT NULL
);
