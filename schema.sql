CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY,
  donor TEXT NOT NULL,
  amount REAL NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'bank-image',
  trans_ref TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL,
  audio_base64 TEXT,
  sample_rate INTEGER
);

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  username TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  tts_enabled INTEGER,
  tts_provider TEXT NOT NULL DEFAULT 'edge',
  tts_voice TEXT NOT NULL DEFAULT 'th-TH-NiwatNeural',
  tts_rate TEXT NOT NULL DEFAULT '+0%',
  tts_pitch TEXT NOT NULL DEFAULT '+0Hz',
  tts_external_url TEXT NOT NULL DEFAULT '',
  tts_external_token TEXT NOT NULL DEFAULT '',
  tts_external_voice TEXT NOT NULL DEFAULT 'm_young_clear',
  tts_external_speed REAL NOT NULL DEFAULT 1.0,
  filter_enabled INTEGER NOT NULL DEFAULT 1,
  filter_words TEXT NOT NULL DEFAULT '',
  filter_action TEXT NOT NULL DEFAULT 'censor',
  token_version INTEGER NOT NULL DEFAULT 1,
  api_enabled INTEGER NOT NULL DEFAULT 1,
  discord_id TEXT NOT NULL DEFAULT '',
  donate_enabled INTEGER NOT NULL DEFAULT 0,
  theme_flavor TEXT NOT NULL DEFAULT 'macchiato',
  theme_accent TEXT NOT NULL DEFAULT 'blue',
  site_title TEXT NOT NULL DEFAULT '',
  header_title TEXT NOT NULL DEFAULT '',
  header_subtitle TEXT NOT NULL DEFAULT '',
  slip_provider TEXT NOT NULL DEFAULT 'slip2sure',
  slip_api_key TEXT NOT NULL DEFAULT '',
  slip_branch_id TEXT NOT NULL DEFAULT '',
  slip_custom_bank_url TEXT NOT NULL DEFAULT '',
  slip_custom_truemoney_url TEXT NOT NULL DEFAULT '',
  slip_custom_header TEXT NOT NULL DEFAULT 'x-api-key',
  slip_custom_field TEXT NOT NULL DEFAULT 'image'
);

CREATE TABLE IF NOT EXISTS subathon_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT NOT NULL DEFAULT 'SUBATHON',
  end_msg TEXT NOT NULL DEFAULT 'TIME UP',
  initial_seconds INTEGER NOT NULL DEFAULT 600,
  remaining_seconds INTEGER NOT NULL DEFAULT 600,
  target_epoch INTEGER NOT NULL DEFAULT 0,
  is_running INTEGER NOT NULL DEFAULT 1,
  rate_coins REAL NOT NULL DEFAULT 10,
  rate_seconds INTEGER NOT NULL DEFAULT 60,
  sec_per_thb REAL NOT NULL DEFAULT 6,
  max_hours INTEGER NOT NULL DEFAULT 24,
  total_added_secs INTEGER NOT NULL DEFAULT 0,
  total_donations REAL NOT NULL DEFAULT 0,
  tiktok_username TEXT NOT NULL DEFAULT '',
  tiktok_auto_sync INTEGER NOT NULL DEFAULT 1,
  tiktok_is_live INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discord_whitelist (
  discord_id TEXT PRIMARY KEY,
  username TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  permissions TEXT NOT NULL DEFAULT 'dashboard,controls,config',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS donate_sessions (
  sid TEXT PRIMARY KEY,
  donor TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'bank-image',
  message TEXT NOT NULL DEFAULT '',
  slip_name TEXT NOT NULL DEFAULT '',
  slip_mime TEXT NOT NULL DEFAULT '',
  slip_updated_at INTEGER NOT NULL DEFAULT 0,
  completed_json TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS donate_session_chunks (
  id TEXT PRIMARY KEY,
  sid TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data TEXT NOT NULL
);
