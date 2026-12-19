-- ============================================================================
-- Migration 0003: Domain Integrity Triggers & Server-Authoritative RPCs
-- Project: classroom-quiz (Module M2)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Domain Invariant Trigger: Prevent Flashcard items in Exam assignments
-- ----------------------------------------------------------------------------

create or replace function public.prevent_flashcard_in_exam()
returns trigger
language plpgsql
as $$
declare
  v_mode public.assignment_mode;
begin
  if new.item_type = 'flashcard' then
    select a.mode
    into v_mode
    from public.assignments a
    where a.id = new.assignment_id;

    if v_mode = 'exam' then
      raise exception 'Flashcard items are not allowed in exam assignments'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_assignment_items_prevent_flashcard_in_exam
  before insert or update on public.assignment_items
  for each row
  execute function public.prevent_flashcard_in_exam();

create or replace function public.prevent_exam_mode_with_flashcards()
returns trigger
language plpgsql
as $$
begin
  if new.mode = 'exam' and old.mode is distinct from new.mode then
    if exists (
      select 1
      from public.assignment_items ai
      where ai.assignment_id = new.id
        and ai.item_type = 'flashcard'
    ) then
      raise exception 'Flashcard items are not allowed in exam assignments'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger trg_assignments_prevent_exam_mode_with_flashcards
  before update of mode on public.assignments
  for each row
  execute function public.prevent_exam_mode_with_flashcards();

-- ----------------------------------------------------------------------------
-- 2. Safe Public Items RPC (Strictly omits answer & explanation snapshots)
-- ----------------------------------------------------------------------------

create or replace function public.get_assignment_public_items(p_assignment_id uuid)
returns table (
  id uuid,
  assignment_id uuid,
  order_index integer,
  points numeric(6,2),
  item_type public.question_item_type,
  prompt_snapshot text,
  public_payload_snapshot jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_authorized boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  select exists (
    select 1
    from public.assignments a
    join public.classes c on c.id = a.class_id
    where a.id = p_assignment_id
      and (
        (a.teacher_id = v_uid and c.teacher_id = v_uid)
        or (
          a.is_published = true
          and exists (
            select 1
            from public.class_members cm
            where cm.class_id = a.class_id
              and cm.student_id = v_uid
              and cm.status = 'active'
          )
        )
      )
  )
  into v_authorized;

  if not v_authorized then
    raise exception 'Not authorized to access assignment items'
      using errcode = '42501';
  end if;

  return query
  select
    ai.id,
    ai.assignment_id,
    ai.order_index,
    ai.points,
    ai.item_type,
    ai.prompt_snapshot,
    ai.public_payload_snapshot
  from public.assignment_items ai
  where ai.assignment_id = p_assignment_id
  order by ai.order_index asc;
end;
$$;

revoke all on function public.get_assignment_public_items(uuid) from public, anon;
grant execute on function public.get_assignment_public_items(uuid) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 3. Atomic Server-Authoritative Grading Submission RPC (service_role ONLY)
-- ----------------------------------------------------------------------------
-- Locks the attempt row with FOR UPDATE, checks open status & PostgreSQL NOW()
-- deadline (+ grace seconds), validates item ownership, inserts attempt_answers
-- (unique constraint prevents duplicates), and updates the attempt atomically.
-- If ATTEMPT_TIME_EXPIRED is raised, the transaction rolls back cleanly so zero
-- late answers are committed; the server caller maps the error to HTTP 409/422.

create or replace function public.submit_graded_attempt(
  p_attempt_id uuid,
  p_answers jsonb,
  p_earned_points numeric,
  p_max_points numeric,
  p_score_10 numeric,
  p_correct_count integer,
  p_total_count integer,
  p_grace_seconds integer default 15
)
returns public.attempts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attempt public.attempts%rowtype;
  v_updated public.attempts%rowtype;
  v_time_limit_min integer;
  v_now timestamptz := now();
  v_grace_sec integer := greatest(0, coalesce(p_grace_seconds, 15));
  v_deadline timestamptz;
begin
  if p_answers is null or jsonb_typeof(p_answers) <> 'array' then
    raise exception 'INVALID_ANSWERS_PAYLOAD'
      using errcode = '22023';
  end if;

  select *
  into v_attempt
  from public.attempts
  where id = p_attempt_id
  for update;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND'
      using errcode = 'P0002';
  end if;

  if v_attempt.status = 'submitted' then
    raise exception 'ATTEMPT_ALREADY_SUBMITTED'
      using errcode = '23505';
  elsif v_attempt.status <> 'in_progress' then
    raise exception 'ATTEMPT_NOT_OPEN'
      using errcode = '22023';
  end if;

  select a.time_limit_min
  into v_time_limit_min
  from public.assignments a
  where a.id = v_attempt.assignment_id;

  if v_time_limit_min is not null then
    v_deadline := v_attempt.started_at
      + make_interval(mins => v_time_limit_min)
      + make_interval(secs => v_grace_sec);

    if v_now > v_deadline then
      raise exception 'ATTEMPT_TIME_EXPIRED'
        using errcode = '22007';
    end if;
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_answers) as elem
    left join public.assignment_items ai
      on ai.id = (elem->>'assignment_item_id')::uuid
     and ai.assignment_id = v_attempt.assignment_id
     and ai.item_type <> 'flashcard'
    where ai.id is null
  ) then
    raise exception 'INVALID_ASSIGNMENT_ITEM'
      using errcode = '23503';
  end if;

  insert into public.attempt_answers (
    attempt_id,
    assignment_item_id,
    response_json,
    is_correct,
    points_awarded,
    answered_at
  )
  select
    p_attempt_id,
    (elem->>'assignment_item_id')::uuid,
    coalesce(elem->'response_json', '{}'::jsonb),
    coalesce((elem->>'is_correct')::boolean, false),
    coalesce((elem->>'points_awarded')::numeric(6,2), 0),
    v_now
  from jsonb_array_elements(p_answers) as elem;

  update public.attempts
  set
    status = 'submitted',
    submitted_at = v_now,
    time_spent_sec = greatest(0, floor(extract(epoch from (v_now - started_at)))::integer),
    earned_points = p_earned_points,
    max_points = p_max_points,
    score_10 = p_score_10,
    correct_count = p_correct_count,
    total_count = p_total_count
  where id = p_attempt_id
  returning * into v_updated;

  return v_updated;
end;
$$;

revoke all on function public.submit_graded_attempt(
  uuid,
  jsonb,
  numeric,
  numeric,
  numeric,
  integer,
  integer,
  integer
) from public, anon, authenticated;

grant execute on function public.submit_graded_attempt(
  uuid,
  jsonb,
  numeric,
  numeric,
  numeric,
  integer,
  integer,
  integer
) to service_role;
