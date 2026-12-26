CREATE TABLE snapshot (
  dataset text PRIMARY KEY,
  upstream_version text NOT NULL
);

CREATE TABLE snapshot_record (
  dataset text NOT NULL,
  key text NOT NULL,
  record jsonb NOT NULL,
  PRIMARY KEY (dataset, key)
);

CREATE TABLE run_diff (
  import_run_id uuid PRIMARY KEY,
  added integer NOT NULL,
  changed integer NOT NULL,
  gone integer NOT NULL
);
