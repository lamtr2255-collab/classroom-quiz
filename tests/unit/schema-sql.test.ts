import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import type {
  Database,
  Enums,
  PublicAssignmentItem,
  Tables,
  TablesInsert,
  TablesUpdate,
} from '@/lib/supabase/database.types';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../supabase/migrations');

function readMigration(filename: string): string {
  const fullPath = path.join(MIGRATIONS_DIR, filename);
  return fs.readFileSync(fullPath, 'utf8');
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--[^\r\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractPoliciesForTable(sql: string, tableName: string): string[] {
  const clean = stripSqlComments(sql);
  const regex = new RegExp(
    `create\\s+policy\\s+"[^"]+"\\s+on\\s+public\\.${tableName}\\b[\\s\\S]*?;`,
    'gi'
  );
  return clean.match(regex) ?? [];
}

function extractFunctionBlock(sql: string, fnName: string): string {
  const clean = stripSqlComments(sql);
  const regex = new RegExp(
    `create\\s+or\\s+replace\\s+function\\s+public\\.${fnName}\\b[\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$;`,
    'i'
  );
  const match = clean.match(regex);
  if (!match) {
    throw new Error(`Function public.${fnName} not found in SQL`);
  }
  return match[0];
}

const ALL_NINE_TABLES = [
  'profiles',
  'classes',
  'class_members',
  'question_items',
  'assignments',
  'assignment_items',
  'attempts',
  'attempt_answers',
  'flashcard_progress',
] as const;

describe('M2 SQL Migrations — 0001_core_schema.sql', () => {
  const sql = readMigration('0001_core_schema.sql');
  const clean = stripSqlComments(sql);

  it('enables pgcrypto extension', () => {
    expect(clean).toMatch(/create\s+extension\s+if\s+not\s+exists\s+pgcrypto\s*;/i);
  });

  it('defines all 8 domain enums with exact values', () => {
    const enumChecks: Record<string, string[]> = {
      user_role: ['teacher', 'student'],
      question_item_type: ['mcq', 'true_false', 'fill_blank', 'flashcard'],
      question_difficulty: ['easy', 'medium', 'hard'],
      assignment_mode: ['practice', 'exam', 'flashcard_deck', 'mixed'],
      show_answer_policy: ['immediate', 'after_submit', 'after_due'],
      attempt_status: ['in_progress', 'submitted', 'expired'],
      flashcard_rating: ['again', 'hard', 'mastered'],
      class_member_status: ['active', 'removed'],
    };

    for (const [enumName, values] of Object.entries(enumChecks)) {
      const match = clean.match(
        new RegExp(`create\\s+type\\s+public\\.${enumName}\\s+as\\s+enum\\s*\\(([\\s\\S]*?)\\);`, 'i')
      );
      expect(match, `Missing enum public.${enumName}`).not.toBeNull();
      const body = match?.[1] ?? '';
      for (const value of values) {
        expect(body).toContain(`'${value}'`);
      }
    }
  });

  it('creates all 9 normalized tables', () => {
    for (const table of ALL_NINE_TABLES) {
      expect(clean, `Missing table public.${table}`).toMatch(
        new RegExp(`create\\s+table\\s+public\\.${table}\\s*\\(`, 'i')
      );
    }
  });

  it('enforces all critical domain and anti-duplication constraints', () => {
    expect(clean).toMatch(
      /constraint\s+chk_classes_join_code_len\s+check\s*\(\s*char_length\s*\(\s*join_code\s*\)\s*=\s*6\s*\)/i
    );
    expect(clean).toMatch(
      /constraint\s+chk_question_true_false_no_explanation\s+check\s*\(\s*item_type\s*<>\s*'true_false'\s+or\s+explanation\s+is\s+null\s*\)/i
    );
    expect(clean).toMatch(
      /constraint\s+chk_question_flashcard_no_explanation\s+check\s*\(\s*item_type\s*<>\s*'flashcard'\s+or\s+explanation\s+is\s+null\s*\)/i
    );
    expect(clean).toMatch(
      /constraint\s+chk_snapshot_true_false_no_explanation\s+check\s*\(\s*item_type\s*<>\s*'true_false'\s+or\s+explanation_snapshot\s+is\s+null\s*\)/i
    );
    expect(clean).toMatch(
      /constraint\s+chk_snapshot_flashcard_no_explanation\s+check\s*\(\s*item_type\s*<>\s*'flashcard'\s+or\s+explanation_snapshot\s+is\s+null\s*\)/i
    );
    expect(clean).toMatch(
      /constraint\s+chk_snapshot_flashcard_zero_points\s+check\s*\(\s*item_type\s*<>\s*'flashcard'\s+or\s+points\s*=\s*0\s*\)/i
    );
    expect(clean).toMatch(/unique\s*\(\s*assignment_id\s*,\s*order_index\s*\)/i);
    expect(clean).toMatch(/unique\s*\(\s*assignment_id\s*,\s*student_id\s*,\s*attempt_number\s*\)/i);
    expect(clean).toMatch(/unique\s*\(\s*attempt_id\s*,\s*assignment_item_id\s*\)/i);
    expect(clean).toMatch(/box_level\s+smallint\s+not\s+null\s+default\s+1\s+check\s*\(\s*box_level\s+between\s+1\s+and\s+5\s*\)/i);
    expect(clean).toMatch(/score_10\s+numeric\(4,2\)\s+check\s*\(\s*score_10\s+is\s+null\s+or\s*\(\s*score_10\s*>=\s*0\s+and\s+score_10\s*<=\s*10\s*\)\s*\)/i);
  });

  it('attaches set_updated_at BEFORE UPDATE triggers on all 5 mutable tables', () => {
    expect(clean).toMatch(/create\s+or\s+replace\s+function\s+public\.set_updated_at\s*\(\s*\)/i);
    const updatedAtTables = [
      'profiles',
      'classes',
      'question_items',
      'assignments',
      'flashcard_progress',
    ];
    for (const table of updatedAtTables) {
      expect(clean, `Missing updated_at trigger on public.${table}`).toMatch(
        new RegExp(
          `before\\s+update\\s+on\\s+public\\.${table}\\s+for\\s+each\\s+row\\s+execute\\s+function\\s+public\\.set_updated_at\\(\\)`,
          'i'
        )
      );
    }
  });

  it('creates performance indexes across all 9 tables for 100-student concurrency', () => {
    for (const table of ALL_NINE_TABLES) {
      expect(clean, `Missing index on public.${table}`).toMatch(
        new RegExp(`create\\s+index\\s+\\w+\\s+on\\s+public\\.${table}\\b`, 'i')
      );
    }
    expect(clean).toMatch(/on\s+public\.question_items\s+using\s+gin\s*\(\s*tags\s*\)/i);
  });
});

describe('M2 SQL Migrations — 0002_rls_policies.sql', () => {
  const sql = readMigration('0002_rls_policies.sql');
  const clean = stripSqlComments(sql);

  it('enables Row Level Security on all 9 tables', () => {
    for (const table of ALL_NINE_TABLES) {
      expect(clean, `RLS not enabled on public.${table}`).toMatch(
        new RegExp(`alter\\s+table\\s+public\\.${table}\\s+enable\\s+row\\s+level\\s+security\\s*;`, 'i')
      );
    }
  });

  it('revokes direct anon privileges on all 9 tables', () => {
    for (const table of ALL_NINE_TABLES) {
      expect(clean, `anon privileges not revoked on public.${table}`).toMatch(
        new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${table}\\s+from\\s+anon\\s*;`, 'i')
      );
    }
  });

  it('defines SECURITY DEFINER is_teacher helper with fixed search_path', () => {
    const fn = extractFunctionBlock(sql, 'is_teacher');
    expect(fn).toMatch(/language\s+sql/i);
    expect(fn).toMatch(/\bstable\b/i);
    expect(fn).toMatch(/security\s+definer/i);
    expect(fn).toMatch(/set\s+search_path\s*=\s*public/i);
  });

  it('blocks privilege escalation on profiles via trigger and student-only insert policy', () => {
    const fn = extractFunctionBlock(sql, 'prevent_role_escalation');
    expect(fn).toMatch(/new\.role\s+is\s+distinct\s+from\s+old\.role/i);
    expect(fn).toMatch(/request\.jwt\.claim\.role/i);
    expect(fn).toMatch(/service_role/i);
    expect(fn).toMatch(/postgres/i);
    expect(fn).toMatch(/supabase_admin/i);
    expect(fn).toMatch(/Changing profile role is forbidden/i);

    expect(clean).toMatch(
      /before\s+update\s+on\s+public\.profiles\s+for\s+each\s+row\s+execute\s+function\s+public\.prevent_role_escalation\(\)/i
    );

    const profilePolicies = extractPoliciesForTable(sql, 'profiles');
    const insertPolicies = profilePolicies.filter((p) => /\bfor\s+insert\b/i.test(p));
    expect(insertPolicies.length).toBeGreaterThan(0);
    for (const policy of insertPolicies) {
      expect(policy).toMatch(/role\s*=\s*'student'/i);
    }
  });

  it('grants ZERO direct student or anon policies on question_items and assignment_items', () => {
    for (const protectedTable of ['question_items', 'assignment_items'] as const) {
      const policies = extractPoliciesForTable(sql, protectedTable);
      expect(policies.length).toBe(4);
      for (const policy of policies) {
        expect(policy).not.toMatch(/\bto\s+anon\b/i);
        expect(policy).toMatch(/public\.is_teacher\(auth\.uid\(\)\)/i);
      }
    }
  });

  it('allows ZERO direct client writes on attempts, attempt_answers, and flashcard_progress', () => {
    for (const serverWrittenTable of [
      'attempts',
      'attempt_answers',
      'flashcard_progress',
    ] as const) {
      const policies = extractPoliciesForTable(sql, serverWrittenTable);
      expect(policies.length).toBe(2);
      for (const policy of policies) {
        expect(policy).toMatch(/\bfor\s+select\b/i);
        expect(policy).not.toMatch(/\bfor\s+(insert|update|delete|all)\b/i);
      }
    }
  });

  it('restricts student SELECT on assignments to published assignments only', () => {
    const assignmentPolicies = extractPoliciesForTable(sql, 'assignments');
    const studentSelect = assignmentPolicies.filter(
      (p) => /\bfor\s+select\b/i.test(p) && !/public\.is_teacher/i.test(p)
    );
    expect(studentSelect.length).toBe(1);
    expect(studentSelect[0]).toMatch(/is_published\s*=\s*true/i);
  });

  it('avoids classes <-> class_members circular RLS recursion', () => {
    const classPolicies = extractPoliciesForTable(sql, 'classes');
    const memberPolicies = extractPoliciesForTable(sql, 'class_members');

    for (const p of classPolicies) {
      expect(p).not.toMatch(/\bfrom\s+public\.class_members\b/i);
    }
    for (const p of memberPolicies) {
      expect(p).not.toMatch(/\bfrom\s+public\.classes\b/i);
    }
  });
});

describe('M2 SQL Migrations — 0003_grading_and_progress_rpc.sql', () => {
  const sql = readMigration('0003_grading_and_progress_rpc.sql');
  const clean = stripSqlComments(sql);

  it('enforces prevent_flashcard_in_exam trigger on assignment_items and exam mode update guard on assignments', () => {
    const fn = extractFunctionBlock(sql, 'prevent_flashcard_in_exam');
    expect(fn).toMatch(/new\.item_type\s*=\s*'flashcard'/i);
    expect(fn).toMatch(/v_mode\s*=\s*'exam'/i);
    expect(fn).toMatch(/Flashcard items are not allowed in exam assignments/i);

    expect(clean).toMatch(
      /before\s+insert\s+or\s+update\s+on\s+public\.assignment_items\s+for\s+each\s+row\s+execute\s+function\s+public\.prevent_flashcard_in_exam\(\)/i
    );

    const modeFn = extractFunctionBlock(sql, 'prevent_exam_mode_with_flashcards');
    expect(modeFn).toMatch(/new\.mode\s*=\s*'exam'/i);
    expect(modeFn).toMatch(/ai\.item_type\s*=\s*'flashcard'/i);
  });

  it('keeps get_assignment_public_items completely free of answer_payload_snapshot and explanation_snapshot', () => {
    const fn = extractFunctionBlock(sql, 'get_assignment_public_items');
    expect(fn).toMatch(/security\s+definer/i);
    expect(fn).toMatch(/set\s+search_path\s*=\s*public/i);
    expect(fn).toMatch(/auth\.uid\(\)/i);
    expect(fn).toMatch(/is_published\s*=\s*true/i);

    // Explicitly selects only public snapshot columns
    expect(fn).toMatch(/ai\.id/i);
    expect(fn).toMatch(/ai\.assignment_id/i);
    expect(fn).toMatch(/ai\.order_index/i);
    expect(fn).toMatch(/ai\.points/i);
    expect(fn).toMatch(/ai\.item_type/i);
    expect(fn).toMatch(/ai\.prompt_snapshot/i);
    expect(fn).toMatch(/ai\.public_payload_snapshot/i);

    // Strictly NEVER selects or mentions secret columns or SELECT *
    expect(fn).not.toMatch(/answer_payload_snapshot/i);
    expect(fn).not.toMatch(/explanation_snapshot/i);
    expect(fn).not.toMatch(/select\s+\*/i);

    expect(clean).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.get_assignment_public_items\s*\(\s*uuid\s*\)\s+from\s+public\s*,\s*anon\s*;/i
    );
    expect(clean).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.get_assignment_public_items\s*\(\s*uuid\s*\)\s+to\s+authenticated\b/i
    );
  });

  it('implements submit_graded_attempt atomically with FOR UPDATE, NOW() deadline, and service_role-only execute', () => {
    const fn = extractFunctionBlock(sql, 'submit_graded_attempt');
    expect(fn).toMatch(/security\s+definer/i);
    expect(fn).toMatch(/set\s+search_path\s*=\s*public/i);
    expect(fn).toMatch(/\bfor\s+update\b/i);
    expect(fn).toMatch(/\bnow\s*\(\s*\)/i);
    expect(fn).toMatch(/make_interval\s*\(\s*mins\s*=>/i);
    expect(fn).toMatch(/make_interval\s*\(\s*secs\s*=>/i);
    expect(fn).toMatch(/ATTEMPT_ALREADY_SUBMITTED/);
    expect(fn).toMatch(/ATTEMPT_NOT_OPEN/);
    expect(fn).toMatch(/ATTEMPT_TIME_EXPIRED/);
    expect(fn).toMatch(/jsonb_array_elements\s*\(\s*p_answers\s*\)/i);
    expect(fn).toMatch(/insert\s+into\s+public\.attempt_answers/i);
    expect(fn).toMatch(/update\s+public\.attempts/i);
    expect(fn).toMatch(/status\s*=\s*'submitted'/i);

    expect(clean).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.submit_graded_attempt\s*\([\s\S]*?\)\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i
    );
    expect(clean).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.submit_graded_attempt\s*\([\s\S]*?\)\s+to\s+service_role\s*;/i
    );
  });
});

describe('P0 Security Hardening — 0006_security_p0_rpc_hardening.sql', () => {
  const sql = readMigration('0006_security_p0_rpc_hardening.sql');
  const clean = stripSqlComments(sql);

  it('hardens submit_graded_attempt with is_published, active class_members, and due_at checks', () => {
    const fn = extractFunctionBlock(sql, 'submit_graded_attempt');
    expect(fn).toMatch(/security\s+definer/i);
    expect(fn).toMatch(/set\s+search_path\s*=\s*public/i);
    expect(fn).toMatch(/\bfor\s+update\b/i);
    expect(fn).toMatch(/\bis_published\b/i);
    expect(fn).toMatch(/ASSIGNMENT_NOT_PUBLISHED/);
    expect(fn).toMatch(/from\s+public\.class_members\s+cm/i);
    expect(fn).toMatch(/cm\.status\s*=\s*'active'/i);
    expect(fn).toMatch(/NOT_ENROLLED/);
    expect(fn).toMatch(/\bdue_at\b/i);
    expect(fn).toMatch(/ASSIGNMENT_PAST_DUE/);
    expect(fn).toMatch(/ATTEMPT_TIME_EXPIRED/);

    expect(clean).toMatch(
      /revoke\s+all\s+on\s+function\s+public\.submit_graded_attempt\s*\([\s\S]*?\)\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i
    );
    expect(clean).toMatch(
      /grant\s+execute\s+on\s+function\s+public\.submit_graded_attempt\s*\([\s\S]*?\)\s+to\s+service_role\s*;/i
    );
  });
});

describe('M2 TypeScript Database Contract — src/lib/supabase/database.types.ts', () => {
  it('matches all 9 tables, 8 enums, and both RPC signatures with @supabase/supabase-js', () => {
    // Compile-time structural contract assertions (verified by tsc --noEmit)
    type TableNames = keyof Database['public']['Tables'];
    const expectedTables: Record<TableNames, true> = {
      profiles: true,
      classes: true,
      class_members: true,
      question_items: true,
      assignments: true,
      assignment_items: true,
      attempts: true,
      attempt_answers: true,
      flashcard_progress: true,
    };
    expect(Object.keys(expectedTables)).toHaveLength(9);

    type EnumNames = keyof Database['public']['Enums'];
    const expectedEnums: Record<EnumNames, true> = {
      user_role: true,
      question_item_type: true,
      question_difficulty: true,
      assignment_mode: true,
      show_answer_policy: true,
      attempt_status: true,
      flashcard_rating: true,
      class_member_status: true,
    };
    expect(Object.keys(expectedEnums)).toHaveLength(8);

    type FunctionNames = keyof Database['public']['Functions'];
    const expectedFunctions: Record<FunctionNames, true> = {
      get_assignment_public_items: true,
      submit_graded_attempt: true,
    };
    expect(Object.keys(expectedFunctions)).toHaveLength(2);

    // Ensure PublicAssignmentItem never exposes answer_payload_snapshot or explanation_snapshot
    type HasAnswerPayload = 'answer_payload_snapshot' extends keyof PublicAssignmentItem
      ? true
      : false;
    type HasExplanation = 'explanation_snapshot' extends keyof PublicAssignmentItem
      ? true
      : false;
    const leaksAnswer: HasAnswerPayload = false;
    const leaksExplanation: HasExplanation = false;
    expect(leaksAnswer).toBe(false);
    expect(leaksExplanation).toBe(false);

    // Verify SupabaseClient<Database> query & RPC builder type compatibility
    const verifyClientTypes = (client: SupabaseClient<Database>) => {
      const profileInsert: TablesInsert<'profiles'> = {
        id: '00000000-0000-0000-0000-000000000001',
        full_name: 'Nguyễn Văn A',
        email: 'a@example.com',
      };
      const questionUpdate: TablesUpdate<'question_items'> = {
        difficulty: 'hard',
        tags: ['toan', 'dai-so'],
      };
      const roleEnum: Enums<'user_role'> = 'teacher';

      const q1 = client.from('profiles').insert(profileInsert).select().single();
      const q2 = client.from('question_items').update(questionUpdate).eq('id', '1');
      const r1 = client.rpc('get_assignment_public_items', {
        p_assignment_id: '00000000-0000-0000-0000-000000000002',
      });
      const r2 = client.rpc('submit_graded_attempt', {
        p_attempt_id: '00000000-0000-0000-0000-000000000003',
        p_answers: [],
        p_earned_points: 8,
        p_max_points: 10,
        p_score_10: 8,
        p_correct_count: 8,
        p_total_count: 10,
      });

      const attemptRowCheck = (row: Tables<'attempts'>) => row.score_10;
      return { q1, q2, r1, r2, roleEnum, attemptRowCheck };
    };

    expect(typeof verifyClientTypes).toBe('function');
  });
});
