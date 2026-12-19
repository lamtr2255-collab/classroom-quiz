import 'server-only';
import { ZodError } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { Tables, TablesUpdate } from '@/lib/supabase/database.types';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { generateJoinCode } from './join-code';
import {
  generateClassJoinUrl,
  generateJoinQrDataUrl,
  generateJoinQrSvg,
} from './qr';
import {
  classIdSchema,
  createClassSchema,
  joinCodeSchema,
  studentIdSchema,
  updateClassMemberStatusSchema,
  updateClassSchema,
} from './schemas';
import {
  ClassError,
  type ClassAssignmentBrief,
  type ClassMemberItem,
  type ClassMemberStatus,
  type ClassSummary,
  type JoinClassResult,
  type StudentEnrolledClass,
  type TeacherClassDetail,
  type TeacherClassSummary,
} from './types';

const CLASS_SELECT_COLUMNS =
  'id, teacher_id, name, subject, join_code, is_archived, created_at, updated_at' as const;

const ASSIGNMENT_BRIEF_COLUMNS =
  'id, class_id, title, description, mode, time_limit_min, max_attempts, due_at, show_answer_policy, is_published, created_at, updated_at' as const;

const MAX_JOIN_CODE_ATTEMPTS = 5;

type ClassRow = Tables<'classes'>;
type AssignmentBriefRow = Pick<
  Tables<'assignments'>,
  | 'id'
  | 'class_id'
  | 'title'
  | 'description'
  | 'mode'
  | 'time_limit_min'
  | 'max_attempts'
  | 'due_at'
  | 'show_answer_policy'
  | 'is_published'
  | 'created_at'
  | 'updated_at'
>;

function toValidationError(error: ZodError, fallback: string): ClassError {
  const details = error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
  return new ClassError(
    'VALIDATION_ERROR',
    details[0]?.message ?? fallback,
    400,
    details
  );
}

function mapClassRow(row: ClassRow): ClassSummary {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    name: row.name,
    subject: row.subject,
    joinCode: row.join_code,
    isArchived: row.is_archived,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAssignmentBrief(
  row: AssignmentBriefRow,
  itemCount: number
): ClassAssignmentBrief {
  return {
    id: row.id,
    classId: row.class_id,
    title: row.title,
    description: row.description,
    mode: row.mode,
    timeLimitMin: row.time_limit_min,
    maxAttempts: row.max_attempts,
    dueAt: row.due_at,
    showAnswerPolicy: row.show_answer_policy,
    isPublished: row.is_published,
    itemCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listTeacherClasses(
  teacherId: string
): Promise<TeacherClassSummary[]> {
  const supabase = await createSupabaseServerClient();

  const { data: classRows, error: classesError } = await supabase
    .from('classes')
    .select(CLASS_SELECT_COLUMNS)
    .eq('teacher_id', teacherId)
    .order('is_archived', { ascending: true })
    .order('created_at', { ascending: false });

  if (classesError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tải danh sách lớp học.',
      500
    );
  }

  if (!classRows || classRows.length === 0) {
    return [];
  }

  const classIds = classRows.map((row) => row.id);

  const [membersRes, assignmentsRes] = await Promise.all([
    supabase
      .from('class_members')
      .select('class_id')
      .in('class_id', classIds)
      .eq('status', 'active'),
    supabase
      .from('assignments')
      .select('class_id')
      .in('class_id', classIds)
      .eq('teacher_id', teacherId),
  ]);

  if (membersRes.error || assignmentsRes.error) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tổng hợp số lượng học viên và bài giao của lớp.',
      500
    );
  }

  const memberCountByClass = new Map<string, number>();
  for (const row of membersRes.data ?? []) {
    memberCountByClass.set(
      row.class_id,
      (memberCountByClass.get(row.class_id) ?? 0) + 1
    );
  }

  const assignmentCountByClass = new Map<string, number>();
  for (const row of assignmentsRes.data ?? []) {
    assignmentCountByClass.set(
      row.class_id,
      (assignmentCountByClass.get(row.class_id) ?? 0) + 1
    );
  }

  return classRows.map((row) => ({
    ...mapClassRow(row),
    activeMemberCount: memberCountByClass.get(row.id) ?? 0,
    assignmentCount: assignmentCountByClass.get(row.id) ?? 0,
  }));
}

export async function listStudentClasses(
  studentId: string
): Promise<StudentEnrolledClass[]> {
  const supabase = await createSupabaseServerClient();

  const { data: memberships, error: memberError } = await supabase
    .from('class_members')
    .select('class_id, joined_at')
    .eq('student_id', studentId)
    .eq('status', 'active')
    .order('joined_at', { ascending: false });

  if (memberError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tải danh sách lớp học đã tham gia.',
      500
    );
  }

  if (!memberships || memberships.length === 0) {
    return [];
  }

  const classIds = memberships.map((m) => m.class_id);
  const joinedAtByClass = new Map(
    memberships.map((m) => [m.class_id, m.joined_at])
  );

  const [classesRes, assignmentsRes] = await Promise.all([
    supabase
      .from('classes')
      .select(CLASS_SELECT_COLUMNS)
      .in('id', classIds)
      .eq('is_archived', false),
    supabase
      .from('assignments')
      .select(ASSIGNMENT_BRIEF_COLUMNS)
      .in('class_id', classIds)
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
  ]);

  if (classesRes.error || assignmentsRes.error) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tải danh sách bài tập trong lớp học.',
      500
    );
  }

  const activeClasses = classesRes.data ?? [];
  const activeClassIdSet = new Set(activeClasses.map((c) => c.id));
  const publishedAssignments = (assignmentsRes.data ?? []).filter((a) =>
    activeClassIdSet.has(a.class_id)
  );

  // Count snapshot items strictly for verified published assignments (read-only assignment_id column only).
  const itemCountByAssignment = new Map<string, number>();
  if (publishedAssignments.length > 0) {
    const admin = createSupabaseAdminClient();
    const { data: itemRows } = await admin
      .from('assignment_items')
      .select('assignment_id')
      .in(
        'assignment_id',
        publishedAssignments.map((a) => a.id)
      );

    for (const row of itemRows ?? []) {
      itemCountByAssignment.set(
        row.assignment_id,
        (itemCountByAssignment.get(row.assignment_id) ?? 0) + 1
      );
    }
  }

  const assignmentsByClass = new Map<string, ClassAssignmentBrief[]>();
  for (const row of publishedAssignments) {
    const list = assignmentsByClass.get(row.class_id) ?? [];
    list.push(
      mapAssignmentBrief(row, itemCountByAssignment.get(row.id) ?? 0)
    );
    assignmentsByClass.set(row.class_id, list);
  }

  const classMap = new Map(activeClasses.map((c) => [c.id, c]));
  const result: StudentEnrolledClass[] = [];

  for (const membership of memberships) {
    const cls = classMap.get(membership.class_id);
    if (!cls) continue;
    result.push({
      id: cls.id,
      name: cls.name,
      subject: cls.subject,
      joinCode: cls.join_code,
      isArchived: cls.is_archived,
      joinedAt: joinedAtByClass.get(cls.id) ?? membership.joined_at,
      assignments: assignmentsByClass.get(cls.id) ?? [],
    });
  }

  return result;
}

export async function createClass(
  teacherId: string,
  rawInput: unknown
): Promise<TeacherClassSummary> {
  const parsed = createClassSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw toValidationError(parsed.error, 'Dữ liệu tạo lớp học không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();

  for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt += 1) {
    const joinCode = generateJoinCode();
    const { data, error } = await supabase
      .from('classes')
      .insert({
        teacher_id: teacherId,
        name: parsed.data.name,
        subject: parsed.data.subject,
        join_code: joinCode,
      })
      .select(CLASS_SELECT_COLUMNS)
      .single();

    if (!error && data) {
      return {
        ...mapClassRow(data),
        activeMemberCount: 0,
        assignmentCount: 0,
      };
    }

    if (error?.code === '23505') {
      continue;
    }

    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tạo lớp học mới trong cơ sở dữ liệu.',
      500
    );
  }

  throw new ClassError(
    'CONFLICT',
    'Không thể sinh mã lớp duy nhất sau nhiều lần thử. Vui lòng thử lại.',
    409
  );
}

export async function getTeacherClassDetail(
  teacherId: string,
  rawClassId: string,
  appUrl?: string
): Promise<TeacherClassDetail> {
  const parsedId = classIdSchema.safeParse(rawClassId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lớp học không hợp lệ.');
  }

  const classId = parsedId.data;
  const supabase = await createSupabaseServerClient();

  const { data: classRow, error: classError } = await supabase
    .from('classes')
    .select(CLASS_SELECT_COLUMNS)
    .eq('id', classId)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (classError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tải thông tin lớp học.',
      500
    );
  }

  if (!classRow) {
    throw new ClassError('NOT_FOUND', 'Không tìm thấy lớp học.', 404);
  }

  const [membersRes, assignmentsRes, qrSvg, qrDataUrl] = await Promise.all([
    supabase
      .from('class_members')
      .select('class_id, student_id, status, joined_at')
      .eq('class_id', classId)
      .order('joined_at', { ascending: false }),
    supabase
      .from('assignments')
      .select(ASSIGNMENT_BRIEF_COLUMNS)
      .eq('class_id', classId)
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false }),
    generateJoinQrSvg(classRow.join_code, appUrl),
    generateJoinQrDataUrl(classRow.join_code, appUrl),
  ]);

  if (membersRes.error || assignmentsRes.error) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tải danh sách học viên hoặc bài giao của lớp.',
      500
    );
  }

  const memberRows = membersRes.data ?? [];
  const assignmentRows = assignmentsRes.data ?? [];

  const profileMap = new Map<
    string,
    { full_name: string; student_code: string | null; email: string }
  >();

  if (memberRows.length > 0) {
    const studentIds = memberRows.map((m) => m.student_id);
    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('id, full_name, student_code, email')
      .in('id', studentIds);

    if (profilesError) {
      throw new ClassError(
        'DATABASE_ERROR',
        'Không thể tải hồ sơ học viên trong lớp.',
        500
      );
    }

    for (const p of profilesData ?? []) {
      profileMap.set(p.id, {
        full_name: p.full_name,
        student_code: p.student_code,
        email: p.email,
      });
    }
  }

  const itemCountByAssignment = new Map<string, number>();
  if (assignmentRows.length > 0) {
    const assignmentIds = assignmentRows.map((a) => a.id);
    const { data: itemRows, error: itemsError } = await supabase
      .from('assignment_items')
      .select('assignment_id')
      .in('assignment_id', assignmentIds);

    if (itemsError) {
      throw new ClassError(
        'DATABASE_ERROR',
        'Không thể đếm số câu hỏi trong bài giao.',
        500
      );
    }

    for (const row of itemRows ?? []) {
      itemCountByAssignment.set(
        row.assignment_id,
        (itemCountByAssignment.get(row.assignment_id) ?? 0) + 1
      );
    }
  }

  const members: ClassMemberItem[] = memberRows.map((row) => {
    const profile = profileMap.get(row.student_id);
    return {
      classId: row.class_id,
      studentId: row.student_id,
      status: row.status,
      joinedAt: row.joined_at,
      fullName: profile?.full_name ?? 'Học viên',
      studentCode: profile?.student_code ?? null,
      email: profile?.email ?? '',
    };
  });

  const assignments: ClassAssignmentBrief[] = assignmentRows.map((row) =>
    mapAssignmentBrief(row, itemCountByAssignment.get(row.id) ?? 0)
  );

  return {
    classInfo: mapClassRow(classRow),
    joinUrl: generateClassJoinUrl(classRow.join_code, appUrl),
    qrSvg,
    qrDataUrl,
    members,
    assignments,
  };
}

export async function updateClass(
  teacherId: string,
  rawClassId: string,
  rawInput: unknown
): Promise<ClassSummary> {
  const parsedId = classIdSchema.safeParse(rawClassId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lớp học không hợp lệ.');
  }

  const parsedInput = updateClassSchema.safeParse(rawInput);
  if (!parsedInput.success) {
    throw toValidationError(
      parsedInput.error,
      'Dữ liệu cập nhật lớp học không hợp lệ.'
    );
  }

  const patch: TablesUpdate<'classes'> = {};
  if (parsedInput.data.name !== undefined) {
    patch.name = parsedInput.data.name;
  }
  if (parsedInput.data.subject !== undefined) {
    patch.subject = parsedInput.data.subject;
  }
  if (parsedInput.data.isArchived !== undefined) {
    patch.is_archived = parsedInput.data.isArchived;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('classes')
    .update(patch)
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .select(CLASS_SELECT_COLUMNS)
    .maybeSingle();

  if (error) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể cập nhật thông tin lớp học.',
      500
    );
  }

  if (!data) {
    throw new ClassError('NOT_FOUND', 'Không tìm thấy lớp học để cập nhật.', 404);
  }

  return mapClassRow(data);
}

export async function deleteClass(
  teacherId: string,
  rawClassId: string
): Promise<{ deletedId: string }> {
  const parsedId = classIdSchema.safeParse(rawClassId);
  if (!parsedId.success) {
    throw toValidationError(parsedId.error, 'ID lớp học không hợp lệ.');
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('classes')
    .delete()
    .eq('id', parsedId.data)
    .eq('teacher_id', teacherId)
    .select('id')
    .maybeSingle();

  if (error) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể xóa lớp học khỏi cơ sở dữ liệu.',
      500
    );
  }

  if (!data) {
    throw new ClassError('NOT_FOUND', 'Không tìm thấy lớp học để xóa.', 404);
  }

  return { deletedId: data.id };
}

export async function updateClassMemberStatus(
  teacherId: string,
  rawClassId: string,
  rawStudentId: string,
  rawStatus: ClassMemberStatus | unknown
): Promise<ClassMemberItem> {
  const parsedClassId = classIdSchema.safeParse(rawClassId);
  if (!parsedClassId.success) {
    throw toValidationError(parsedClassId.error, 'ID lớp học không hợp lệ.');
  }

  const parsedStudentId = studentIdSchema.safeParse(rawStudentId);
  if (!parsedStudentId.success) {
    throw toValidationError(parsedStudentId.error, 'ID học viên không hợp lệ.');
  }

  const parsedStatus = updateClassMemberStatusSchema.safeParse({
    status: rawStatus,
  });
  if (!parsedStatus.success) {
    throw toValidationError(
      parsedStatus.error,
      'Trạng thái học viên không hợp lệ.'
    );
  }

  const supabase = await createSupabaseServerClient();

  const { data: ownedClass, error: classError } = await supabase
    .from('classes')
    .select('id')
    .eq('id', parsedClassId.data)
    .eq('teacher_id', teacherId)
    .maybeSingle();

  if (classError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể kiểm tra quyền sở hữu lớp học.',
      500
    );
  }

  if (!ownedClass) {
    throw new ClassError('NOT_FOUND', 'Không tìm thấy lớp học.', 404);
  }

  const { data: updatedMember, error: updateError } = await supabase
    .from('class_members')
    .update({ status: parsedStatus.data.status })
    .eq('class_id', parsedClassId.data)
    .eq('student_id', parsedStudentId.data)
    .select('class_id, student_id, status, joined_at')
    .maybeSingle();

  if (updateError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể cập nhật trạng thái học viên trong lớp.',
      500
    );
  }

  if (!updatedMember) {
    throw new ClassError(
      'NOT_FOUND',
      'Không tìm thấy học viên trong danh sách lớp.',
      404
    );
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('full_name, student_code, email')
    .eq('id', updatedMember.student_id)
    .maybeSingle();

  return {
    classId: updatedMember.class_id,
    studentId: updatedMember.student_id,
    status: updatedMember.status,
    joinedAt: updatedMember.joined_at,
    fullName: profile?.full_name ?? 'Học viên',
    studentCode: profile?.student_code ?? null,
    email: profile?.email ?? '',
  };
}

/**
 * Soft-removes a student from a class (`status = 'removed'`) so `joinClassByCode`
 * blocks unauthorized re-entry until the teacher explicitly restores them.
 */
export async function removeClassMember(
  teacherId: string,
  rawClassId: string,
  rawStudentId: string
): Promise<ClassMemberItem> {
  return updateClassMemberStatus(teacherId, rawClassId, rawStudentId, 'removed');
}

/**
 * Server-mediated class enrollment using service_role AFTER the route handler verifies `requireStudent()`.
 * Returns a generic 404 when code is missing or class is archived so codes cannot be enumerated.
 */
export async function joinClassByCode(
  studentId: string,
  rawJoinCode: string
): Promise<JoinClassResult> {
  const parsedCode = joinCodeSchema.safeParse(rawJoinCode);
  if (!parsedCode.success) {
    throw toValidationError(
      parsedCode.error,
      'Mã lớp không đúng định dạng 6 ký tự.'
    );
  }

  const normalizedCode = parsedCode.data;
  const admin = createSupabaseAdminClient();

  const { data: classRow, error: classError } = await admin
    .from('classes')
    .select(CLASS_SELECT_COLUMNS)
    .eq('join_code', normalizedCode)
    .eq('is_archived', false)
    .maybeSingle();

  if (classError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể tra cứu mã lớp học. Vui lòng thử lại.',
      500
    );
  }

  if (!classRow) {
    throw new ClassError(
      'NOT_FOUND',
      'Mã lớp không tồn tại hoặc lớp học đã đóng.',
      404
    );
  }

  const { data: existingMember, error: memberLookupError } = await admin
    .from('class_members')
    .select('class_id, student_id, status, joined_at')
    .eq('class_id', classRow.id)
    .eq('student_id', studentId)
    .maybeSingle();

  if (memberLookupError) {
    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể kiểm tra trạng thái tham gia lớp học.',
      500
    );
  }

  if (existingMember) {
    if (existingMember.status === 'removed') {
      throw new ClassError(
        'MEMBER_REMOVED',
        'Bạn đã bị mời khỏi lớp học này. Vui lòng liên hệ Giảng viên nếu cần khôi phục.',
        403
      );
    }

    return {
      classInfo: mapClassRow(classRow),
      alreadyMember: true,
      joinedAt: existingMember.joined_at,
    };
  }

  const { data: inserted, error: insertError } = await admin
    .from('class_members')
    .insert({
      class_id: classRow.id,
      student_id: studentId,
      status: 'active',
    })
    .select('class_id, student_id, status, joined_at')
    .single();

  if (insertError) {
    // Handle race condition if student clicked Join twice concurrently
    if (insertError.code === '23505') {
      const { data: retryMember } = await admin
        .from('class_members')
        .select('status, joined_at')
        .eq('class_id', classRow.id)
        .eq('student_id', studentId)
        .maybeSingle();

      if (retryMember?.status === 'removed') {
        throw new ClassError(
          'MEMBER_REMOVED',
          'Bạn đã bị mời khỏi lớp học này. Vui lòng liên hệ Giảng viên nếu cần khôi phục.',
          403
        );
      }

      if (retryMember) {
        return {
          classInfo: mapClassRow(classRow),
          alreadyMember: true,
          joinedAt: retryMember.joined_at,
        };
      }
    }

    throw new ClassError(
      'DATABASE_ERROR',
      'Không thể ghi danh vào lớp học. Vui lòng thử lại.',
      500
    );
  }

  return {
    classInfo: mapClassRow(classRow),
    alreadyMember: false,
    joinedAt: inserted.joined_at,
  };
}
