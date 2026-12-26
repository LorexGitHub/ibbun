CREATE TABLE learners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- why: Better Auth requires a name; ibbun does not ask for one
  name text NOT NULL DEFAULT '',
  email text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  role text NOT NULL DEFAULT 'learner' CHECK (role IN ('learner', 'supervisor')),
  deactivated boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  is_anonymous boolean NOT NULL DEFAULT false
);
CREATE INDEX learners_guests ON learners (created_at) WHERE is_anonymous;

CREATE TABLE login_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  password text,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_id, account_id)
);
CREATE INDEX login_methods_learner ON login_methods (learner_id);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES learners (id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_learner ON sessions (learner_id);

CREATE TABLE verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verifications_identifier ON verifications (identifier);

CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  count integer NOT NULL
);

CREATE TABLE preferences (
  learner_id uuid PRIMARY KEY REFERENCES learners (id) ON DELETE CASCADE,
  furigana text NOT NULL CHECK (furigana IN ('on', 'off', 'mixed')),
  convert_romaji boolean NOT NULL,
  explanations text NOT NULL CHECK (explanations IN ('english', 'japanese', 'both')),
  batch_size integer NOT NULL CHECK (batch_size BETWEEN 1 AND 20),
  updated_at timestamptz NOT NULL DEFAULT now(),
  batch_text_every integer NOT NULL DEFAULT 3 CHECK (batch_text_every IN (3, 5))
);
