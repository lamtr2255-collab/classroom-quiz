import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  createQuestionSchema,
  formatQuestionsToCsv,
  formatQuestionsToJson,
  parseBulkQuestions,
  parseCsvRows,
  type QuestionBankItem,
} from '@/modules/question-bank';

const EDITORS_DIR = path.resolve(
  __dirname,
  '../../src/components/question-editors'
);

describe('question-bank Zod schemas (4 types & domain invariants)', () => {
  it('validates a complete MCQ question and normalizes blank explanation to null', () => {
    const valid = createQuestionSchema.safeParse({
      itemType: 'mcq',
      topic: 'Tin học',
      tags: ['web', 'web', 'cơ bản'],
      difficulty: 'easy',
      prompt: 'Ngôn ngữ nào chạy trên trình duyệt?',
      publicPayload: {
        options: ['Python', 'JavaScript', 'Rust', 'Go'],
      },
      answerPayload: { correctIndex: 1 },
      explanation: '   JavaScript chạy trực tiếp trong trình duyệt.  ',
    });

    expect(valid.success).toBe(true);
    if (valid.success && valid.data.itemType === 'mcq') {
      expect(valid.data.tags).toEqual(['web', 'cơ bản']);
      expect(valid.data.explanation).toBe(
        'JavaScript chạy trực tiếp trong trình duyệt.'
      );
    }

    const emptyExpl = createQuestionSchema.safeParse({
      itemType: 'mcq',
      prompt: '1 + 1 = ?',
      publicPayload: { options: ['1', '2', '3', '4'] },
      answerPayload: { correctIndex: 1 },
      explanation: '   ',
    });
    expect(emptyExpl.success).toBe(true);
    if (emptyExpl.success) {
      expect(emptyExpl.data.explanation).toBeNull();
    }

    const invalidOptions = createQuestionSchema.safeParse({
      itemType: 'mcq',
      prompt: 'Thiếu đáp án',
      publicPayload: { options: ['A', 'B', '', 'D'] },
      answerPayload: { correctIndex: 0 },
    });
    expect(invalidOptions.success).toBe(false);
  });

  it('validates true_false WITHOUT explanation and strictly REJECTS any explanation string', () => {
    const validOmitted = createQuestionSchema.safeParse({
      itemType: 'true_false',
      topic: 'Toán học',
      difficulty: 'easy',
      prompt: 'Số 2 là số nguyên tố chẵn duy nhất.',
      publicPayload: {},
      answerPayload: { correctValue: true },
    });
    expect(validOmitted.success).toBe(true);
    if (validOmitted.success) {
      expect(validOmitted.data.explanation).toBeNull();
    }

    const validNull = createQuestionSchema.safeParse({
      itemType: 'true_false',
      prompt: 'Trái Đất đứng yên.',
      publicPayload: {},
      answerPayload: { correctValue: false },
      explanation: null,
    });
    expect(validNull.success).toBe(true);

    const rejectedNonEmpty = createQuestionSchema.safeParse({
      itemType: 'true_false',
      prompt: 'Số 2 là số nguyên tố chẵn duy nhất.',
      publicPayload: {},
      answerPayload: { correctValue: true },
      explanation: 'Mọi số chẵn lớn hơn 2 đều chia hết cho 2.',
    });
    expect(rejectedNonEmpty.success).toBe(false);

    const rejectedEmptyString = createQuestionSchema.safeParse({
      itemType: 'true_false',
      prompt: 'Số 2 là số nguyên tố chẵn duy nhất.',
      publicPayload: {},
      answerPayload: { correctValue: true },
      explanation: '',
    });
    expect(rejectedEmptyString.success).toBe(false);
  });

  it('validates fill_blank 1-to-1 placeholder matching and rejects mismatched blanks', () => {
    const valid = createQuestionSchema.safeParse({
      itemType: 'fill_blank',
      topic: 'Địa lý',
      difficulty: 'medium',
      prompt: 'Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.',
      publicPayload: {
        template:
          'Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.',
        blanks: [
          { id: 'blank_1', hint: 'Thành phố 2 tiếng' },
          { id: 'blank_2' },
        ],
      },
      answerPayload: {
        blanks: [
          {
            id: 'blank_1',
            accepted: ['Hà Nội', 'Ha Noi'],
            caseSensitive: false,
            ignoreDiacritics: true,
          },
          {
            id: 'blank_2',
            accepted: ['Hồng', 'Sông Hồng'],
            caseSensitive: false,
            ignoreDiacritics: false,
          },
        ],
      },
      explanation: 'Hà Nội là thủ đô ngàn năm văn hiến.',
    });
    expect(valid.success).toBe(true);

    const missingAnswerBlank = createQuestionSchema.safeParse({
      itemType: 'fill_blank',
      prompt: 'Câu có {{blank_1}} và {{blank_2}}',
      publicPayload: {
        template: 'Câu có {{blank_1}} và {{blank_2}}',
        blanks: [{ id: 'blank_1' }, { id: 'blank_2' }],
      },
      answerPayload: {
        blanks: [
          {
            id: 'blank_1',
            accepted: ['đáp án'],
            caseSensitive: false,
            ignoreDiacritics: false,
          },
        ],
      },
    });
    expect(missingAnswerBlank.success).toBe(false);
  });

  it('validates flashcard (auto-deriving prompt from front if omitted) and rejects explanation', () => {
    const valid = createQuestionSchema.safeParse({
      itemType: 'flashcard',
      topic: 'Sinh học',
      difficulty: 'easy',
      publicPayload: {
        front: 'Mitosis',
        hint: 'Phân chia tế bào sinh dưỡng',
      },
      answerPayload: {
        back: 'Nguyên phân',
        example: 'Mitosis tạo ra 2 tế bào con giống hệt nhau.',
      },
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.prompt).toBe('Mitosis');
      expect(valid.data.explanation).toBeNull();
    }

    const rejectedExpl = createQuestionSchema.safeParse({
      itemType: 'flashcard',
      prompt: 'Mitosis',
      publicPayload: { front: 'Mitosis' },
      answerPayload: { back: 'Nguyên phân' },
      explanation: 'Không được phép có giải thích',
    });
    expect(rejectedExpl.success).toBe(false);
  });
});

describe('bulk-parser (JSON, RFC-4180 CSV, structured Vietnamese text)', () => {
  it('parses JSON batches and isolates per-item validation errors without crashing', () => {
    const rawJson = JSON.stringify([
      {
        itemType: 'mcq',
        topic: 'Toán',
        difficulty: 'easy',
        tags: ['số học'],
        prompt: '2 + 3 = ?',
        publicPayload: { options: ['4', '5', '6', '7'] },
        answerPayload: { correctIndex: 1 },
        explanation: '2 + 3 bằng 5.',
      },
      {
        itemType: 'true_false',
        prompt: 'Mệnh đề lỗi có giải thích',
        publicPayload: {},
        answerPayload: { correctValue: true },
        explanation: 'Bị cấm theo domain invariant',
      },
      {
        itemType: 'flashcard',
        topic: 'Tiếng Anh',
        publicPayload: { front: 'Ubiquitous' },
        answerPayload: { back: 'Phổ biến khắp nơi' },
      },
    ]);

    const result = parseBulkQuestions('json', rawJson);
    expect(result.validItems).toHaveLength(2);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.index).toBe(2);
    expect(result.errors[0]?.message).toContain('explanation');
  });

  it('parses RFC-4180 CSV with quoted commas, escaped quotes, and Vietnamese diacritics across all 4 types', () => {
    const csv = [
      'item_type,topic,difficulty,tags,prompt,option_a,option_b,option_c,option_d,correct_answer,explanation,hint,example',
      'mcq,"Lập trình, Web",easy,"js;cơ bản","Trong ""JavaScript"", kiểu nào là nguyên thủy?","Array, Object",String,Map,Set,B,"String là kiểu dữ liệu nguyên thủy, còn Array là object.",,',
      'true_false,Địa lý,medium,việt nam,"Việt Nam nằm ở khu vực Đông Nam Á, giáp Biển Đông.",,,,,Đúng,,,',
      'fill_blank,Lịch sử,hard,"việt nam;lịch sử","Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.",,,,,"blank_1[cs=0,id=1]:Hà Nội|Ha Noi;blank_2:Hồng|Sông Hồng","Hà Nội nằm bên bờ sông Hồng.","blank_1:Thành phố 2 tiếng;blank_2:Tên dòng sông",',
      'flashcard,Sinh học,easy,thuật ngữ,"Photosynthesis, C3",,,,,"Quang hợp — tổng hợp đường từ ánh sáng",,"Xảy ra ở lục lạp","Plants, algae use photosynthesis."',
      'true_false,Toán,easy,,"Mệnh đề sai vì có giải thích",,,,,false,"Cố tình chèn giải thích",,',
    ].join('\r\n');

    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(6);

    const parsed = parseBulkQuestions('csv', csv);
    expect(parsed.validItems).toHaveLength(4);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0]?.index).toBe(6);

    const [mcq, tf, fb, fc] = parsed.validItems;
    expect(mcq?.itemType).toBe('mcq');
    if (mcq?.itemType === 'mcq') {
      expect(mcq.topic).toBe('Lập trình, Web');
      expect(mcq.prompt).toBe('Trong "JavaScript", kiểu nào là nguyên thủy?');
      expect(mcq.publicPayload.options[0]).toBe('Array, Object');
      expect(mcq.answerPayload.correctIndex).toBe(1);
    }

    expect(tf?.itemType).toBe('true_false');
    if (tf?.itemType === 'true_false') {
      expect(tf.answerPayload.correctValue).toBe(true);
      expect(tf.explanation).toBeNull();
    }

    expect(fb?.itemType).toBe('fill_blank');
    if (fb?.itemType === 'fill_blank') {
      expect(fb.publicPayload.blanks).toEqual([
        { id: 'blank_1', hint: 'Thành phố 2 tiếng' },
        { id: 'blank_2', hint: 'Tên dòng sông' },
      ]);
      expect(fb.answerPayload.blanks[0]).toEqual({
        id: 'blank_1',
        accepted: ['Hà Nội', 'Ha Noi'],
        caseSensitive: false,
        ignoreDiacritics: true,
      });
    }

    expect(fc?.itemType).toBe('flashcard');
    if (fc?.itemType === 'flashcard') {
      expect(fc.publicPayload).toEqual({
        front: 'Photosynthesis, C3',
        hint: 'Xảy ra ở lục lạp',
      });
      expect(fc.answerPayload).toEqual({
        back: 'Quang hợp — tổng hợp đường từ ánh sáng',
        example: 'Plants, algae use photosynthesis.',
      });
    }
  });

  it('parses structured Vietnamese quick-paste text across all 4 types and rejects [Đ/S] with explanation', () => {
    const rawText = `
Chủ đề: Tin học đại cương
Độ khó: Dễ
Thẻ: web, frontend
1. Thẻ HTML nào tạo tiêu đề lớn nhất?
A. <head>
*B. <h1>
C. <title>
D. <header>
Giải thích: Thẻ h1 là cấp tiêu đề cao nhất trong tài liệu HTML.

Chủ đề: Vật lý
Độ khó: Trung bình
[Đ/S] Ánh sáng truyền nhanh hơn âm thanh trong không khí. -> Đúng

Chủ đề: Địa lý Việt Nam
[ĐIỀN TỪ] Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}. | blank_1: Hà Nội / Ha Noi; blank_2: Hồng / Sông Hồng
Gợi ý: blank_1: Thành phố ngàn năm văn hiến
Giải thích: Hà Nội là thủ đô của Việt Nam.

Chủ đề: Tiếng Anh chuyên ngành
[THẺ] Idempotent | Lũy đẳng — thực hiện nhiều lần cho cùng một kết quả
Gợi ý: Thuật ngữ thiết kế REST API
Ví dụ: HTTP PUT requests should be idempotent.

[Đ/S] Mệnh đề kèm giải thích bị từ chối. -> Sai
Giải thích: Không được phép có giải thích trên câu Đúng/Sai
`.trim();

    const parsed = parseBulkQuestions('text', rawText);
    expect(parsed.validItems).toHaveLength(4);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0]?.index).toBe(5);

    expect(parsed.validItems.map((i) => i.itemType)).toEqual([
      'mcq',
      'true_false',
      'fill_blank',
      'flashcard',
    ]);

    const mcq = parsed.validItems[0];
    if (mcq?.itemType === 'mcq') {
      expect(mcq.topic).toBe('Tin học đại cương');
      expect(mcq.difficulty).toBe('easy');
      expect(mcq.tags).toEqual(['web', 'frontend']);
      expect(mcq.answerPayload.correctIndex).toBe(1);
      expect(mcq.explanation).toBe(
        'Thẻ h1 là cấp tiêu đề cao nhất trong tài liệu HTML.'
      );
    }

    const fb = parsed.validItems[2];
    if (fb?.itemType === 'fill_blank') {
      expect(fb.publicPayload.blanks[0]?.hint).toBe(
        'Thành phố ngàn năm văn hiến'
      );
      expect(fb.answerPayload.blanks[0]?.accepted).toEqual([
        'Hà Nội',
        'Ha Noi',
      ]);
      expect(fb.answerPayload.blanks[1]?.accepted).toEqual([
        'Hồng',
        'Sông Hồng',
      ]);
    }
  });

  it('round-trips all 4 question types cleanly via formatQuestionsToCsv and formatQuestionsToJson', () => {
    const sampleItems: QuestionBankItem[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        teacherId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        topic: 'Giải tích, Đại số',
        tags: ['giữa kỳ', 'hàm số'],
        difficulty: 'medium',
        itemType: 'mcq',
        prompt: 'Đạo hàm của hàm số f(x) = x^2 tại x = 3 là bao nhiêu?',
        publicPayload: {
          options: ['3', '6', '9', '12'],
        },
        answerPayload: { correctIndex: 1 },
        explanation: "Ta có f'(x) = 2x, nên f'(3) = 6.",
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        teacherId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        topic: 'Vật lý',
        tags: ['cơ học'],
        difficulty: 'easy',
        itemType: 'true_false',
        prompt: 'Đơn vị đo lực trong hệ SI là Newton (N).',
        publicPayload: {},
        answerPayload: { correctValue: true },
        explanation: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        teacherId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        topic: 'Địa lý Việt Nam',
        tags: ['địa danh', 'ôn tập'],
        difficulty: 'hard',
        itemType: 'fill_blank',
        prompt: 'Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.',
        publicPayload: {
          template:
            'Thủ đô của Việt Nam là {{blank_1}}, nằm bên sông {{blank_2}}.',
          blanks: [
            { id: 'blank_1', hint: 'Thành phố 2 tiếng' },
            { id: 'blank_2', hint: 'Con sông lớn miền Bắc' },
          ],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['Hà Nội', 'Ha Noi'],
              caseSensitive: false,
              ignoreDiacritics: true,
            },
            {
              id: 'blank_2',
              accepted: ['Hồng', 'Sông Hồng'],
              caseSensitive: true,
              ignoreDiacritics: false,
            },
          ],
        },
        explanation: 'Hà Nội nằm ở đồng bằng sông Hồng.',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        teacherId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        topic: 'Sinh học',
        tags: ['tế bào'],
        difficulty: 'easy',
        itemType: 'flashcard',
        prompt: 'Mitochondria',
        publicPayload: {
          front: 'Mitochondria',
          hint: 'Nhà máy năng lượng của tế bào',
        },
        answerPayload: {
          back: 'Ti thể — bào quan tạo ra ATP',
          example: 'Mitochondria generate most of the cell supply of ATP.',
        },
        explanation: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    // CSV round-trip
    const csvOut = formatQuestionsToCsv(sampleItems);
    const csvReimported = parseBulkQuestions('csv', csvOut);
    expect(csvReimported.errors).toEqual([]);
    expect(csvReimported.validItems).toHaveLength(4);

    for (let i = 0; i < sampleItems.length; i += 1) {
      const original = sampleItems[i];
      const imported = csvReimported.validItems[i];
      expect(imported).toEqual({
        itemType: original?.itemType,
        topic: original?.topic,
        tags: original?.tags,
        difficulty: original?.difficulty,
        prompt: original?.prompt,
        publicPayload: original?.publicPayload,
        answerPayload: original?.answerPayload,
        explanation: original?.explanation,
      });
    }

    // JSON round-trip
    const jsonOut = formatQuestionsToJson(sampleItems);
    const jsonReimported = parseBulkQuestions('json', jsonOut);
    expect(jsonReimported.errors).toEqual([]);
    expect(jsonReimported.validItems).toHaveLength(4);
    expect(jsonReimported.validItems).toEqual(csvReimported.validItems);
  });
});

describe('UI static invariants (agent.md Section 2 & 8)', () => {
  it('guarantees TrueFalseEditor.tsx NEVER renders or references explanation or Giải thích', () => {
    const trueFalsePath = path.join(EDITORS_DIR, 'TrueFalseEditor.tsx');
    const source = fs.readFileSync(trueFalsePath, 'utf8');

    expect(source).not.toMatch(/explanation/i);
    expect(source).not.toMatch(/giải\s*thích/i);
    expect(source).not.toMatch(/giai\s*thich/i);
  });

  it('guarantees client editors never runtime-import server-only question-bank barrel', () => {
    const clientFiles = [
      path.join(EDITORS_DIR, 'McqEditor.tsx'),
      path.join(EDITORS_DIR, 'TrueFalseEditor.tsx'),
      path.join(EDITORS_DIR, 'FillBlankEditor.tsx'),
      path.join(EDITORS_DIR, 'FlashcardEditor.tsx'),
      path.join(EDITORS_DIR, 'QuestionEditorModal.tsx'),
      path.resolve(
        __dirname,
        '../../src/components/teacher/QuestionBankClient.tsx'
      ),
    ];

    const runtimeQuestionBankImport =
      /import\s+(?!type\b)[^;]*from\s+['"]@\/modules\/question-bank['"]/;

    for (const file of clientFiles) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source).not.toMatch(runtimeQuestionBankImport);
      expect(source).not.toContain('dangerouslySetInnerHTML');
    }
  });
});
