CREATE TABLE record_version (
  record_id uuid PRIMARY KEY,
  version integer NOT NULL CHECK (version >= 2)
);
