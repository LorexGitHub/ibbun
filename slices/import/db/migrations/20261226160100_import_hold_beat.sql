-- why: apart from hold, whose row a running write keeps locked, so the holder can renew during a long write
CREATE TABLE hold_beat (
  name text PRIMARY KEY,
  token integer NOT NULL,
  expires_at timestamptz NOT NULL
);
