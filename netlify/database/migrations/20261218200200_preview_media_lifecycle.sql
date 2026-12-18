-- Preview only. No edits, history or existing blob references are rewritten.
CREATE TABLE preview_media (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  digest text NOT NULL CHECK (digest ~ '^[a-f0-9]{64}$'),
  protect_until timestamptz NOT NULL DEFAULT now() + interval '30 days',
  claim uuid,
  PRIMARY KEY (site_id, workspace_id, digest),
  FOREIGN KEY (site_id, workspace_id) REFERENCES field_workspaces(site_id, workspace_id)
    ON DELETE CASCADE
);
CREATE INDEX preview_media_due ON preview_media(site_id,workspace_id,protect_until);
CREATE TABLE preview_media_scans (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  scanned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (site_id, workspace_id),
  FOREIGN KEY (site_id, workspace_id) REFERENCES field_workspaces(site_id, workspace_id)
    ON DELETE CASCADE
);
