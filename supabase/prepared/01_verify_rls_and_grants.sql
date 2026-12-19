-- PREPARED (DO NOT APPLY BLINDLY)
-- Purpose: verify RLS and privilege invariants for live tenant data.
-- Safe to run as a read-only audit query in Supabase SQL editor.

-- 1) RLS enabled/forced flags for critical tables
select
  n.nspname as schema,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'libraries', 'library_settings', 'library_users', 'members', 'seats',
    'receipts', 'expenses', 'admission_requests', 'subscription_requests',
    'library_notes', 'audit_logs', 'rate_limits'
  )
order by c.relname;

-- 2) Grants that would be dangerous for anon/authenticated
select
  table_schema,
  table_name,
  grantee,
  privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
  and table_name in (
    'libraries', 'library_settings', 'library_users', 'members', 'seats',
    'receipts', 'expenses', 'admission_requests', 'subscription_requests',
    'library_notes', 'audit_logs', 'rate_limits'
  )
order by table_name, grantee, privilege_type;

-- 3) Policies currently present
select schemaname, tablename, policyname, permissive, roles, cmd
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
