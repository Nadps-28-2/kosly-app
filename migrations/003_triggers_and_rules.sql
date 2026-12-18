-- ============================================================================
-- Task 3: Triggers and Business Rule Enforcement (Room Limit & Late Fine Rules)
-- ============================================================================

-- Function: Enforce maximum 40 rooms per property/account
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

-- Trigger: Before insert on rooms
DROP TRIGGER IF EXISTS enforce_room_limit ON public.rooms;
CREATE TRIGGER enforce_room_limit
    BEFORE INSERT ON public.rooms
    FOR EACH ROW
    EXECUTE FUNCTION public.check_room_limit_func();
