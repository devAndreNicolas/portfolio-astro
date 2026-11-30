CREATE TABLE relationship_jobs (
  id TEXT PRIMARY KEY,
  opportunity_id TEXT NOT NULL REFERENCES opportunities(id),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','done','failed')),
  lease_token TEXT,
  lease_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX relationship_jobs_due_idx ON relationship_jobs(status, created_at);
CREATE INDEX relationship_jobs_opportunity_idx ON relationship_jobs(opportunity_id);
ALTER TABLE outbox ADD COLUMN opportunity_id TEXT REFERENCES opportunities(id);
CREATE INDEX outbox_opportunity_idx ON outbox(opportunity_id) WHERE opportunity_id IS NOT NULL;
