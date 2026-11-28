CREATE TABLE jill_work_reward_automation_runs (
  id TEXT PRIMARY KEY,
  job TEXT NOT NULL CHECK (job IN ('giveaway_draw')),
  source TEXT NOT NULL CHECK (source IN ('schedule','retry')),
  actor TEXT,
  retry_of TEXT UNIQUE REFERENCES jill_work_reward_automation_runs(id),
  started_at INTEGER NOT NULL,
  CHECK ((source='schedule' AND actor IS NULL AND retry_of IS NULL) OR
         (source='retry' AND actor IS NOT NULL AND retry_of IS NOT NULL))
) STRICT;

CREATE TABLE jill_work_reward_automation_results (
  run_id TEXT PRIMARY KEY REFERENCES jill_work_reward_automation_runs(id),
  outcome TEXT NOT NULL CHECK (outcome IN ('processed','source_unavailable')),
  examined INTEGER,
  finished_at INTEGER NOT NULL
) STRICT;
