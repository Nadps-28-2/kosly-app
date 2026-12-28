CREATE TABLE IF NOT EXISTS account_security_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  action text NOT NULL,
  old_email text,
  new_email text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_account_security_audit_user ON account_security_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_account_security_audit_action ON account_security_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_account_security_audit_created_at ON account_security_audit_logs(created_at);
