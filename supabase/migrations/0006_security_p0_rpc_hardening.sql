-- ============================================================================
-- Migration 0006: P0 Security Hardening for submit_graded_attempt RPC
-- Enforces assignment publication, active class membership, and due_at check
-- atomically inside the server-authoritative PostgreSQL RPC.
-- ============================================================================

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
  v_class_id uuid;
  v_time_limit_min integer;
  v_due_at timestamptz;
  v_is_published boolean;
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

  select a.class_id, a.time_limit_min, a.due_at, a.is_published
  into v_class_id, v_time_limit_min, v_due_at, v_is_published
  from public.assignments a
  where a.id = v_attempt.assignment_id;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND'
      using errcode = 'P0002';
  end if;

  if not coalesce(v_is_published, false) then
    raise exception 'ASSIGNMENT_NOT_PUBLISHED'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.class_members cm
    where cm.class_id = v_class_id
      and cm.student_id = v_attempt.student_id
      and cm.status = 'active'
  ) then
    raise exception 'NOT_ENROLLED'
      using errcode = '42501';
  end if;

  if v_due_at is not null
     and v_now > (v_due_at + make_interval(secs => v_grace_sec)) then
    raise exception 'ASSIGNMENT_PAST_DUE'
      using errcode = '22007';
  end if;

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
