-- ============================================================================
-- Migration 0002: Row Level Security (RLS), Role Guard & Anti-Escalation
-- Project: classroom-quiz (Module M2)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Enable RLS on ALL 9 tables
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.question_items enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_items enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.flashcard_progress enable row level security;

-- ----------------------------------------------------------------------------
-- 2. Revoke direct anon privileges on ALL 9 tables
-- ----------------------------------------------------------------------------

revoke all on table public.profiles from anon;
revoke all on table public.classes from anon;
revoke all on table public.class_members from anon;
revoke all on table public.question_items from anon;
revoke all on table public.assignments from anon;
revoke all on table public.assignment_items from anon;
revoke all on table public.attempts from anon;
revoke all on table public.attempt_answers from anon;
revoke all on table public.flashcard_progress from anon;

-- ----------------------------------------------------------------------------
-- 3. Security Helper Functions (SECURITY DEFINER to avoid RLS recursion)
-- ----------------------------------------------------------------------------

create or replace function public.is_teacher(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = uid
      and p.role = 'teacher'
      and (
        uid = auth.uid()
        or coalesce(current_setting('request.jwt.claim.role', true), '') in ('', 'service_role')
      )
  );
$$;

create or replace function public.is_class_teacher(p_class_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = p_class_id
      and c.teacher_id = p_uid
      and (
        p_uid = auth.uid()
        or coalesce(current_setting('request.jwt.claim.role', true), '') in ('', 'service_role')
      )
  );
$$;

create or replace function public.is_active_class_member(p_class_id uuid, p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.class_members cm
    where cm.class_id = p_class_id
      and cm.student_id = p_uid
      and cm.status = 'active'
      and (
        p_uid = auth.uid()
        or coalesce(current_setting('request.jwt.claim.role', true), '') in ('', 'service_role')
      )
  );
$$;

revoke all on function public.is_teacher(uuid) from public, anon;
grant execute on function public.is_teacher(uuid) to authenticated, service_role;

revoke all on function public.is_class_teacher(uuid, uuid) from public, anon;
grant execute on function public.is_class_teacher(uuid, uuid) to authenticated, service_role;

revoke all on function public.is_active_class_member(uuid, uuid) from public, anon;
grant execute on function public.is_active_class_member(uuid, uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 4. Anti-Privilege-Escalation Trigger on public.profiles
-- ----------------------------------------------------------------------------

create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role
     and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Changing profile role is forbidden'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_profiles_prevent_role_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_role_escalation();

-- ----------------------------------------------------------------------------
-- 5. RLS Policies
-- ----------------------------------------------------------------------------

-- 5.1 public.profiles
create policy "profiles_select_self"
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_select_teacher_enrolled_students"
  on public.profiles
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.class_members cm
      where cm.student_id = profiles.id
        and public.is_class_teacher(cm.class_id, auth.uid())
    )
  );

create policy "profiles_insert_self_student_only"
  on public.profiles
  for insert
  to authenticated
  with check (id = auth.uid() and role = 'student');

create policy "profiles_update_self"
  on public.profiles
  for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 5.2 public.classes
create policy "classes_teacher_select"
  on public.classes
  for select
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "classes_teacher_insert"
  on public.classes
  for insert
  to authenticated
  with check (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "classes_teacher_update"
  on public.classes
  for update
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()))
  with check (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "classes_teacher_delete"
  on public.classes
  for delete
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "classes_student_select_enrolled"
  on public.classes
  for select
  to authenticated
  using (public.is_active_class_member(id, auth.uid()));

-- 5.3 public.class_members
-- Note: Joining a class via join_code is mediated by server Route Handler / service_role
-- so students cannot enumerate classes or join arbitrary class_ids directly.
create policy "class_members_teacher_select"
  on public.class_members
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "class_members_teacher_update"
  on public.class_members
  for update
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  )
  with check (
    public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "class_members_teacher_delete"
  on public.class_members
  for delete
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "class_members_student_select_own"
  on public.class_members
  for select
  to authenticated
  using (student_id = auth.uid());

-- 5.4 public.question_items
-- Strict teacher-only access: ZERO student or anon policies.
create policy "question_items_teacher_select"
  on public.question_items
  for select
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "question_items_teacher_insert"
  on public.question_items
  for insert
  to authenticated
  with check (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "question_items_teacher_update"
  on public.question_items
  for update
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()))
  with check (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

create policy "question_items_teacher_delete"
  on public.question_items
  for delete
  to authenticated
  using (teacher_id = auth.uid() and public.is_teacher(auth.uid()));

-- 5.5 public.assignments
create policy "assignments_teacher_select"
  on public.assignments
  for select
  to authenticated
  using (
    teacher_id = auth.uid()
    and public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "assignments_teacher_insert"
  on public.assignments
  for insert
  to authenticated
  with check (
    teacher_id = auth.uid()
    and public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "assignments_teacher_update"
  on public.assignments
  for update
  to authenticated
  using (
    teacher_id = auth.uid()
    and public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  )
  with check (
    teacher_id = auth.uid()
    and public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "assignments_teacher_delete"
  on public.assignments
  for delete
  to authenticated
  using (
    teacher_id = auth.uid()
    and public.is_teacher(auth.uid())
    and public.is_class_teacher(class_id, auth.uid())
  );

create policy "assignments_student_select_published"
  on public.assignments
  for select
  to authenticated
  using (
    is_published = true
    and public.is_active_class_member(class_id, auth.uid())
  );

-- 5.6 public.assignment_items
-- Strict teacher-only access: ZERO direct student or anon SELECT policy.
-- Students read sanitized public columns ONLY through public.get_assignment_public_items()
-- or verified server Route Handlers, preventing answer_payload_snapshot leakage.
create policy "assignment_items_teacher_select"
  on public.assignment_items
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_items.assignment_id
        and a.teacher_id = auth.uid()
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

create policy "assignment_items_teacher_insert"
  on public.assignment_items
  for insert
  to authenticated
  with check (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_items.assignment_id
        and a.teacher_id = auth.uid()
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

create policy "assignment_items_teacher_update"
  on public.assignment_items
  for update
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_items.assignment_id
        and a.teacher_id = auth.uid()
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  )
  with check (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_items.assignment_id
        and a.teacher_id = auth.uid()
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

create policy "assignment_items_teacher_delete"
  on public.assignment_items
  for delete
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_items.assignment_id
        and a.teacher_id = auth.uid()
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

-- 5.7 public.attempts
-- Read-only for authenticated users; ALL writes happen exclusively via Server API / service_role RPC.
create policy "attempts_student_select_own"
  on public.attempts
  for select
  to authenticated
  using (student_id = auth.uid());

create policy "attempts_teacher_select_class"
  on public.attempts
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = attempts.assignment_id
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

-- 5.8 public.attempt_answers
-- Read-only for authenticated users; ALL writes happen exclusively via Server API / service_role RPC.
create policy "attempt_answers_student_select_own"
  on public.attempt_answers
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.attempts att
      where att.id = attempt_answers.attempt_id
        and att.student_id = auth.uid()
    )
  );

create policy "attempt_answers_teacher_select_class"
  on public.attempt_answers
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.attempts att
      join public.assignments a on a.id = att.assignment_id
      where att.id = attempt_answers.attempt_id
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );

-- 5.9 public.flashcard_progress
-- Read-only for authenticated users; writes are server-mediated via service_role for authoritative SRS.
create policy "flashcard_progress_student_select_own"
  on public.flashcard_progress
  for select
  to authenticated
  using (student_id = auth.uid());

create policy "flashcard_progress_teacher_select_class"
  on public.flashcard_progress
  for select
  to authenticated
  using (
    public.is_teacher(auth.uid())
    and exists (
      select 1
      from public.assignment_items ai
      join public.assignments a on a.id = ai.assignment_id
      where ai.id = flashcard_progress.assignment_item_id
        and public.is_class_teacher(a.class_id, auth.uid())
    )
  );
