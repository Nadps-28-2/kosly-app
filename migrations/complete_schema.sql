-- ============================================================================
-- Complete Kosly SaaS Database Migration for InsForge
-- Run this entire script in the InsForge Dashboard -> SQL Editor
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Accounts table
CREATE TABLE IF NOT EXISTS public.accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nama_pemilik TEXT NOT NULL,
    email TEXT NOT NULL,
    no_wa TEXT NOT NULL,
    plan_status TEXT NOT NULL DEFAULT 'trial' CHECK (plan_status IN ('trial', 'aktif', 'tenggang', 'read_only')),
    trial_ends_at TIMESTAMPTZ NOT NULL,
    subscription_ends_at TIMESTAMPTZ,
    read_only_since TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Properties table
CREATE TABLE IF NOT EXISTS public.properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    nama_kos TEXT NOT NULL,
    alamat TEXT NOT NULL,
    tanggal_jatuh_tempo_default INTEGER NOT NULL DEFAULT 10,
    mode_jatuh_tempo TEXT NOT NULL DEFAULT 'serentak',
    theme TEXT NOT NULL DEFAULT 'light',
    onboarding JSONB NOT NULL DEFAULT '{"isiNamaKos": false, "tambahKamar": false, "tambahPenghuni": false, "lihatTagihanPertama": false, "dismissed": false}'::jsonb,
    aturan_denda JSONB NOT NULL DEFAULT '{"aktif": false, "jenis": "nominal_per_hari", "nilai": 10000, "mulaiSetelahHari": 3}'::jsonb,
    template_wa TEXT NOT NULL DEFAULT 'Halo Kak {nama}, tagihan sewa kamar {kamar} untuk periode {periode} sebesar {nominal} telah jatuh tempo pada {jatuh_tempo}. Mohon segera melakukan pembayaran. Terima kasih.'
);

-- 3. Rooms table
CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    nomor TEXT NOT NULL,
    harga NUMERIC(12,2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'kosong' CHECK (status IN ('terisi', 'kosong', 'perawatan')),
    catatan TEXT
);

-- 4. Tenants table
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    nama TEXT NOT NULL,
    no_wa TEXT NOT NULL,
    tgl_masuk DATE NOT NULL DEFAULT CURRENT_DATE,
    hari_jatuh_tempo INTEGER NOT NULL CHECK (hari_jatuh_tempo BETWEEN 1 AND 31),
    durasi_sewa_default INTEGER NOT NULL DEFAULT 1 CHECK (durasi_sewa_default IN (1, 3, 6, 12)),
    tgl_keluar DATE,
    catatan TEXT
);

-- 5. Invoices table
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    periode TEXT NOT NULL,
    nominal_sewa NUMERIC(12,2) NOT NULL DEFAULT 0,
    denda NUMERIC(12,2) NOT NULL DEFAULT 0,
    denda_disesuaikan_manual BOOLEAN NOT NULL DEFAULT FALSE,
    jatuh_tempo DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'belum_bayar' CHECK (status IN ('belum_bayar', 'lunas', 'terlambat')),
    catatan_penyesuaian TEXT,
    CONSTRAINT unique_tenant_periode UNIQUE (tenant_id, periode)
);

-- 6. Payments table
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    tanggal_bayar DATE NOT NULL DEFAULT CURRENT_DATE,
    nominal NUMERIC(12,2) NOT NULL DEFAULT 0,
    metode TEXT NOT NULL CHECK (metode IN ('transfer', 'tunai')),
    bukti_url TEXT,
    bukti_nama TEXT
);

-- 7. Maintenance Notes table
CREATE TABLE IF NOT EXISTS public.maintenance_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    room_id UUID REFERENCES public.rooms(id) ON DELETE SET NULL,
    lokasi_label TEXT NOT NULL,
    judul TEXT NOT NULL,
    deskripsi TEXT NOT NULL,
    tanggal_dilaporkan DATE NOT NULL DEFAULT CURRENT_DATE,
    status TEXT NOT NULL DEFAULT 'dilaporkan' CHECK (status IN ('dilaporkan', 'diproses', 'selesai')),
    biaya NUMERIC(12,2),
    foto_url TEXT,
    foto_nama TEXT
);

-- 8. Managed Invoices table
CREATE TABLE IF NOT EXISTS public.managed_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number TEXT NOT NULL,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    periode TEXT NOT NULL,
    siklus_sewa TEXT NOT NULL DEFAULT 'bulanan' CHECK (siklus_sewa IN ('bulanan', '3_bulanan', '6_bulanan', 'tahunan')),
    harga_sewa_dasar NUMERIC(12,2) NOT NULL DEFAULT 0,
    biaya_tambahan_label TEXT,
    biaya_tambahan NUMERIC(12,2) NOT NULL DEFAULT 0,
    diskon NUMERIC(12,2) NOT NULL DEFAULT 0,
    total_tagihan NUMERIC(12,2) NOT NULL DEFAULT 0,
    jatuh_tempo DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'BELUM_LUNAS' CHECK (status IN ('BELUM_LUNAS', 'JATUH_TEMPO', 'LUNAS')),
    receipt_number TEXT,
    receipt_tanggal_bayar DATE,
    receipt_metode TEXT,
    receipt_nominal NUMERIC(12,2)
);

-- 9. Subscription Payments table
CREATE TABLE IF NOT EXISTS public.subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    midtrans_order_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL,
    metode TEXT NOT NULL,
    nominal NUMERIC(12,2) NOT NULL,
    snap_token TEXT,
    expires_at TIMESTAMPTZ,
    dibayar_pada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    periode_ditambah TEXT NOT NULL,
    applied_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_properties_account ON public.properties(account_id);
CREATE INDEX IF NOT EXISTS idx_rooms_property ON public.rooms(property_id);
CREATE INDEX IF NOT EXISTS idx_tenants_room ON public.tenants(room_id);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_periode ON public.invoices(tenant_id, periode);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_property ON public.maintenance_notes(property_id);
CREATE INDEX IF NOT EXISTS idx_managed_invoices_tenant ON public.managed_invoices(tenant_id);

-- ============================================================================
-- Row Level Security (RLS) & Policies
-- ============================================================================

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managed_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.auth_user_owns_account(acc_id UUID)
RETURNS BOOLEAN
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.accounts
        WHERE id = acc_id AND owner_user_id = auth.uid()
    );
END;
$$ LANGUAGE plpgsql;

CREATE POLICY accounts_owner_policy ON public.accounts FOR ALL USING (owner_user_id = auth.uid()) WITH CHECK (owner_user_id = auth.uid());
CREATE POLICY properties_owner_policy ON public.properties FOR ALL USING (public.auth_user_owns_account(account_id)) WITH CHECK (public.auth_user_owns_account(account_id));
CREATE POLICY rooms_owner_policy ON public.rooms FOR ALL USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = rooms.property_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = rooms.property_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY tenants_owner_policy ON public.tenants FOR ALL USING (EXISTS (SELECT 1 FROM public.rooms r JOIN public.properties p ON p.id = r.property_id WHERE r.id = tenants.room_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.rooms r JOIN public.properties p ON p.id = r.property_id WHERE r.id = tenants.room_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY invoices_owner_policy ON public.invoices FOR ALL USING (EXISTS (SELECT 1 FROM public.tenants t JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE t.id = invoices.tenant_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.tenants t JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE t.id = invoices.tenant_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY payments_owner_policy ON public.payments FOR ALL USING (EXISTS (SELECT 1 FROM public.invoices i JOIN public.tenants t ON t.id = i.tenant_id JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE i.id = payments.invoice_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.invoices i JOIN public.tenants t ON t.id = i.tenant_id JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE i.id = payments.invoice_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY maintenance_owner_policy ON public.maintenance_notes FOR ALL USING (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = maintenance_notes.property_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.properties p WHERE p.id = maintenance_notes.property_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY managed_invoices_owner_policy ON public.managed_invoices FOR ALL USING (EXISTS (SELECT 1 FROM public.tenants t JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE t.id = managed_invoices.tenant_id AND public.auth_user_owns_account(p.account_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.tenants t JOIN public.rooms r ON r.id = t.room_id JOIN public.properties p ON p.id = r.property_id WHERE t.id = managed_invoices.tenant_id AND public.auth_user_owns_account(p.account_id)));
CREATE POLICY subscription_payments_owner_policy ON public.subscription_payments FOR ALL USING (public.auth_user_owns_account(account_id)) WITH CHECK (public.auth_user_owns_account(account_id));

-- ============================================================================
-- Triggers & Business Rules
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_room_limit_func()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    room_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO room_count
    FROM public.rooms
    WHERE property_id = NEW.property_id;

    IF room_count >= 40 THEN
        RAISE EXCEPTION 'Batas maksimal 40 kamar per kos telah tercapai.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_room_limit ON public.rooms;
CREATE TRIGGER enforce_room_limit
    BEFORE INSERT ON public.rooms
    FOR EACH ROW
    EXECUTE FUNCTION public.check_room_limit_func();
