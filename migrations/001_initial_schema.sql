-- ============================================================================
-- Task 1: Database Schema Migration for Kosly SaaS (PostgreSQL / InsForge)
-- Compliant with PRD v1 and app architecture
-- ============================================================================

-- Enable UUID extension if not enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Accounts table (Pemilik Kos / User Account)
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

-- 2. Properties table (Profil Kos & Aturan Denda)
CREATE TABLE IF NOT EXISTS public.properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    nama_kos TEXT NOT NULL,
    alamat TEXT NOT NULL,
    aturan_denda JSONB NOT NULL DEFAULT '{"aktif": false, "jenis": "nominal_per_hari", "nilai": 10000, "mulaiSetelahHari": 3}'::jsonb,
    template_wa TEXT NOT NULL DEFAULT 'Halo Kak {nama}, tagihan sewa kamar {kamar} untuk periode {periode} sebesar {nominal} telah jatuh tempo pada {jatuh_tempo}. Mohon segera melakukan pembayaran. Terima kasih.'
);

-- 3. Rooms table (Kamar Kos, max 40 per account enforced via app/trigger)
CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
    nomor TEXT NOT NULL,
    harga NUMERIC(12,2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'kosong' CHECK (status IN ('terisi', 'kosong', 'perawatan')),
    catatan TEXT
);

-- 4. Tenants table (Penghuni Kos)
CREATE TABLE IF NOT EXISTS public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    nama TEXT NOT NULL,
    no_wa TEXT NOT NULL,
    tgl_masuk DATE NOT NULL DEFAULT CURRENT_DATE,
    hari_jatuh_tempo INTEGER NOT NULL CHECK (hari_jatuh_tempo BETWEEN 1 AND 31),
    tgl_keluar DATE,
    catatan TEXT
);

-- 5. Invoices table (Tagihan Bulanan Otomatis)
CREATE TABLE IF NOT EXISTS public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    periode TEXT NOT NULL, -- Format YYYY-MM
    nominal_sewa NUMERIC(12,2) NOT NULL DEFAULT 0,
    denda NUMERIC(12,2) NOT NULL DEFAULT 0,
    denda_disesuaikan_manual BOOLEAN NOT NULL DEFAULT FALSE,
    jatuh_tempo DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'belum_bayar' CHECK (status IN ('belum_bayar', 'lunas', 'terlambat')),
    catatan_penyesuaian TEXT,
    CONSTRAINT unique_tenant_periode UNIQUE (tenant_id, periode)
);

-- 6. Payments table (Pencatatan Pembayaran Tagihan)
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
    tanggal_bayar DATE NOT NULL DEFAULT CURRENT_DATE,
    nominal NUMERIC(12,2) NOT NULL DEFAULT 0,
    metode TEXT NOT NULL CHECK (metode IN ('transfer', 'tunai')),
    bukti_url TEXT,
    bukti_nama TEXT
);

-- 7. Maintenance Notes table (Catatan Perawatan / Kerusakan)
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

-- 8. Managed Invoices table (Tagihan Fleksibel & Kwitansi Digital)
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

-- 9. Subscription Payments table (Midtrans Langganan Pemilik Kos)
CREATE TABLE IF NOT EXISTS public.subscription_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    midtrans_order_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL,
    metode TEXT NOT NULL,
    nominal NUMERIC(12,2) NOT NULL,
    dibayar_pada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    periode_ditambah TEXT NOT NULL,
    applied_at TIMESTAMPTZ
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_properties_account ON public.properties(account_id);
CREATE INDEX IF NOT EXISTS idx_rooms_property ON public.rooms(property_id);
CREATE INDEX IF NOT EXISTS idx_tenants_room ON public.tenants(room_id);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_periode ON public.invoices(tenant_id, periode);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_property ON public.maintenance_notes(property_id);
CREATE INDEX IF NOT EXISTS idx_managed_invoices_tenant ON public.managed_invoices(tenant_id);
