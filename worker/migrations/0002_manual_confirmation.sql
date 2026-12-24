ALTER TABLE trade_subscribers ADD COLUMN link_issued_at INTEGER;
UPDATE trade_subscribers SET link_issued_at = requested_at WHERE confirmation_hash IS NOT NULL;
