-- One persistent site, separate from every browser workspace. These markers
-- cannot match any preview token digest. Only verified server roles select them.
INSERT INTO field_workspaces (site_id, workspace_id, owner_hash, editor_hash)
VALUES ('off-route-presents/react-refactor', '28e05163-bad8-45d3-8098-9ee8a188c883', 'identity:admin', 'identity:editor')
ON CONFLICT (site_id,workspace_id) DO NOTHING;
