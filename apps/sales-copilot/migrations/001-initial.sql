CREATE TABLE campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  segment TEXT NOT NULL,
  city TEXT,
  region TEXT,
  country TEXT NOT NULL DEFAULT 'BR',
  offers_json JSONB NOT NULL DEFAULT '[]',
  source_allowlist_json JSONB NOT NULL DEFAULT '[]',
  max_daily_businesses INTEGER NOT NULL DEFAULT 5 CHECK (max_daily_businesses BETWEEN 0 AND 100),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE organizations (
  id TEXT PRIMARY KEY,
  canonical_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  identity_key TEXT NOT NULL UNIQUE,
  official_domain TEXT,
  city TEXT,
  region TEXT,
  country TEXT NOT NULL DEFAULT 'BR',
  address_business TEXT,
  primary_source_url TEXT,
  source_external_id TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL,
  last_researched_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX organizations_domain_unique
  ON organizations(official_domain) WHERE official_domain IS NOT NULL;
CREATE INDEX organizations_lookup
  ON organizations(normalized_name, city, region);

CREATE TABLE contacts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  label TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('business_phone','business_email','contact_form','social_business','other')),
  address TEXT NOT NULL,
  is_institutional BOOLEAN NOT NULL DEFAULT FALSE,
  source_url TEXT,
  permission_status TEXT NOT NULL DEFAULT 'unknown'
    CHECK (permission_status IN ('unknown','approved','declined','opted_out')),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  UNIQUE (organization_id,channel,address)
);
CREATE INDEX contacts_org_idx ON contacts(organization_id);

CREATE TABLE opportunities (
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
  review_at TIMESTAMPTZ,
  next_action_at TIMESTAMPTZ,
  last_interaction_at TIMESTAMPTZ,
  last_human_contact_at TIMESTAMPTZ,
  source_attribution TEXT,
  proposal_at TIMESTAMPTZ,
  loss_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CHECK (stage IN ('won','lost','discarded','opted_out') OR next_action_at IS NOT NULL
    OR (NULLIF(trim(waiting_reason), '') IS NOT NULL AND review_at IS NOT NULL))
);
CREATE INDEX opportunities_stage_idx ON opportunities(stage, updated_at);
CREATE INDEX opportunities_due_idx ON opportunities(next_action_at);
CREATE INDEX opportunities_org_idx ON opportunities(organization_id);

CREATE TABLE evidence (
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
  observed_at TIMESTAMPTZ NOT NULL,
  recheck_after TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX evidence_opportunity_idx ON evidence(opportunity_id, observed_at);
CREATE INDEX evidence_org_idx ON evidence(organization_id, observed_at);

CREATE TABLE dossiers (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  content_json JSONB NOT NULL,
  source_evidence_ids_json JSONB NOT NULL DEFAULT '[]',
  generated_by_run_id TEXT,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(opportunity_id, version)
);
CREATE INDEX dossiers_opp_latest ON dossiers(opportunity_id, version DESC);

CREATE TABLE interactions (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('operator_to_prospect','prospect_to_operator','operator_note','internal')),
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp_manual','phone_manual','email_manual','in_person','telegram_internal','other')),
  summary TEXT NOT NULL,
  minimal_excerpt TEXT,
  source_message_id TEXT,
  occurred_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(channel, source_message_id)
);
CREATE INDEX interactions_timeline ON interactions(opportunity_id, occurred_at DESC);

CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT REFERENCES opportunities(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('review','initial_contact','follow_up','meeting','proposal','recheck','other')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','cancelled','snoozed')),
  due_at TIMESTAMPTZ NOT NULL,
  assigned_to TEXT NOT NULL DEFAULT 'owner',
  waiting_reason TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  notified_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX tasks_due_idx ON tasks(status, due_at);
CREATE INDEX tasks_opp_idx ON tasks(opportunity_id, status);

CREATE TABLE suppression_list (
  id TEXT PRIMARY KEY,
  organization_id TEXT REFERENCES organizations(id) ON DELETE SET NULL,
  contact_id TEXT REFERENCES contacts(id) ON DELETE SET NULL,
  normalized_contact_hash TEXT,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  UNIQUE(normalized_contact_hash)
);

CREATE TABLE agent_runs (
  id TEXT PRIMARY KEY,
  campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  agent_role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','blocked','cancelled')),
  quota_limited BOOLEAN NOT NULL DEFAULT FALSE,
  businesses_considered INTEGER NOT NULL DEFAULT 0,
  businesses_written INTEGER NOT NULL DEFAULT 0,
  pages_visited INTEGER NOT NULL DEFAULT 0,
  failure_code TEXT,
  slot TEXT UNIQUE,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ
);
CREATE INDEX agent_runs_started ON agent_runs(started_at DESC);

CREATE TABLE outbox (
  id TEXT PRIMARY KEY,
  destination TEXT NOT NULL CHECK (destination = 'owner_telegram'),
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  not_before TIMESTAMPTZ NOT NULL,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  lease_until TIMESTAMPTZ,
  lease_token TEXT,
  task_id TEXT REFERENCES tasks(id),
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX outbox_due_idx ON outbox(status, not_before);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('owner','agent','system')),
  actor_id TEXT,
  payload_json JSONB NOT NULL DEFAULT '{}',
  occurred_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX audit_timeline ON audit_events(entity_type, entity_id, occurred_at);

CREATE TABLE inbox_updates (
  provider TEXT NOT NULL,
  external_update_id TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (provider,external_update_id)
);

CREATE UNIQUE INDEX opportunities_one_active_offer
  ON opportunities(organization_id, offer_type) WHERE stage NOT IN ('won','lost','discarded','opted_out');
CREATE UNIQUE INDEX suppression_one_per_org ON suppression_list(organization_id)
  WHERE organization_id IS NOT NULL AND contact_id IS NULL;
CREATE INDEX suppression_contact_idx ON suppression_list(contact_id) WHERE contact_id IS NOT NULL;
CREATE INDEX opportunities_campaign_idx ON opportunities(campaign_id);
CREATE INDEX evidence_org_source_idx ON evidence(organization_id, source_url);
CREATE INDEX agent_runs_campaign_idx ON agent_runs(campaign_id);
CREATE INDEX outbox_task_idx ON outbox(task_id) WHERE task_id IS NOT NULL;
CREATE TABLE schedule_runs (
  slot TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
