-- A preview workspace is an isolated copy of this site's page text.
CREATE TABLE field_workspaces (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  owner_hash text NOT NULL,
  editor_hash text NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  PRIMARY KEY (site_id, workspace_id)
);

CREATE TABLE content_fields (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  field_key text NOT NULL CHECK (field_key ~ '^[a-z]+[.][a-z]+[.][a-z]+$'),
  page text GENERATED ALWAYS AS (split_part(field_key, '.', 1)) STORED,
  value text,
  locked boolean,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL CHECK (updated_by IN ('admin', 'editor')),
  PRIMARY KEY (site_id, workspace_id, field_key),
  FOREIGN KEY (site_id, workspace_id)
    REFERENCES field_workspaces (site_id, workspace_id) ON DELETE CASCADE
);
