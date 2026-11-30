CREATE TABLE IF NOT EXISTS club_report (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS club_report_created_at ON club_report(created_at);
CREATE TABLE IF NOT EXISTS club_subscription (
  endpoint TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS club_progress (
 id TEXT PRIMARY KEY,
 created_at INTEGER NOT NULL,
 status TEXT NOT NULL,
 receipts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS club_progress_created_at ON club_progress(created_at);

-- Remove the exact development-browser test snapshot, not Jonas' updates.
DELETE FROM club_progress WHERE created_at=1796057132557 AND status='pending' AND receipts=0;
