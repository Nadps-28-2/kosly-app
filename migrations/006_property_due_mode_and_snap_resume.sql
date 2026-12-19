ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS mode_jatuh_tempo TEXT,
  ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'light';

UPDATE public.properties
SET mode_jatuh_tempo = 'tanggal_masuk'
WHERE mode_jatuh_tempo IS NULL;

ALTER TABLE public.properties
  ALTER COLUMN mode_jatuh_tempo SET DEFAULT 'serentak',
  ALTER COLUMN mode_jatuh_tempo SET NOT NULL;

ALTER TABLE public.subscription_payments
  ADD COLUMN IF NOT EXISTS snap_token TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
