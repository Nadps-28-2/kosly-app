-- ============================================================================
-- Task 2: Row Level Security (RLS) & Access Control Policies for InsForge
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managed_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;

-- Helper function: Check if account belongs to current authenticated user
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

-- 1. Policies for accounts
CREATE POLICY accounts_owner_policy ON public.accounts
    FOR ALL
    USING (owner_user_id = auth.uid())
    WITH CHECK (owner_user_id = auth.uid());

-- 2. Policies for properties
CREATE POLICY properties_owner_policy ON public.properties
    FOR ALL
    USING (public.auth_user_owns_account(account_id))
    WITH CHECK (public.auth_user_owns_account(account_id));

-- 3. Policies for rooms (via properties)
CREATE POLICY rooms_owner_policy ON public.rooms
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = rooms.property_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = rooms.property_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 4. Policies for tenants (via rooms -> properties)
CREATE POLICY tenants_owner_policy ON public.tenants
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.rooms r
            JOIN public.properties p ON p.id = r.property_id
            WHERE r.id = tenants.room_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.rooms r
            JOIN public.properties p ON p.id = r.property_id
            WHERE r.id = tenants.room_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 5. Policies for invoices (via tenants -> rooms -> properties)
CREATE POLICY invoices_owner_policy ON public.invoices
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.tenants t
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE t.id = invoices.tenant_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.tenants t
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE t.id = invoices.tenant_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 6. Policies for payments (via invoices -> tenants -> rooms -> properties)
CREATE POLICY payments_owner_policy ON public.payments
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.invoices i
            JOIN public.tenants t ON t.id = i.tenant_id
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE i.id = payments.invoice_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.invoices i
            JOIN public.tenants t ON t.id = i.tenant_id
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE i.id = payments.invoice_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 7. Policies for maintenance_notes (via properties)
CREATE POLICY maintenance_owner_policy ON public.maintenance_notes
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = maintenance_notes.property_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.properties p
            WHERE p.id = maintenance_notes.property_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 8. Policies for managed_invoices (via tenants -> rooms -> properties)
CREATE POLICY managed_invoices_owner_policy ON public.managed_invoices
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.tenants t
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE t.id = managed_invoices.tenant_id
              AND public.auth_user_owns_account(p.account_id)
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.tenants t
            JOIN public.rooms r ON r.id = t.room_id
            JOIN public.properties p ON p.id = r.property_id
            WHERE t.id = managed_invoices.tenant_id
              AND public.auth_user_owns_account(p.account_id)
        )
    );

-- 9. Policies for subscription_payments (via accounts)
CREATE POLICY subscription_payments_owner_policy ON public.subscription_payments
    FOR ALL
    USING (public.auth_user_owns_account(account_id))
    WITH CHECK (public.auth_user_owns_account(account_id));
