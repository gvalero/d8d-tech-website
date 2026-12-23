CREATE TABLE trade_subscribers (
  email TEXT PRIMARY KEY NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'confirmed', 'unsubscribed')),
  requested_at INTEGER NOT NULL,
  consented_at INTEGER,
  notice_version TEXT NOT NULL,
  confirmation_hash TEXT UNIQUE,
  unsubscribe_hash TEXT UNIQUE
);
