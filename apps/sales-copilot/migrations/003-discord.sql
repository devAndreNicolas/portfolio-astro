ALTER TABLE outbox
  DROP CONSTRAINT outbox_destination_check,
  ADD CONSTRAINT outbox_destination_check CHECK (destination IN ('owner_telegram','owner_discord'));

ALTER TABLE relationship_jobs
  ADD COLUMN destination TEXT NOT NULL DEFAULT 'owner_telegram'
  CHECK (destination IN ('owner_telegram','owner_discord'));

CREATE INDEX outbox_destination_due_idx ON outbox(destination, status, not_before);
CREATE INDEX relationship_jobs_destination_due_idx ON relationship_jobs(destination, status, created_at);
