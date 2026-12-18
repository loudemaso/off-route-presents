-- Additive. Preserve the original workspaces, tokens, Field overrides and revisions.
CREATE TABLE site_components (
  site_id text NOT NULL,
  instance_id text NOT NULL,
  component_type text NOT NULL,
  PRIMARY KEY (site_id,instance_id)
);

CREATE TABLE site_fields (
  site_id text NOT NULL,
  field_key text NOT NULL,
  instance_id text NOT NULL,
  property_name text NOT NULL,
  kind text NOT NULL,
  source text NOT NULL CHECK (source='static'),
  max_length integer NOT NULL CHECK (max_length>0),
  default_value text NOT NULL,
  default_locked boolean NOT NULL,
  PRIMARY KEY (site_id, field_key),
  UNIQUE (site_id, instance_id, property_name),
  FOREIGN KEY (site_id,instance_id) REFERENCES site_components(site_id,instance_id)
);

-- Group policies are independent denials. Removing one never unlocks a child.
CREATE TABLE component_locks (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  scope_id text NOT NULL CHECK (scope_id ~ '^(type|instance):'),
  PRIMARY KEY(site_id,workspace_id,scope_id),
  FOREIGN KEY(site_id,workspace_id) REFERENCES field_workspaces(site_id,workspace_id) ON DELETE CASCADE
);

-- No credentials in history. One baseline record per existing override, followed
-- by one event per accepted revision. An explicit reset retains the audit log.
CREATE TABLE content_history (
  site_id text NOT NULL,
  workspace_id uuid NOT NULL,
  revision integer NOT NULL,
  action text NOT NULL,
  subject text NOT NULL,
  actor text NOT NULL,
  value text,
  locked boolean,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(site_id,workspace_id,revision,subject),
  FOREIGN KEY(site_id,workspace_id) REFERENCES field_workspaces(site_id,workspace_id) ON DELETE CASCADE
);
INSERT INTO content_history(site_id,workspace_id,revision,action,subject,actor,value,locked,recorded_at)
SELECT site_id,workspace_id,w.revision,'baseline',f.field_key,f.updated_by,f.value,f.locked,f.updated_at
FROM field_workspaces w JOIN content_fields f USING (site_id,workspace_id)
WHERE site_id='off-route-presents/react-refactor';
