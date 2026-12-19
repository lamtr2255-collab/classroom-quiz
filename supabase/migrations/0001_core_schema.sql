-- ============================================================================
-- Migration 0001: Core Schema (9 normalized tables, enums, triggers, indexes)
-- Project: classroom-quiz (Module M2)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Domain Enums
-- ----------------------------------------------------------------------------

create type public.user_role as enum (
  'teacher',
  'student'
);

create type public.question_item_type as enum (
  'mcq',
  'true_false',
  'fill_blank',
  'flashcard'
);

create type public.question_difficulty as enum (
  'easy',
  'medium',
  'hard'
);

create type public.assignment_mode as enum (
  'practice',
  'exam',
  'flashcard_deck',
  'mixed'
);

create type public.show_answer_policy as enum (
  'immediate',
  'after_submit',
  'after_due'
);

create type public.attempt_status as enum (
  'in_progress',
  'submitted',
  'expired'
);

create type public.flashcard_rating as enum (
  'again',
  'hard',
  'mastered'
);

create type public.class_member_status as enum (
  'active',
  'removed'
);

-- ----------------------------------------------------------------------------
-- 2. Shared updated_at Trigger Function
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Core Tables (9 normalized tables)
-- ----------------------------------------------------------------------------

-- 3.1 profiles (owned by modules/auth)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.user_role not null default 'student',
  full_name text not null,
  student_code text,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3.2 classes (owned by modules/classes)
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  subject text not null default '',
  join_code text not null unique,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_classes_join_code_len check (char_length(join_code) = 6)
);

-- 3.3 class_members (owned by modules/classes)
create table public.class_members (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.class_member_status not null default 'active',
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

-- 3.4 question_items (owned by modules/question-bank)
create table public.question_items (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null default '',
  tags text[] not null default '{}',
  difficulty public.question_difficulty not null default 'medium',
  item_type public.question_item_type not null,
  prompt text not null,
  public_payload jsonb not null default '{}'::jsonb,
  answer_payload jsonb not null,
  explanation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_question_true_false_no_explanation check (item_type <> 'true_false' or explanation is null),
  constraint chk_question_flashcard_no_explanation check (item_type <> 'flashcard' or explanation is null)
);

-- 3.5 assignments (owned by modules/assignments)
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  mode public.assignment_mode not null default 'practice',
  time_limit_min integer check (time_limit_min is null or time_limit_min > 0),
  max_attempts integer check (max_attempts is null or max_attempts > 0),
  due_at timestamptz,
  show_answer_policy public.show_answer_policy not null default 'after_submit',
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3.6 assignment_items (immutable question snapshots; owned by modules/assignments)
create table public.assignment_items (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  source_item_id uuid references public.question_items(id) on delete set null,
  order_index integer not null check (order_index >= 0),
  points numeric(6,2) not null default 1.00 check (points >= 0),
  item_type public.question_item_type not null,
  prompt_snapshot text not null,
  public_payload_snapshot jsonb not null default '{}'::jsonb,
  answer_payload_snapshot jsonb not null,
  explanation_snapshot text,
  created_at timestamptz not null default now(),
  unique (assignment_id, order_index),
  constraint chk_snapshot_true_false_no_explanation check (item_type <> 'true_false' or explanation_snapshot is null),
  constraint chk_snapshot_flashcard_no_explanation check (item_type <> 'flashcard' or explanation_snapshot is null),
  constraint chk_snapshot_flashcard_zero_points check (item_type <> 'flashcard' or points = 0)
);

-- 3.7 attempts (owned by modules/attempts via server/RPC)
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  attempt_number integer not null default 1 check (attempt_number > 0),
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score_10 numeric(4,2) check (score_10 is null or (score_10 >= 0 and score_10 <= 10)),
  earned_points numeric(8,2) not null default 0 check (earned_points >= 0),
  max_points numeric(8,2) not null default 0 check (max_points >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  total_count integer not null default 0 check (total_count >= 0),
  time_spent_sec integer not null default 0 check (time_spent_sec >= 0),
  unique (assignment_id, student_id, attempt_number)
);

-- 3.8 attempt_answers (owned by modules/attempts via server/RPC)
create table public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  assignment_item_id uuid not null references public.assignment_items(id) on delete cascade,
  response_json jsonb not null,
  is_correct boolean not null default false,
  points_awarded numeric(6,2) not null default 0 check (points_awarded >= 0),
  answered_at timestamptz not null default now(),
  unique (attempt_id, assignment_item_id)
);

-- 3.9 flashcard_progress (owned by modules/flashcard-srs)
create table public.flashcard_progress (
  student_id uuid not null references public.profiles(id) on delete cascade,
  assignment_item_id uuid not null references public.assignment_items(id) on delete cascade,
  box_level smallint not null default 1 check (box_level between 1 and 5),
  last_rating public.flashcard_rating not null,
  review_count integer not null default 1 check (review_count >= 1),
  mastered_at timestamptz,
  next_review_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (student_id, assignment_item_id)
);

-- ----------------------------------------------------------------------------
-- 4. BEFORE UPDATE Triggers (updated_at)
-- ----------------------------------------------------------------------------

create trigger trg_profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

create trigger trg_classes_set_updated_at
  before update on public.classes
  for each row
  execute function public.set_updated_at();

create trigger trg_question_items_set_updated_at
  before update on public.question_items
  for each row
  execute function public.set_updated_at();

create trigger trg_assignments_set_updated_at
  before update on public.assignments
  for each row
  execute function public.set_updated_at();

create trigger trg_flashcard_progress_set_updated_at
  before update on public.flashcard_progress
  for each row
  execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Performance Indexes (100-student classroom concurrency & analytics)
-- ----------------------------------------------------------------------------

-- profiles
create index idx_profiles_role on public.profiles (role);
create index idx_profiles_email on public.profiles (email);

-- classes
create index idx_classes_teacher_id on public.classes (teacher_id);
create index idx_classes_teacher_archived on public.classes (teacher_id, is_archived);

-- class_members
create index idx_class_members_student_status on public.class_members (student_id, status);
create index idx_class_members_class_status on public.class_members (class_id, status);

-- question_items
create index idx_question_items_teacher_type on public.question_items (teacher_id, item_type);
create index idx_question_items_teacher_topic on public.question_items (teacher_id, topic);
create index idx_question_items_teacher_difficulty on public.question_items (teacher_id, difficulty);
create index idx_question_items_tags_gin on public.question_items using gin (tags);

-- assignments
create index idx_assignments_class_published on public.assignments (class_id, is_published);
create index idx_assignments_teacher_id on public.assignments (teacher_id);
create index idx_assignments_due_at on public.assignments (due_at);

-- assignment_items
create index idx_assignment_items_assignment_order on public.assignment_items (assignment_id, order_index);
create index idx_assignment_items_source_item_id on public.assignment_items (source_item_id);
create index idx_assignment_items_assignment_type on public.assignment_items (assignment_id, item_type);

-- attempts
create index idx_attempts_assignment_student on public.attempts (assignment_id, student_id);
create index idx_attempts_student_status on public.attempts (student_id, status);
create index idx_attempts_assignment_status on public.attempts (assignment_id, status);
create index idx_attempts_submitted_at on public.attempts (submitted_at);

-- attempt_answers
create index idx_attempt_answers_attempt_id on public.attempt_answers (attempt_id);
create index idx_attempt_answers_assignment_item_id on public.attempt_answers (assignment_item_id);
create index idx_attempt_answers_item_correct on public.attempt_answers (assignment_item_id, is_correct);

-- flashcard_progress
create index idx_flashcard_progress_student_next_review on public.flashcard_progress (student_id, next_review_at);
create index idx_flashcard_progress_assignment_item_id on public.flashcard_progress (assignment_item_id);
create index idx_flashcard_progress_student_box on public.flashcard_progress (student_id, box_level);
