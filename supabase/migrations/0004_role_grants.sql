-- ============================================================================
-- Migration 0004: Explicit Role Table Grants (service_role & authenticated)
-- Project: classroom-quiz (Hotfix for live Supabase SQL Editor provisioning)
-- Keeps anon strictly revoked; RLS policies from 0002 enforce row-level rules.
-- ============================================================================

grant usage on schema public to authenticated, service_role;

-- 1. Server-side privileged role (used only inside verified Next.js Route Handlers)
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- 2. Authenticated role — least-privilege table grants (enforced by 0002 RLS)
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.classes to authenticated;
grant select, update, delete on table public.class_members to authenticated;
grant select, insert, update, delete on table public.question_items to authenticated;
grant select, insert, update, delete on table public.assignments to authenticated;
grant select, insert, update, delete on table public.assignment_items to authenticated;

-- Strictly read-only for authenticated users; all grading & SRS writes go via service_role / RPC
grant select on table public.attempts to authenticated;
grant select on table public.attempt_answers to authenticated;
grant select on table public.flashcard_progress to authenticated;

-- 3. Re-affirm zero direct anon privileges on all public tables
revoke all on all tables in schema public from anon;
