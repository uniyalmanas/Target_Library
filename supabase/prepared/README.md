# Prepared SQL (review before running)

These scripts were prepared during the production-readiness hardening pass.

- **Do not apply automatically.**
- **Do not run against live data without a backup.**
- Run the read-only verification scripts first.
- Apply schema/constraint changes only during a maintenance window after reviewing results.

Files:
- `01_verify_rls_and_grants.sql` — read-only RLS/grant/policy audit.
- `02_check_seat_overlaps.sql` — read-only overlap detection; contains a commented constraint template.
- `03_expenses_schema_alignment.sql` — idempotent schema alignment for `expenses`.
