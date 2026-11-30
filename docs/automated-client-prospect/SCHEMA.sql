-- AI Sales Copilot — referência histórica do desenho SQLite.
-- A migração Postgres executável fica em apps/sales-copilot/migrations.
-- Todos os horários persistidos em UTC ISO 8601: YYYY-MM-DDTHH:MM:SS.sssZ.
-- Aplicar PRAGMA foreign_keys=ON a cada conexão e WAL na inicialização.
-- As transições de estado e as confirmações de usuário são validadas na API CRM.
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  segment TEXT NOT NULL,
  city TEXT,
  region TEXT,
  country TEXT NOT NULL DEFAULT 'BR',
  offers_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(offers_json)),
  source_allowlist_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_allowlist_json)),
  max_daily_businesses INTEGER NOT NULL DEFAULT 5 CHECK (max_daily_businesses BETWEEN 0 AND 100),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  official_domain TEXT,
  city TEXT,
  region TEXT,
  country TEXT NOT NULL DEFAULT 'BR',
  address_business TEXT,
  primary_source_url TEXT,
  source_external_id TEXT,
  first_seen_at TEXT NOT NULL,
  last_researched_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS organizations_domain_unique
  ON organizations(official_domain) WHERE official_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS organizations_lookup
  ON organizations(normalized_name, city, region);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  label TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('business_phone','business_email','contact_form','social_business','other')),
  address TEXT NOT NULL,
  is_institutional INTEGER NOT NULL DEFAULT 0 CHECK (is_institutional IN (0,1)),
  source_url TEXT,
  permission_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (permission_status IN ('unknown','approved','declined','opted_out')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (organization_id,channel,address)
);
CREATE INDEX IF NOT EXISTS contacts_org_idx ON contacts(organization_id);

CREATE TABLE IF NOT EXISTS opportunities (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  offer_type TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'discovered' CHECK (stage IN (
    'discovered','researching','needs_review','qualified',
    'ready_for_contact','contacted','talking','discovery','proposal',
    'negotiation','nurture','no_response','won','lost','discarded','opted_out'
  )),
  priority_score INTEGER CHECK (priority_score BETWEEN 0 AND 100),
  evidence_confidence TEXT NOT NULL DEFAULT 'low' CHECK (evidence_confidence IN ('low','medium','high')),
  estimated_value_cents INTEGER CHECK (estimated_value_cents >= 0),
  confirmed_value_cents INTEGER CHECK (confirmed_value_cents >= 0),
  waiting_reason TEXT,
  review_at TEXT,
  next_action_at TEXT,
  last_interaction_at TEXT,
  last_human_contact_at TEXT,
  source_attribution TEXT,
  loss_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS opportunities_stage_idx ON opportunities(stage, updated_at);
CREATE INDEX IF NOT EXISTS opportunities_due_idx ON opportunities(next_action_at);
CREATE INDEX IF NOT EXISTS opportunities_org_idx ON opportunities(organization_id);

CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  opportunity_id TEXT REFERENCES opportunities(id) ON DELETE SET NULL,
  kind TEXT NOT NULL,
  claim TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT,
  fragment_minimal TEXT,
  confidence TEXT NOT NULL CHECK (confidence IN ('low','medium','high')),
  observation_status TEXT NOT NULL CHECK (observation_status IN ('verified','hypothesis','unknown','invalidated')),
  observed_at TEXT NOT NULL,
  recheck_after TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS evidence_opportunity_idx ON evidence(opportunity_id, observed_at);
CREATE INDEX IF NOT EXISTS evidence_org_idx ON evidence(organization_id, observed_at);

CREATE TABLE IF NOT EXISTS dossiers (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  source_evidence_ids_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(source_evidence_ids_json)),
  generated_by_run_id TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(opportunity_id, version)
);
CREATE INDEX IF NOT EXISTS dossiers_opp_latest ON dossiers(opportunity_id, version DESC);

CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('operator_to_prospect','prospect_to_operator','operator_note','internal')),
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp_manual','phone_manual','email_manual','in_person','telegram_internal','other')),
  summary TEXT NOT NULL,
  minimal_excerpt TEXT,
  source_message_id TEXT,
  occurred_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(channel, source_message_id)
);
CREATE INDEX IF NOT EXISTS interactions_timeline ON interactions(opportunity_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT REFERENCES opportunities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('review','initial_contact','follow_up','meeting','proposal','recheck','other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','cancelled','snoozed')),
  due_at TEXT NOT NULL,
  assigned_to TEXT NOT NULL DEFAULT 'owner',
  waiting_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  notified_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_due_idx ON tasks(status, due_at);
CREATE INDEX IF NOT EXISTS tasks_opp_idx ON tasks(opportunity_id, status);

CREATE TABLE IF NOT EXISTS suppression_list (
  id TEXT PRIMARY KEY,
  organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  normalized_contact_hash TEXT,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(normalized_contact_hash)
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  agent_role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','blocked','cancelled')),
  quota_limited INTEGER NOT NULL DEFAULT 0 CHECK (quota_limited IN (0,1)),
  businesses_considered INTEGER NOT NULL DEFAULT 0,
  businesses_written INTEGER NOT NULL DEFAULT 0,
  pages_visited INTEGER NOT NULL DEFAULT 0,
  failure_code TEXT,
  started_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE INDEX IF NOT EXISTS agent_runs_started ON agent_runs(started_at DESC);

CREATE TABLE IF NOT EXISTS outbox (
  id TEXT PRIMARY KEY,
  destination TEXT NOT NULL CHECK (destination = 'owner_telegram'),
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  dedup_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  not_before TEXT NOT NULL,
  sent_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS outbox_due_idx ON outbox(status, not_before);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('owner','agent','system')),
  actor_id TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(payload_json)),
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_timeline ON audit_events(entity_type, entity_id, occurred_at);

CREATE TABLE IF NOT EXISTS inbox_updates (
  provider TEXT NOT NULL,
  external_update_id TEXT NOT NULL,
  processed_at TEXT NOT NULL,
  PRIMARY KEY (provider,external_update_id)
);

-- Exemplos de consultas úteis (não executadas automaticamente):
-- Ações vencidas:
-- SELECT t.*, o.stage FROM tasks t LEFT JOIN opportunities o ON o.id=t.opportunity_id
-- WHERE t.status='pending' AND t.due_at <= ? ORDER BY t.due_at ASC;
-- Oportunidades ativas sem próxima ação/espera (resolver via CRM):
-- SELECT id,stage FROM opportunities
-- WHERE stage NOT IN ('won','lost','discarded','opted_out')
--   AND next_action_at IS NULL AND (waiting_reason IS NULL OR review_at IS NULL);
