ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS durasi_sewa_default INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tenants_durasi_sewa_default_check'
      AND conrelid = 'public.tenants'::regclass
  ) THEN
    ALTER TABLE public.tenants
      ADD CONSTRAINT tenants_durasi_sewa_default_check
      CHECK (durasi_sewa_default IN (1, 3, 6, 12));
  END IF;
END $$;
