import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  ClassError,
  JOIN_CODE_ALPHABET,
  JOIN_CODE_LENGTH,
  createClassSchema,
  generateClassJoinUrl,
  generateJoinCode,
  generateJoinQrDataUrl,
  generateJoinQrSvg,
  isValidJoinCodeFormat,
  joinClassSchema,
  normalizeJoinCode,
  updateClassSchema,
} from '@/modules/classes';
import {
  AssignmentError,
  attachAssignmentItemsSchema,
  buildAssignmentItemSnapshot,
  createAssignmentSchema,
  reorderAssignmentItemsSchema,
  updateAssignmentSchema,
  type SnapshotSourceQuestion,
} from '@/modules/assignments';

const FORBIDDEN_AMBIGUOUS_CHARS = ['0', 'O', '1', 'I', 'L'] as const;

describe('classes join code & local QR helpers (M4)', () => {
  it('generateJoinCode always generates 6 uppercase chars from allowed alphabet excluding 0/O/1/I/L', () => {
    const allowedSet = new Set(JOIN_CODE_ALPHABET.split(''));

    for (const forbidden of FORBIDDEN_AMBIGUOUS_CHARS) {
      expect(allowedSet.has(forbidden)).toBe(false);
    }

    const generated = new Set<string>();
    for (let i = 0; i < 300; i += 1) {
      const code = generateJoinCode();
      expect(code).toHaveLength(JOIN_CODE_LENGTH);
      expect(code).toBe(code.toUpperCase());
      expect(isValidJoinCodeFormat(code)).toBe(true);

      for (const ch of code) {
        expect(allowedSet.has(ch)).toBe(true);
        expect(FORBIDDEN_AMBIGUOUS_CHARS).not.toContain(ch);
      }

      generated.add(code);
    }

    // 300 random 6-char codes from 31-char alphabet should overwhelmingly be distinct
    expect(generated.size).toBeGreaterThan(290);
  });

  it('normalizeJoinCode trims, strips whitespace, and uppercases', () => {
    expect(normalizeJoinCode('  k7m 4p9  ')).toBe('K7M4P9');
    expect(normalizeJoinCode('ab\tcd\n23')).toBe('ABCD23');
    expect(normalizeJoinCode('x9y8z7')).toBe('X9Y8Z7');
  });

  it('isValidJoinCodeFormat rejects ambiguous chars, wrong length, and symbols', () => {
    expect(isValidJoinCodeFormat('K7M4P9')).toBe(true);
    expect(isValidJoinCodeFormat('K7M4P')).toBe(false); // 5 chars
    expect(isValidJoinCodeFormat('K7M4P92')).toBe(false); // 7 chars
    expect(isValidJoinCodeFormat('K7M4P0')).toBe(false); // contains 0
    expect(isValidJoinCodeFormat('K7M4PO')).toBe(false); // contains O
    expect(isValidJoinCodeFormat('K7M4P1')).toBe(false); // contains 1
    expect(isValidJoinCodeFormat('K7M4PI')).toBe(false); // contains I
    expect(isValidJoinCodeFormat('K7M4PL')).toBe(false); // contains L
    expect(isValidJoinCodeFormat('k7m4p9')).toBe(false); // lowercase before normalization
    expect(isValidJoinCodeFormat('K7M-P9')).toBe(false); // hyphen
  });

  it('generateClassJoinUrl builds clean student join link without trailing slash duplication', () => {
    const url = generateClassJoinUrl('  k7m 4p9 ', 'https://quiz.example.edu///');
    expect(url).toBe('https://quiz.example.edu/student/join?code=K7M4P9');
  });

  it('generateJoinQrDataUrl and generateJoinQrSvg generate local QR outputs without network', async () => {
    const dataUrl = await generateJoinQrDataUrl(
      'K7M4P9',
      'https://quiz.example.edu'
    );
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(dataUrl.length).toBeGreaterThan(100);

    const svg = await generateJoinQrSvg('K7M4P9', 'https://quiz.example.edu');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(svg.toLowerCase()).toContain('#13263a');
  });

  it('rejects invalid join code when building join URL or QR', async () => {
    expect(() => generateClassJoinUrl('BAD01L')).toThrow(ClassError);
    await expect(generateJoinQrDataUrl('SHORT')).rejects.toThrow(ClassError);
  });
});

describe('buildAssignmentItemSnapshot invariants & immutability (M4)', () => {
  it('deep-clones MCQ snapshot so mutating source question never mutates snapshot', () => {
    const source: SnapshotSourceQuestion = {
      id: '11111111-1111-4111-8111-111111111111',
      itemType: 'mcq',
      prompt: 'Giao thức bảo mật HTTP là gì?',
      publicPayload: {
        options: ['FTP', 'HTTPS', 'SMTP', 'DNS'],
      },
      answerPayload: {
        correctIndex: 1,
      },
      explanation: '  HTTPS sử dụng TLS để mã hóa dữ liệu.  ',
    };

    const snapshot = buildAssignmentItemSnapshot(source, 0, 2.5, 'exam');

    // Mutate source aggressively after snapshot creation
    source.prompt = 'ĐÃ BỊ SỬA ĐỔI';
    if (source.itemType === 'mcq') {
      source.publicPayload.options[1] = 'ĐÃ ĐỔI ĐÁP ÁN';
      source.answerPayload.correctIndex = 3;
    }

    expect(snapshot.itemType).toBe('mcq');
    expect(snapshot.orderIndex).toBe(0);
    expect(snapshot.points).toBe(2.5);
    expect(snapshot.promptSnapshot).toBe('Giao thức bảo mật HTTP là gì?');
    expect(snapshot.explanationSnapshot).toBe(
      'HTTPS sử dụng TLS để mã hóa dữ liệu.'
    );
    if (snapshot.itemType === 'mcq') {
      expect(snapshot.publicPayloadSnapshot.options).toEqual([
        'FTP',
        'HTTPS',
        'SMTP',
        'DNS',
      ]);
      expect(snapshot.answerPayloadSnapshot.correctIndex).toBe(1);
    }
  });

  it('deep-clones fill_blank nested arrays so mutating accepted synonyms does not mutate snapshot', () => {
    const source: SnapshotSourceQuestion = {
      id: '22222222-2222-4222-8222-222222222222',
      itemType: 'fill_blank',
      prompt: 'Thủ đô của Việt Nam là {{blank_1}}.',
      publicPayload: {
        template: 'Thủ đô của Việt Nam là {{blank_1}}.',
        blanks: [{ id: 'blank_1', hint: 'Thành phố lớn' }],
      },
      answerPayload: {
        blanks: [
          {
            id: 'blank_1',
            accepted: ['Hà Nội', 'Ha Noi'],
            caseSensitive: false,
            ignoreDiacritics: true,
          },
        ],
      },
      explanation: 'Hà Nội là thủ đô.',
    };

    const snapshot = buildAssignmentItemSnapshot(source, 2, 1.5, 'practice');

    // Mutate nested structures on source
    if (source.itemType === 'fill_blank') {
      source.publicPayload.blanks[0]!.hint = 'BỊ SỬA';
      source.answerPayload.blanks[0]!.accepted.push('ĐÁP ÁN GIẢ');
    }

    expect(snapshot.itemType).toBe('fill_blank');
    if (snapshot.itemType === 'fill_blank') {
      expect(snapshot.publicPayloadSnapshot.blanks[0]?.hint).toBe(
        'Thành phố lớn'
      );
      expect(snapshot.answerPayloadSnapshot.blanks[0]?.accepted).toEqual([
        'Hà Nội',
        'Ha Noi',
      ]);
    }
  });

  it('rejects flashcard items in exam mode with EXAM_FORBIDS_FLASHCARD (400)', () => {
    const flashcardSource: SnapshotSourceQuestion = {
      id: '33333333-3333-4333-8333-333333333333',
      itemType: 'flashcard',
      prompt: 'Photosynthesis',
      publicPayload: { front: 'Photosynthesis', hint: 'Sinh học' },
      answerPayload: { back: 'Quang hợp' },
      explanation: null,
    };

    try {
      buildAssignmentItemSnapshot(flashcardSource, 0, 1, 'exam');
      expect.unreachable('Expected EXAM_FORBIDS_FLASHCARD error');
    } catch (error) {
      expect(error).toBeInstanceOf(AssignmentError);
      const err = error as AssignmentError;
      expect(err.code).toBe('EXAM_FORBIDS_FLASHCARD');
      expect(err.status).toBe(400);
    }
  });

  it('rejects mcq, true_false, and fill_blank items in flashcard_deck mode', () => {
    const nonFlashcards: SnapshotSourceQuestion[] = [
      {
        id: '44444444-4444-4444-8444-444444444441',
        itemType: 'mcq',
        prompt: 'MCQ?',
        publicPayload: { options: ['A', 'B', 'C', 'D'] },
        answerPayload: { correctIndex: 0 },
        explanation: null,
      },
      {
        id: '44444444-4444-4444-8444-444444444442',
        itemType: 'true_false',
        prompt: 'Mệnh đề đúng/sai',
        publicPayload: {},
        answerPayload: { correctValue: true },
        explanation: null,
      },
      {
        id: '44444444-4444-4444-8444-444444444443',
        itemType: 'fill_blank',
        prompt: 'Điền {{b1}}',
        publicPayload: { template: 'Điền {{b1}}', blanks: [{ id: 'b1' }] },
        answerPayload: {
          blanks: [
            {
              id: 'b1',
              accepted: ['ok'],
              caseSensitive: false,
              ignoreDiacritics: true,
            },
          ],
        },
        explanation: null,
      },
    ];

    for (const candidate of nonFlashcards) {
      try {
        buildAssignmentItemSnapshot(candidate, 0, 1, 'flashcard_deck');
        expect.unreachable(
          `Expected FLASHCARD_DECK_ONLY_FLASHCARDS for ${candidate.itemType}`
        );
      } catch (error) {
        expect(error).toBeInstanceOf(AssignmentError);
        const err = error as AssignmentError;
        expect(err.code).toBe('FLASHCARD_DECK_ONLY_FLASHCARDS');
        expect(err.status).toBe(400);
      }
    }
  });

  it('forces true_false explanationSnapshot to null even if an explanation string was passed', () => {
    const tfSource: SnapshotSourceQuestion = {
      id: '55555555-5555-4555-8555-555555555555',
      itemType: 'true_false',
      prompt: 'Số 2 là số nguyên tố chẵn duy nhất.',
      publicPayload: {},
      answerPayload: { correctValue: true },
      explanation: 'Giải thích không hợp lệ phải bị loại bỏ',
    };

    const snapshot = buildAssignmentItemSnapshot(tfSource, 1, 2, 'exam');
    expect(snapshot.itemType).toBe('true_false');
    expect(snapshot.points).toBe(2);
    expect(snapshot.explanationSnapshot).toBeNull();
  });

  it('forces flashcard points to 0 and explanationSnapshot to null even if non-zero points and explanation are passed', () => {
    const flashcardSource: SnapshotSourceQuestion = {
      id: '66666666-6666-4666-8666-666666666666',
      itemType: 'flashcard',
      prompt: 'OSI Model',
      publicPayload: { front: 'Mô hình OSI có mấy tầng?', hint: 'Mạng máy tính' },
      answerPayload: { back: '7 tầng', example: 'Physical đến Application' },
      explanation: 'Phải bị ép về null',
    };

    const inDeck = buildAssignmentItemSnapshot(
      flashcardSource,
      0,
      5,
      'flashcard_deck'
    );
    expect(inDeck.itemType).toBe('flashcard');
    expect(inDeck.points).toBe(0);
    expect(inDeck.explanationSnapshot).toBeNull();

    const inMixed = buildAssignmentItemSnapshot(
      flashcardSource,
      3,
      10,
      'mixed'
    );
    expect(inMixed.points).toBe(0);
    expect(inMixed.explanationSnapshot).toBeNull();

    // Mutate source after snapshot
    if (flashcardSource.itemType === 'flashcard') {
      flashcardSource.publicPayload.front = 'SỬA ĐỔI';
      flashcardSource.answerPayload.back = 'SỬA ĐỔI';
    }
    if (inDeck.itemType === 'flashcard') {
      expect(inDeck.publicPayloadSnapshot.front).toBe('Mô hình OSI có mấy tầng?');
      expect(inDeck.answerPayloadSnapshot.back).toBe('7 tầng');
    }
  });
});

describe('classes & assignments Zod schemas (M4)', () => {
  it('validates createClassSchema and updateClassSchema', () => {
    const valid = createClassSchema.safeParse({
      name: '  Lớp Giải tích 1 — K68  ',
      subject: '  Toán cao cấp ',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.name).toBe('Lớp Giải tích 1 — K68');
      expect(valid.data.subject).toBe('Toán cao cấp');
    }

    expect(createClassSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(updateClassSchema.safeParse({}).success).toBe(false);
    expect(updateClassSchema.safeParse({ isArchived: true }).success).toBe(true);
  });

  it('validates and normalizes joinClassSchema', () => {
    const valid = joinClassSchema.safeParse({ joinCode: '  k7m 4p9 ' });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.joinCode).toBe('K7M4P9');
    }

    expect(joinClassSchema.safeParse({ joinCode: 'O0I1L2' }).success).toBe(false);
    expect(joinClassSchema.safeParse({ joinCode: 'ABC' }).success).toBe(false);
  });

  it('validates createAssignmentSchema, updateAssignmentSchema, and item schemas', () => {
    const validAssignment = createAssignmentSchema.safeParse({
      classId: '11111111-1111-4111-8111-111111111111',
      title: 'Kiểm tra giữa kỳ 1',
      mode: 'exam',
      timeLimitMin: 45,
      maxAttempts: 1,
      dueAt: '2026-12-30T14:00:00.000Z',
      showAnswerPolicy: 'after_due',
    });
    expect(validAssignment.success).toBe(true);
    if (validAssignment.success) {
      expect(validAssignment.data.isPublished).toBe(false);
      expect(validAssignment.data.description).toBe('');
      expect(validAssignment.data.dueAt).toBe('2026-12-30T14:00:00.000Z');
    }

    // Rejects invalid time limit and invalid dueAt
    expect(
      createAssignmentSchema.safeParse({
        classId: '11111111-1111-4111-8111-111111111111',
        title: 'Test',
        timeLimitMin: 0,
      }).success
    ).toBe(false);

    expect(
      createAssignmentSchema.safeParse({
        classId: '11111111-1111-4111-8111-111111111111',
        title: 'Test',
        dueAt: 'not-a-valid-date',
      }).success
    ).toBe(false);

    expect(updateAssignmentSchema.safeParse({}).success).toBe(false);
    expect(updateAssignmentSchema.safeParse({ isPublished: true }).success).toBe(
      true
    );

    expect(
      attachAssignmentItemsSchema.safeParse({ items: [] }).success
    ).toBe(false);

    // Rejects duplicate orderIndex or duplicate ids in reorderAssignmentItemsSchema
    expect(
      reorderAssignmentItemsSchema.safeParse({
        updates: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            orderIndex: 0,
            points: 1,
          },
          {
            id: '22222222-2222-4222-8222-222222222222',
            orderIndex: 0,
            points: 2,
          },
        ],
      }).success
    ).toBe(false);

    expect(
      reorderAssignmentItemsSchema.safeParse({
        updates: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            orderIndex: 0,
            points: 1,
          },
          {
            id: '11111111-1111-4111-8111-111111111111',
            orderIndex: 1,
            points: 2,
          },
        ],
      }).success
    ).toBe(false);
  });
});

describe('M4 UI XSS hygiene', () => {
  it('keeps all M4 client components free of dangerouslySetInnerHTML', () => {
    const clientFiles = [
      'src/components/teacher/ClassListClient.tsx',
      'src/components/teacher/ClassDetailClient.tsx',
      'src/components/teacher/AssignmentBuilderClient.tsx',
      'src/components/student/StudentJoinClassClient.tsx',
    ];

    for (const relPath of clientFiles) {
      const fullPath = path.resolve(__dirname, '../..', relPath);
      const content = fs.readFileSync(fullPath, 'utf8');
      expect(content).not.toContain('dangerouslySetInnerHTML');
    }
  });
});
