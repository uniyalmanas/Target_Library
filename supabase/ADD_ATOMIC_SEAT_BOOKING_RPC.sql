-- Atomic Seat Booking RPC for KaroPadhai / LibraryOS
-- Prevents concurrent double-booking of the same seat & overlapping shift/date range
-- by acquiring a row-level lock (SELECT ... FOR UPDATE) + advisory xact lock before inserting.
-- Safe to apply: adds a new function only; does NOT alter existing tables or rows.

CREATE OR REPLACE FUNCTION public._shift_minutes_pair(
  p_shift TEXT,
  p_shifts_config JSONB
)
RETURNS TABLE(start_min INT, end_min INT)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item JSONB;
  v_start TEXT;
  v_end TEXT;
  v_s INT;
  v_e INT;
BEGIN
  IF p_shift IS NULL OR p_shift = '' THEN
    RETURN;
  END IF;

  -- Legacy built-in shift fallbacks
  IF p_shift = 'morning' THEN
    start_min := 360; end_min := 840; RETURN NEXT; RETURN;
  ELSIF p_shift = 'evening' THEN
    start_min := 840; end_min := 1440; RETURN NEXT; RETURN;
  ELSIF p_shift = 'night' THEN
    start_min := 1200; end_min := 1800; RETURN NEXT; RETURN;
  END IF;

  IF p_shifts_config IS NOT NULL AND jsonb_typeof(p_shifts_config) = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_shifts_config)
    LOOP
      IF v_item->>'id' = p_shift THEN
        v_start := COALESCE(v_item->>'start_time', '06:00');
        v_end := COALESCE(v_item->>'end_time', '14:00');
        v_s := split_part(v_start, ':', 1)::INT * 60 + split_part(v_start, ':', 2)::INT;
        v_e := split_part(v_end, ':', 1)::INT * 60 + split_part(v_end, ':', 2)::INT;
        IF v_e <= v_s THEN
          v_e := v_e + 1440;
        END IF;
        start_min := v_s;
        end_min := v_e;
        RETURN NEXT;
        RETURN;
      END IF;
    END LOOP;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public._shifts_clash(
  p_shift_a TEXT,
  p_shift_b TEXT,
  p_shifts_config JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  a_s INT; a_e INT;
  b_s INT; b_e INT;
BEGIN
  IF p_shift_a IS NULL OR p_shift_b IS NULL THEN
    RETURN FALSE;
  END IF;
  IF p_shift_a = p_shift_b THEN
    RETURN TRUE;
  END IF;

  SELECT start_min, end_min INTO a_s, a_e FROM public._shift_minutes_pair(p_shift_a, p_shifts_config) LIMIT 1;
  SELECT start_min, end_min INTO b_s, b_e FROM public._shift_minutes_pair(p_shift_b, p_shifts_config) LIMIT 1;

  IF a_s IS NULL OR b_s IS NULL THEN
    RETURN FALSE;
  END IF;

  RETURN (a_s < b_e AND b_s < a_e)
      OR ((a_s + 1440) < b_e AND b_s < (a_e + 1440))
      OR (a_s < (b_e + 1440) AND (b_s + 1440) < a_e);
END;
$$;

CREATE OR REPLACE FUNCTION public.book_seat_atomic(
  p_library_id UUID,
  p_seat_id BIGINT,
  p_student_id BIGINT,
  p_subscription_type TEXT,
  p_shift_type TEXT,
  p_has_sheet BOOLEAN,
  p_amount_paid NUMERIC,
  p_expected_amount NUMERIC,
  p_fee_note TEXT,
  p_payment_mode TEXT,
  p_utr_number TEXT,
  p_start_date DATE,
  p_end_date DATE,
  p_is_floating BOOLEAN DEFAULT FALSE,
  p_shifts_config JSONB DEFAULT '[]'::JSONB
)
RETURNS public.receipts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_conflict RECORD;
  v_inserted public.receipts%ROWTYPE;
BEGIN
  IF NOT p_is_floating THEN
    -- Serialize concurrent bookings for the same (library_id, seat_id)
    PERFORM pg_advisory_xact_lock(hashtext(p_library_id::TEXT || ':' || p_seat_id::TEXT));
    PERFORM 1 FROM public.seats WHERE seat_id = p_seat_id AND library_id = p_library_id FOR UPDATE;

    -- Check overlapping non-vacated, non-cancelled receipts
    FOR v_conflict IN
      SELECT r.receipt_no, r.subscription_type, r.shift_type, m.name AS member_name
      FROM public.receipts r
      LEFT JOIN public.members m ON m.student_id = r.student_id
      WHERE r.library_id = p_library_id
        AND r.seat_id = p_seat_id
        AND r.is_vacated IS DISTINCT FROM TRUE
        AND COALESCE(r.is_cancelled, FALSE) = FALSE
        AND r.shift_type IS DISTINCT FROM 'floating'
        AND r.start_date <= p_end_date
        AND r.end_date >= p_start_date
        AND NOT EXISTS (
          SELECT 1
          FROM public.receipts r_latest
          WHERE r_latest.library_id = r.library_id
            AND r_latest.seat_id = r.seat_id
            AND r_latest.student_id = r.student_id
            AND r_latest.shift_type IS DISTINCT FROM 'floating'
            AND r_latest.receipt_no > r.receipt_no
            AND (r_latest.is_vacated IS TRUE OR COALESCE(r_latest.is_cancelled, FALSE) IS TRUE)
        )
    LOOP
      IF v_conflict.subscription_type = 'full_day'
         OR p_subscription_type = 'full_day'
         OR public._shifts_clash(v_conflict.shift_type, p_shift_type, p_shifts_config) THEN
        RAISE EXCEPTION 'SEAT_CONFLICT: Seat is already occupied% for overlapping dates/shift.',
          CASE WHEN v_conflict.member_name IS NOT NULL THEN ' by ' || v_conflict.member_name ELSE '' END
          USING ERRCODE = 'P0001';
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.receipts (
    library_id,
    student_id,
    seat_id,
    subscription_type,
    shift_type,
    has_sheet,
    amount_paid,
    expected_amount,
    fee_note,
    payment_mode,
    utr_number,
    start_date,
    end_date
  )
  VALUES (
    p_library_id,
    p_student_id,
    p_seat_id,
    p_subscription_type,
    CASE WHEN p_subscription_type = 'half_day' THEN p_shift_type ELSE NULL END,
    COALESCE(p_has_sheet, FALSE),
    p_amount_paid,
    p_expected_amount,
    NULLIF(BTRIM(COALESCE(p_fee_note, '')), ''),
    CASE WHEN p_payment_mode = 'online' THEN 'online' ELSE 'cash' END,
    NULLIF(BTRIM(COALESCE(p_utr_number, '')), ''),
    p_start_date,
    p_end_date
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.book_seat_atomic(UUID, BIGINT, BIGINT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, DATE, DATE, BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_seat_atomic(UUID, BIGINT, BIGINT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, TEXT, TEXT, TEXT, DATE, DATE, BOOLEAN, JSONB) TO service_role;
