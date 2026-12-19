-- ============================================================================
-- Migration 0005: Defense-in-depth — revoke unused DDL-like grants from authenticated
-- Project: classroom-quiz
-- ============================================================================

revoke truncate, references, trigger on all tables in schema public from authenticated;
