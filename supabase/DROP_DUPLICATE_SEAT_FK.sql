-- Drop legacy single-column FK receipts -> seats(seat_id) so PostgREST
-- only sees receipts_same_library_seat_fk(library_id, seat_id).
ALTER TABLE IF EXISTS receipts DROP CONSTRAINT IF EXISTS receipts_seat_id_fkey;
