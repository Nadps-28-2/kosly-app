CREATE TABLE IF NOT EXISTS public.manual_subscription_activations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES public."user"(id) ON DELETE SET NULL,
  duration_months INTEGER NOT NULL CHECK (duration_months IN (1, 3, 12)),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  method TEXT NOT NULL CHECK (method IN ('manual', 'whatsapp', 'transfer')),
  transfer_reference TEXT,
  reason TEXT NOT NULL,
  note TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  previous_ends_at TIMESTAMPTZ,
  previous_plan_status TEXT,
  previous_plan_name TEXT,
  previous_read_only_since TIMESTAMPTZ,
  ends_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  revoked_at TIMESTAMPTZ,
  revoked_by TEXT REFERENCES public."user"(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_manual_subscription_activations_account
  ON public.manual_subscription_activations(account_id);
CREATE INDEX IF NOT EXISTS idx_manual_subscription_activations_status
  ON public.manual_subscription_activations(status);

CREATE TABLE IF NOT EXISTS public.manual_subscription_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  activation_id UUID REFERENCES public.manual_subscription_activations(id) ON DELETE SET NULL,
  account_id UUID NOT NULL,
  admin_user_id TEXT,
  action TEXT NOT NULL CHECK (action IN ('created', 'edited', 'revoked')),
  method TEXT NOT NULL CHECK (method IN ('manual', 'whatsapp', 'transfer')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  transfer_reference TEXT,
  reason TEXT NOT NULL,
  note TEXT,
  previous_ends_at TIMESTAMPTZ,
  new_ends_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_manual_subscription_audit_account
  ON public.manual_subscription_audit_logs(account_id);
CREATE INDEX IF NOT EXISTS idx_manual_subscription_audit_activation
  ON public.manual_subscription_audit_logs(activation_id);
CREATE INDEX IF NOT EXISTS idx_manual_subscription_audit_created_at
  ON public.manual_subscription_audit_logs(created_at);

ALTER TABLE public.manual_subscription_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_subscription_audit_logs ENABLE ROW LEVEL SECURITY;
