-- Find unmigrated images without scanning every revision on a workspace open.
-- The server processes verified workspace requests in small batches. Converted
-- records automatically fall out of these indexes. No content is rewritten here.
CREATE INDEX pending_field_images ON content_fields(site_id,workspace_id)
WHERE value LIKE '{"src":"data:image/%';
CREATE INDEX pending_history_images ON content_history(site_id,workspace_id)
WHERE value LIKE '{"src":"data:image/%';
