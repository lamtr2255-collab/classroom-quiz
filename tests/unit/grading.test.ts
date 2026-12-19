import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FlashcardNotGradableError,
  extractBlankIdsFromTemplate,
  fillBlankItemPayloadSchema,
  gradableItemSchema,
  gradeAttempt,
  gradeQuestionItem,
  isFillBlankMatch,
  normalizeFillBlankAnswer,
  normalizeVietnameseTonePlacement,
  questionItemPayloadSchema,
  round2,
  stripVietnameseDiacritics,
  studentResponseSchema,
  type AttemptItemForGrading,
  type FillBlankGradableItem,
  type GradableItem,
  type McqGradableItem,
  type StudentResponse,
  type TrueFalseGradableItem,
} from '@/modules/grading';

const MODULES_ROOT = path.resolve(__dirname, '../../src/modules');

describe('pure module architecture boundary (agent.md Section 3.1)', () => {
  it('ensures grading and flashcard-srs only import zod and local relative files', () => {
    const pureModules = ['grading', 'flashcard-srs'];
    const importRegex = /(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+['"]([^'"]+)['"]/g;
    const bareImportRegex = /import\s+['"]([^'"]+)['"]/g;
    const violations: string[] = [];

    for (const mod of pureModules) {
      const modDir = path.join(MODULES_ROOT, mod);
      const files = fs.readdirSync(modDir).filter((f) => f.endsWith('.ts'));

      for (const file of files) {
        const content = fs.readFileSync(path.join(modDir, file), 'utf8');
        const specifiers = [
          ...[...content.matchAll(importRegex)].map((m) => m[1]),
          ...[...content.matchAll(bareImportRegex)].map((m) => m[1]),
        ];

        for (const spec of specifiers) {
          if (!spec) continue;
          const allowed = spec === 'zod' || spec.startsWith('./');
          if (!allowed) {
            violations.push(`${mod}/${file} -> ${spec}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});

describe('grading schemas (4-type domain invariants)', () => {
  it('validates MCQ payload with exact 4 non-empty trimmed options and rejects invalid variants', () => {
    const valid = questionItemPayloadSchema.parse({
      itemType: 'mcq',
      publicPayload: {
        options: ['  Hà Nội  ', 'Đà Nẵng', 'Huế', 'Cần Thơ'],
      },
      answerPayload: {
        correctIndex: 0,
      },
      explanation: '  Hà Nội là thủ đô Việt Nam. ',
    });

    expect(valid.itemType).toBe('mcq');
    if (valid.itemType === 'mcq') {
      expect(valid.publicPayload.options).toEqual(['Hà Nội', 'Đà Nẵng', 'Huế', 'Cần Thơ']);
      expect(valid.explanation).toBe('Hà Nội là thủ đô Việt Nam.');
    }

    // Wrong option count (3 options)
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'mcq',
        publicPayload: { options: ['A', 'B', 'C'] },
        answerPayload: { correctIndex: 0 },
      }).success
    ).toBe(false);

    // Wrong option count (5 options)
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'mcq',
        publicPayload: { options: ['A', 'B', 'C', 'D', 'E'] },
        answerPayload: { correctIndex: 0 },
      }).success
    ).toBe(false);

    // Empty / whitespace-only option
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'mcq',
        publicPayload: { options: ['A', '   ', 'C', 'D'] },
        answerPayload: { correctIndex: 0 },
      }).success
    ).toBe(false);

    // Out-of-range correctIndex
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'mcq',
        publicPayload: { options: ['A', 'B', 'C', 'D'] },
        answerPayload: { correctIndex: 4 },
      }).success
    ).toBe(false);
  });

  it('validates true_false payload and STRICTLY FORBIDS any string explanation', () => {
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'true_false',
        publicPayload: {},
        answerPayload: { correctValue: true },
      }).success
    ).toBe(true);

    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'true_false',
        publicPayload: {},
        answerPayload: { correctValue: false },
        explanation: null,
      }).success
    ).toBe(true);

    // Rejects non-empty explanation string
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'true_false',
        publicPayload: {},
        answerPayload: { correctValue: true },
        explanation: 'Không được phép có giải thích',
      }).success
    ).toBe(false);

    // Rejects even empty string explanation
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'true_false',
        publicPayload: {},
        answerPayload: { correctValue: true },
        explanation: '',
      }).success
    ).toBe(false);

    // Rejects non-empty publicPayload
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'true_false',
        publicPayload: { extra: 'not allowed' },
        answerPayload: { correctValue: true },
      }).success
    ).toBe(false);
  });

  it('validates fill_blank 1-to-1 matching between template placeholders, public blanks, and answer blanks', () => {
    expect(
      extractBlankIdsFromTemplate('Nước sôi ở {{blank_1}} độ C và đông đặc ở {{blank_2}} độ C.')
    ).toEqual(['blank_1', 'blank_2']);

    const validFillBlank = fillBlankItemPayloadSchema.safeParse({
      itemType: 'fill_blank',
      publicPayload: {
        template: 'Đại lượng y và x {{blank_1}} với nhau khi x * y = {{blank_2}}.',
        blanks: [
          { id: 'blank_1', hint: 'mối quan hệ' },
          { id: 'blank_2' },
        ],
      },
      answerPayload: {
        blanks: [
          {
            id: 'blank_1',
            accepted: ['tỉ lệ nghịch', 'tỷ lệ nghịch'],
            caseSensitive: false,
            ignoreDiacritics: false,
          },
          {
            id: 'blank_2',
            accepted: ['hằng số', 'a'],
            caseSensitive: false,
            ignoreDiacritics: true,
          },
        ],
      },
      explanation: 'Theo định nghĩa đại lượng tỉ lệ nghịch.',
    });
    expect(validFillBlank.success).toBe(true);

    // Mismatched placeholder ID between template and blanks
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: 'Thủ đô Việt Nam là {{blank_1}} và {{blank_extra}}.',
          blanks: [{ id: 'blank_1' }],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['Hà Nội'],
              caseSensitive: false,
              ignoreDiacritics: false,
            },
          ],
        },
      }).success
    ).toBe(false);

    // Missing answer rule for a blank present in template & publicPayload
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: '{{blank_1}} và {{blank_2}}',
          blanks: [{ id: 'blank_1' }, { id: 'blank_2' }],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['A'],
              caseSensitive: false,
              ignoreDiacritics: false,
            },
          ],
        },
      }).success
    ).toBe(false);

    // Duplicate placeholder in template
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: '{{blank_1}} rồi lại {{blank_1}}',
          blanks: [{ id: 'blank_1' }],
        },
        answerPayload: {
          blanks: [
            {
              id: 'blank_1',
              accepted: ['A'],
              caseSensitive: false,
              ignoreDiacritics: false,
            },
          ],
        },
      }).success
    ).toBe(false);

    // Duplicate blank ID in answerPayload.blanks
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: 'Câu {{blank_1}}',
          blanks: [{ id: 'blank_1' }],
        },
        answerPayload: {
          blanks: [
            { id: 'blank_1', accepted: ['A'], caseSensitive: false, ignoreDiacritics: false },
            { id: 'blank_1', accepted: ['B'], caseSensitive: false, ignoreDiacritics: false },
          ],
        },
      }).success
    ).toBe(false);

    // Empty accepted list
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: 'Câu {{blank_1}}',
          blanks: [{ id: 'blank_1' }],
        },
        answerPayload: {
          blanks: [
            { id: 'blank_1', accepted: [], caseSensitive: false, ignoreDiacritics: false },
          ],
        },
      }).success
    ).toBe(false);

    // Empty placeholder {{}} in template
    expect(
      questionItemPayloadSchema.safeParse({
        itemType: 'fill_blank',
        publicPayload: {
          template: 'Câu {{}} và {{blank_1}}',
          blanks: [{ id: 'blank_1' }],
        },
        answerPayload: {
          blanks: [
            { id: 'blank_1', accepted: ['A'], caseSensitive: false, ignoreDiacritics: false },
          ],
        },
      }).success
    ).toBe(false);
  });

  it('validates flashcard payload, forbids explanation, and excludes flashcard from gradableItemSchema', () => {
    const flashcardInput = {
      itemType: 'flashcard' as const,
      publicPayload: {
        front: 'Photosynthesis',
        hint: 'Thực vật chuyển hóa ánh sáng',
      },
      answerPayload: {
        back: 'Quang hợp',
        example: 'Cây xanh quang hợp để tạo oxy.',
      },
    };

    expect(questionItemPayloadSchema.safeParse(flashcardInput).success).toBe(true);
    expect(
      questionItemPayloadSchema.safeParse({ ...flashcardInput, explanation: null }).success
    ).toBe(true);
    expect(
      questionItemPayloadSchema.safeParse({
        ...flashcardInput,
        explanation: 'Không hợp lệ',
      }).success
    ).toBe(false);

    // Flashcards must be rejected by gradableItemSchema (exam items cannot be flashcards)
    expect(gradableItemSchema.safeParse(flashcardInput).success).toBe(false);

    // Gradable items parse with default points=1 and align cleanly with GradableItem type
    const parsedGradable: GradableItem = gradableItemSchema.parse({
      itemType: 'true_false',
      publicPayload: {},
      answerPayload: { correctValue: true },
    });
    expect(parsedGradable.points).toBe(1);
  });

  it('validates student responses for gradable item types', () => {
    const responses: StudentResponse[] = [
      studentResponseSchema.parse({ itemType: 'mcq', selectedIndex: 2 }),
      studentResponseSchema.parse({ itemType: 'true_false', selectedValue: false }),
      studentResponseSchema.parse({
        itemType: 'fill_blank',
        answers: { blank_1: 'hòa bình' },
      }),
    ];
    expect(responses).toHaveLength(3);

    expect(
      studentResponseSchema.safeParse({ itemType: 'mcq', selectedIndex: 5 }).success
    ).toBe(false);
    expect(
      studentResponseSchema.safeParse({ itemType: 'flashcard', rating: 'mastered' }).success
    ).toBe(false);
  });
});

describe('Vietnamese fill-blank normalizer', () => {
  it('normalizes Unicode NFD vs NFC identically', () => {
    const nfd = 'tỉ lệ nghịch'.normalize('NFD');
    const nfc = 'tỉ lệ nghịch'.normalize('NFC');
    expect(nfd).not.toBe(nfc);
    expect(normalizeFillBlankAnswer(nfd)).toBe(normalizeFillBlankAnswer(nfc));

    expect(
      isFillBlankMatch(nfd, {
        accepted: [nfc],
        caseSensitive: false,
        ignoreDiacritics: false,
      })
    ).toBe(true);
  });

  it('matches old-style and new-style Vietnamese tone placement across common diphthongs', () => {
    const equivalentPairs: Array<[string, string]> = [
      ['hoà', 'hòa'],
      ['hoá', 'hóa'],
      ['hoả', 'hỏa'],
      ['hoã', 'hõa'],
      ['hoạ', 'họa'],
      ['toà', 'tòa'],
      ['toá', 'tóa'],
      ['thuỷ', 'thủy'],
      ['thuý', 'thúy'],
      ['thuỳ', 'thùy'],
      ['thuỹ', 'thũy'],
      ['thuỵ', 'thụy'],
      ['quỳ', 'qùy'],
      ['quý', 'qúy'],
      ['uỳ', 'ùy'],
      ['uý', 'úy'],
      ['uỷ', 'ủy'],
      ['uỹ', 'ũy'],
      ['uỵ', 'ụy'],
      ['oè', 'òe'],
      ['oé', 'óe'],
      ['oẻ', 'ỏe'],
      ['oẽ', 'õe'],
      ['oẹ', 'ọe'],
      ['khoẻ mạnh', 'khỏe mạnh'],
      ['hoà bình', 'hòa bình'],
      ['thuỷ điện', 'thủy điện'],
      ['loè loẹt', 'lòe loẹt'],
      ['tóan học', 'toán học'],
    ];

    for (const [variantA, variantB] of equivalentPairs) {
      expect(normalizeVietnameseTonePlacement(variantA)).toBe(
        normalizeVietnameseTonePlacement(variantB)
      );
      expect(
        isFillBlankMatch(variantA, {
          accepted: [variantB],
          caseSensitive: false,
          ignoreDiacritics: false,
        })
      ).toBe(true);
    }
  });

  it('preserves letter case cleanly during tone placement normalization when caseSensitive is true', () => {
    expect(normalizeVietnameseTonePlacement('Hoà')).toBe('Hòa');
    expect(normalizeVietnameseTonePlacement('HOÀ')).toBe('HÒA');
    expect(normalizeVietnameseTonePlacement('Thuỷ')).toBe('Thủy');
    expect(normalizeVietnameseTonePlacement('THUỶ')).toBe('THỦY');
    expect(normalizeVietnameseTonePlacement('Qúy')).toBe('Quý');
    expect(normalizeVietnameseTonePlacement('QÚY')).toBe('QUÝ');

    expect(
      isFillBlankMatch('Hoà Bình', {
        accepted: ['Hòa Bình'],
        caseSensitive: true,
        ignoreDiacritics: false,
      })
    ).toBe(true);

    expect(
      isFillBlankMatch('hoà bình', {
        accepted: ['Hòa Bình'],
        caseSensitive: true,
        ignoreDiacritics: false,
      })
    ).toBe(false);
  });

  it('strips extra whitespace and redundant leading/trailing punctuation without breaking internal symbols', () => {
    expect(normalizeFillBlankAnswer('   "  hoà   \t\n  bình... " !  ')).toBe('hòa bình');
    expect(normalizeFillBlankAnswer('  (3.14). ')).toBe('3.14');
    expect(normalizeFillBlankAnswer('  -5.5; ')).toBe('-5.5');
    expect(normalizeFillBlankAnswer('  [H2O]… ', { caseSensitive: true })).toBe('H2O');
  });

  it('strips Vietnamese diacritics including đ and Đ when ignoreDiacritics is true', () => {
    expect(stripVietnameseDiacritics('Đường phố Hà Nội')).toBe('Duong pho Ha Noi');
    expect(stripVietnameseDiacritics('điện lực thủy điện')).toBe('dien luc thuy dien');

    expect(
      isFillBlankMatch('duong pho ha noi', {
        accepted: ['Đường phố Hà Nội'],
        caseSensitive: false,
        ignoreDiacritics: true,
      })
    ).toBe(true);

    expect(
      isFillBlankMatch('Da Nang', {
        accepted: ['Đà Nẵng'],
        caseSensitive: true,
        ignoreDiacritics: true,
      })
    ).toBe(true);

    // When ignoreDiacritics is false, missing diacritics must fail
    expect(
      isFillBlankMatch('duong pho ha noi', {
        accepted: ['Đường phố Hà Nội'],
        caseSensitive: false,
        ignoreDiacritics: false,
      })
    ).toBe(false);
  });

  it('supports synonyms and rejects empty or punctuation-only student inputs', () => {
    const rule = {
      accepted: ['tỉ lệ nghịch', 'tỷ lệ nghịch'],
      caseSensitive: false,
      ignoreDiacritics: false,
    };

    expect(isFillBlankMatch('Tỷ lệ nghịch', rule)).toBe(true);
    expect(isFillBlankMatch('', rule)).toBe(false);
    expect(isFillBlankMatch('     ', rule)).toBe(false);
    expect(isFillBlankMatch('...!!!', rule)).toBe(false);
  });
});

describe('grading service (gradeQuestionItem & gradeAttempt)', () => {
  const mcqItem: McqGradableItem = {
    id: 'q-mcq-1',
    itemType: 'mcq',
    points: 2,
    publicPayload: { options: ['1', '2', '3', '4'] },
    answerPayload: { correctIndex: 1 },
    explanation: '1 + 1 = 2',
  };

  const tfItem: TrueFalseGradableItem = {
    id: 'q-tf-1',
    itemType: 'true_false',
    points: 1,
    publicPayload: {},
    answerPayload: { correctValue: false },
  };

  const multiBlankItem: FillBlankGradableItem = {
    id: 'q-fb-1',
    itemType: 'fill_blank',
    points: 3,
    publicPayload: {
      template: '{{b1}}, {{b2}}, {{b3}}',
      blanks: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }],
    },
    answerPayload: {
      blanks: [
        { id: 'b1', accepted: ['Hòa Bình'], caseSensitive: false, ignoreDiacritics: false },
        { id: 'b2', accepted: ['Thủy Điện'], caseSensitive: false, ignoreDiacritics: false },
        { id: 'b3', accepted: ['Đà Nẵng'], caseSensitive: false, ignoreDiacritics: true },
      ],
    },
  };

  it('grades MCQ and true_false correctly including missing and mismatched responses', () => {
    expect(gradeQuestionItem(mcqItem, { itemType: 'mcq', selectedIndex: 1 })).toEqual({
      itemId: 'q-mcq-1',
      itemType: 'mcq',
      isCorrect: true,
      pointsAwarded: 2,
      maxPoints: 2,
    });

    expect(gradeQuestionItem(mcqItem, { itemType: 'mcq', selectedIndex: 3 })).toEqual({
      itemId: 'q-mcq-1',
      itemType: 'mcq',
      isCorrect: false,
      pointsAwarded: 0,
      maxPoints: 2,
    });

    expect(gradeQuestionItem(mcqItem, null).pointsAwarded).toBe(0);
    expect(
      gradeQuestionItem(mcqItem, { itemType: 'true_false', selectedValue: true }).pointsAwarded
    ).toBe(0);

    expect(gradeQuestionItem(tfItem, { itemType: 'true_false', selectedValue: false })).toEqual({
      itemId: 'q-tf-1',
      itemType: 'true_false',
      isCorrect: true,
      pointsAwarded: 1,
      maxPoints: 1,
    });

    expect(gradeQuestionItem(tfItem, undefined).isCorrect).toBe(false);
    expect(
      gradeQuestionItem(tfItem, { itemType: 'mcq', selectedIndex: 0 }).isCorrect
    ).toBe(false);
  });

  it('grades multi-blank fill_blank with full credit, proportional partial credit, and zero credit', () => {
    // 3 / 3 blanks correct (using NFD + tone placement variant + diacritic-free đ)
    const fullResult = gradeQuestionItem(multiBlankItem, {
      itemType: 'fill_blank',
      answers: {
        b1: '  hoà bình. '.normalize('NFD'),
        b2: 'thuỷ điện',
        b3: 'da nang',
      },
    });
    expect(fullResult.isCorrect).toBe(true);
    expect(fullResult.pointsAwarded).toBe(3);
    expect(fullResult.blankResults?.every((b) => b.isCorrect)).toBe(true);

    // 1 / 3 blanks correct on a 1-point question -> round2(1/3 * 1) = 0.33
    const partialItem: FillBlankGradableItem = { ...multiBlankItem, points: 1 };
    const partialResult = gradeQuestionItem(partialItem, {
      itemType: 'fill_blank',
      answers: {
        b1: 'hoà bình',
        b2: 'sai rồi',
      },
    });
    expect(partialResult.isCorrect).toBe(false);
    expect(partialResult.pointsAwarded).toBe(0.33);
    expect(partialResult.blankResults).toEqual([
      {
        blankId: 'b1',
        studentInput: 'hoà bình',
        isCorrect: true,
        acceptedAnswers: ['Hòa Bình'],
      },
      {
        blankId: 'b2',
        studentInput: 'sai rồi',
        isCorrect: false,
        acceptedAnswers: ['Thủy Điện'],
      },
      {
        blankId: 'b3',
        studentInput: '',
        isCorrect: false,
        acceptedAnswers: ['Đà Nẵng'],
      },
    ]);

    // 2 / 3 blanks correct on a 1-point question -> round2(2/3 * 1) = 0.67
    const twoThirdsResult = gradeQuestionItem(partialItem, {
      itemType: 'fill_blank',
      answers: {
        b1: 'hòa bình',
        b2: 'thủy điện',
        b3: 'Huế',
      },
    });
    expect(twoThirdsResult.isCorrect).toBe(false);
    expect(twoThirdsResult.pointsAwarded).toBe(0.67);

    // Null or mismatched response -> 0 points with blankResults populated
    const nullResult = gradeQuestionItem(multiBlankItem, null);
    expect(nullResult.isCorrect).toBe(false);
    expect(nullResult.pointsAwarded).toBe(0);
    expect(nullResult.blankResults).toHaveLength(3);
  });

  it('throws FlashcardNotGradableError when attempting to grade a flashcard item directly', () => {
    const flashcard = {
      id: 'fc-1',
      itemType: 'flashcard' as const,
      publicPayload: { front: 'Front' },
      answerPayload: { back: 'Back' },
    };

    expect(() => gradeQuestionItem(flashcard, null)).toThrow(FlashcardNotGradableError);
    try {
      gradeQuestionItem(flashcard, null);
    } catch (error) {
      expect(error).toBeInstanceOf(FlashcardNotGradableError);
      if (error instanceof FlashcardNotGradableError) {
        expect(error.code).toBe('FLASHCARD_NOT_GRADABLE');
        expect(error.itemId).toBe('fc-1');
      }
    }
  });

  it('grades mixed attempts while excluding flashcards from maxPoints, totalGradedCount, and score10', () => {
    const items: AttemptItemForGrading[] = [
      { ...mcqItem, id: 'item-1', points: 2 },
      { ...tfItem, id: 'item-2', points: 1 },
      { ...multiBlankItem, id: 'item-3', points: 3 },
      {
        id: 'fc-1',
        itemType: 'flashcard',
        points: 5, // Even if a points field were set, flashcards must NEVER count toward maxPoints
        publicPayload: { front: 'Mitosis' },
        answerPayload: { back: 'Nguyên phân' },
      },
      {
        id: 'fc-2',
        itemType: 'flashcard',
        publicPayload: { front: 'Meiosis' },
        answerPayload: { back: 'Giảm phân' },
      },
    ];

    const summary = gradeAttempt(items, {
      'item-1': { itemType: 'mcq', selectedIndex: 1 }, // 2 / 2 (correct)
      'item-2': { itemType: 'true_false', selectedValue: true }, // 0 / 1 (wrong)
      'item-3': {
        itemType: 'fill_blank',
        answers: { b1: 'hoà bình', b2: 'thuỷ điện', b3: 'sai' },
      }, // 2 / 3 -> 2 points (partial, isCorrect=false)
    });

    expect(summary.skippedFlashcardCount).toBe(2);
    expect(summary.totalGradedCount).toBe(3);
    expect(summary.correctCount).toBe(1);
    expect(summary.maxPoints).toBe(6);
    expect(summary.earnedPoints).toBe(4);
    expect(summary.score10).toBe(6.67);
    expect(summary.itemResults.map((r) => r.itemId)).toEqual(['item-1', 'item-2', 'item-3']);
  });

  it('handles flashcard-only and empty attempts cleanly with score10 = 0', () => {
    const flashcardOnly = gradeAttempt(
      [
        {
          id: 'fc-only-1',
          itemType: 'flashcard',
          publicPayload: { front: 'A' },
          answerPayload: { back: 'B' },
        },
      ],
      {}
    );

    expect(flashcardOnly).toEqual({
      itemResults: [],
      earnedPoints: 0,
      maxPoints: 0,
      correctCount: 0,
      totalGradedCount: 0,
      skippedFlashcardCount: 1,
      score10: 0,
    });

    expect(gradeAttempt([], {}).score10).toBe(0);
    expect(round2(1.005)).toBe(1.01);
  });
});
