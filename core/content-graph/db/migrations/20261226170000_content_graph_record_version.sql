CREATE TABLE record_version (
  record_id uuid PRIMARY KEY,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1)
);
