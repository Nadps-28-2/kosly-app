ALTER TABLE public.properties
ADD COLUMN IF NOT EXISTS onboarding JSONB NOT NULL DEFAULT '{"isiNamaKos": false, "tambahKamar": false, "tambahPenghuni": false, "lihatTagihanPertama": false, "dismissed": false}'::jsonb;
