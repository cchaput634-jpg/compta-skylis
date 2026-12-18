-- Schéma D1 — Trésor de Skylis (compta de la Nation du vent).
-- Les tables sont aussi créées à la volée par le Worker (ensureSchema).
-- Init manuelle : wrangler d1 execute skylis-compta-db --remote --file=./worker/schema.sql

/* ===== Authentification Discord ===== */
CREATE TABLE IF NOT EXISTS users (
  discord_id           TEXT PRIMARY KEY,
  username             TEXT NOT NULL,
  avatar               TEXT,
  requested_citizen_id TEXT,
  requested_name       TEXT,
  created_at           INTEGER NOT NULL,
  last_seen            INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

/* ===== Rôles & permissions ===== */
-- is_super=1 → tous les droits implicites (verrouillé en suppression/édition).
CREATE TABLE IF NOT EXISTS roles (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  is_super   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- Permissions utilisées :
--   manage_users, citizens.view, citizens.edit,
--   points.view, points.edit,
--   missions.manage, missions.confidential,
--   donations.view, donations.edit, gains.view, gains.edit, expenses.view, expenses.edit
CREATE TABLE IF NOT EXISTS role_permissions (
  role_id    TEXT NOT NULL,
  permission TEXT NOT NULL,
  PRIMARY KEY (role_id, permission)
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id    TEXT NOT NULL,
  role_id    TEXT NOT NULL,
  granted_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, role_id)
);

/* ===== Grille des Rangs (modifiable) ===== */
CREATE TABLE IF NOT EXISTS ranks (
  id                TEXT PRIMARY KEY,
  sort_order        INTEGER NOT NULL,
  name              TEXT NOT NULL,
  points_required   INTEGER NOT NULL DEFAULT 0,
  missions_required INTEGER NOT NULL DEFAULT 0,
  extra_condition   TEXT,
  unlocks           TEXT,
  color             TEXT NOT NULL DEFAULT 'sky'
);

/* ===== Skyborns (Citoyens de Skylis) ===== */
CREATE TABLE IF NOT EXISTS citizens (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  title        TEXT,                          -- titre secondaire optionnel
  rank_id      TEXT NOT NULL DEFAULT 'citoyen', -- rang indicatif
  points       INTEGER NOT NULL DEFAULT 0,    -- points accumulés
  is_absent    INTEGER NOT NULL DEFAULT 0,    -- 1 = absent
  absence_note TEXT,                          -- motif / date de retour
  discord_id   TEXT,                          -- compte Discord lié
  notes        TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_citizens_name ON citizens(name);
CREATE INDEX IF NOT EXISTS idx_citizens_discord ON citizens(discord_id);

/* ===== Historique des points par Skyborn ===== */
CREATE TABLE IF NOT EXISTS point_history (
  id              TEXT PRIMARY KEY,
  citizen_id      TEXT NOT NULL,
  delta           INTEGER NOT NULL,          -- +X ou -X
  balance_after   INTEGER NOT NULL,
  reason          TEXT,
  mission_id      TEXT,                      -- lié à une mission si crédit automatique
  created_by      TEXT NOT NULL,             -- discord_id de l'auteur
  created_by_name TEXT,                      -- username au moment de l'action
  created_at      INTEGER NOT NULL,
  FOREIGN KEY (citizen_id) REFERENCES citizens(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_point_history_citizen ON point_history(citizen_id, created_at DESC);

/* ===== Missions ===== */
CREATE TABLE IF NOT EXISTS missions (
  id              TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  description     TEXT,
  points_reward   INTEGER NOT NULL DEFAULT 0,
  money_reward    INTEGER NOT NULL DEFAULT 0,
  min_rank        TEXT NOT NULL DEFAULT 'citoyen',
  is_custom       INTEGER NOT NULL DEFAULT 0, -- mission personnalisée (Aspirant+)
  is_free         INTEGER NOT NULL DEFAULT 0, -- mission libre récurrente (choisie librement par les Skyborns)
  is_confidential INTEGER NOT NULL DEFAULT 0, -- réservée aux rôles avec missions.confidential
  status          TEXT NOT NULL DEFAULT 'open', -- open, in_progress, completed, failed
  due_at          INTEGER,
  created_by      TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  completed_at    INTEGER,
  points_credited INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_missions_status ON missions(status, created_at DESC);

CREATE TABLE IF NOT EXISTS mission_assignments (
  mission_id  TEXT NOT NULL,
  citizen_id  TEXT NOT NULL,
  assigned_at INTEGER NOT NULL,
  PRIMARY KEY (mission_id, citizen_id),
  FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE CASCADE,
  FOREIGN KEY (citizen_id) REFERENCES citizens(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_mission_assignments_citizen ON mission_assignments(citizen_id);

/* ===== Rapports des Nébuleuses (milice) ===== */
CREATE TABLE IF NOT EXISTS reports (
  id              TEXT PRIMARY KEY,
  category        TEXT NOT NULL DEFAULT 'situation', -- 'mission' | 'incident' | 'situation'
  severity        TEXT NOT NULL DEFAULT 'normal',    -- 'low' | 'normal' | 'high' | 'critical'
  status          TEXT NOT NULL DEFAULT 'open',      -- 'open' | 'reviewed' | 'closed'
  title           TEXT NOT NULL,
  location        TEXT,
  occurred_at     INTEGER NOT NULL,
  content         TEXT NOT NULL,
  mission_id      TEXT,                              -- lien optionnel vers une mission
  is_confidential INTEGER NOT NULL DEFAULT 0,
  author_id       TEXT NOT NULL,
  author_name     TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL,
  FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_created ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_category ON reports(category);

/* ===== Tours de garde des Nébuleuses ===== */
CREATE TABLE IF NOT EXISTS guard_shifts (
  id           TEXT PRIMARY KEY,
  citizen_id   TEXT NOT NULL,
  citizen_name TEXT,
  shift_date   INTEGER NOT NULL,
  start_time   TEXT NOT NULL,
  end_time     TEXT NOT NULL,
  created_by   TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  FOREIGN KEY (citizen_id) REFERENCES citizens(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_guard_shifts_date ON guard_shifts(shift_date DESC, start_time DESC);

/* ===== Notes (Post-it Nation & Haut Conseil) ===== */
CREATE TABLE IF NOT EXISTS notes (
  id              TEXT PRIMARY KEY,
  scope           TEXT NOT NULL DEFAULT 'nation', -- 'nation' | 'council'
  title           TEXT NOT NULL,
  content         TEXT,
  color           TEXT NOT NULL DEFAULT 'amber',
  pinned          INTEGER NOT NULL DEFAULT 0,
  pos_x           REAL,                           -- position horizontale sur le tableau (%)
  pos_y           REAL,                           -- position verticale sur le tableau (px)
  created_by      TEXT NOT NULL,
  created_by_name TEXT,
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_scope ON notes(scope, pinned DESC, updated_at DESC);

CREATE TABLE IF NOT EXISTS note_shares (
  note_id    TEXT NOT NULL,
  citizen_id TEXT NOT NULL,
  PRIMARY KEY (note_id, citizen_id),
  FOREIGN KEY (note_id) REFERENCES notes(id) ON DELETE CASCADE,
  FOREIGN KEY (citizen_id) REFERENCES citizens(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_note_shares_citizen ON note_shares(citizen_id);

/* ===== Dons (entrées) ===== */
CREATE TABLE IF NOT EXISTS donations (
  id            TEXT PRIMARY KEY,
  citizen_id    TEXT,                       -- NULL si donateur anonyme / extérieur
  citizen_label TEXT,                       -- nom libre quand pas de citoyen (ex: "Anonyme", "Nation voisine X")
  amount        INTEGER NOT NULL,           -- montant en unité entière
  occurred_at   INTEGER NOT NULL,           -- date du don (timestamp ms)
  description   TEXT,
  created_by    TEXT NOT NULL,              -- discord_id de celui qui a enregistré
  created_at    INTEGER NOT NULL,
  in_vault      INTEGER NOT NULL DEFAULT 0, -- 1 = effectivement mis dans le coffre
  FOREIGN KEY (citizen_id) REFERENCES citizens(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_donations_occurred ON donations(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_donations_citizen ON donations(citizen_id);

/* ===== Gains (entrées autres que dons de citoyens) ===== */
CREATE TABLE IF NOT EXISTS gains (
  id           TEXT PRIMARY KEY,
  label        TEXT NOT NULL,                -- intitulé du gain (ex: Impôts, Tribut, Marché)
  category     TEXT,                         -- cat. libre
  amount       INTEGER NOT NULL,
  occurred_at  INTEGER NOT NULL,
  description  TEXT,
  created_by   TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gains_occurred ON gains(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_gains_category ON gains(category);

/* ===== Dépenses (sorties) ===== */
CREATE TABLE IF NOT EXISTS expenses (
  id           TEXT PRIMARY KEY,
  label        TEXT NOT NULL,                -- intitulé de la dépense
  category     TEXT,                         -- cat. libre (ex: "Festivités", "Fournitures")
  amount       INTEGER NOT NULL,
  occurred_at  INTEGER NOT NULL,
  description  TEXT,
  created_by   TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_expenses_occurred ON expenses(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);

/* ===== Paramètres globaux (Webhooks Discord, etc.) ===== */
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

/* ===== Presets d'annonces Discord ===== */
CREATE TABLE IF NOT EXISTS announcement_presets (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  title       TEXT NOT NULL,
  content     TEXT NOT NULL,
  color       TEXT NOT NULL DEFAULT 'sky',
  created_by  TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

/* ===== Journaux d'activité (Logs) ===== */
CREATE TABLE IF NOT EXISTS audit_logs (
  id         TEXT PRIMARY KEY,
  category   TEXT NOT NULL,
  action     TEXT NOT NULL,
  details    TEXT,
  actor_id   TEXT NOT NULL,
  actor_name TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

/* ===== Bibliothèque : livres restreints ===== */
CREATE TABLE IF NOT EXISTS restricted_books (
  book_id   TEXT PRIMARY KEY,
  marked_at INTEGER NOT NULL
);
