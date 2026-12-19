import type {
  FillBlankAnswerPayload,
  FillBlankItemPayload,
  FillBlankPublicPayload,
  FlashcardAnswerPayload,
  FlashcardItemPayload,
  FlashcardPublicPayload,
  McqAnswerPayload,
  McqItemPayload,
  McqPublicPayload,
  QuestionItemPayload,
  QuestionItemType,
  TrueFalseAnswerPayload,
  TrueFalseItemPayload,
  TrueFalsePublicPayload,
} from '@/modules/grading';

export const QUESTION_DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type QuestionDifficulty = (typeof QUESTION_DIFFICULTIES)[number];

export const BULK_IMPORT_FORMATS = ['json', 'csv', 'text'] as const;
export type BulkImportFormat = (typeof BULK_IMPORT_FORMATS)[number];

export const EXPORT_FORMATS = ['json', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface QuestionBankMetadata {
  topic: string;
  tags: string[];
  difficulty: QuestionDifficulty;
  prompt: string;
}

export type CreateMcqQuestionInput = QuestionBankMetadata & McqItemPayload;

export type CreateTrueFalseQuestionInput = QuestionBankMetadata &
  TrueFalseItemPayload;

export type CreateFillBlankQuestionInput = QuestionBankMetadata &
  FillBlankItemPayload;

export type CreateFlashcardQuestionInput = QuestionBankMetadata &
  FlashcardItemPayload;

export type CreateQuestionInput =
  | CreateMcqQuestionInput
  | CreateTrueFalseQuestionInput
  | CreateFillBlankQuestionInput
  | CreateFlashcardQuestionInput;

export interface UpdateQuestionPatch {
  topic?: string;
  tags?: string[];
  difficulty?: QuestionDifficulty;
  prompt?: string;
  itemType?: QuestionItemType;
  publicPayload?: QuestionItemPayload['publicPayload'];
  answerPayload?: QuestionItemPayload['answerPayload'];
  explanation?: string | null;
}

export type UpdateQuestionInput = CreateQuestionInput | UpdateQuestionPatch;

export interface QuestionBankItemBase {
  id: string;
  teacherId: string;
  topic: string;
  tags: string[];
  difficulty: QuestionDifficulty;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

export interface McqQuestionBankItem extends QuestionBankItemBase {
  itemType: 'mcq';
  publicPayload: McqPublicPayload;
  answerPayload: McqAnswerPayload;
  explanation: string | null;
}

export interface TrueFalseQuestionBankItem extends QuestionBankItemBase {
  itemType: 'true_false';
  publicPayload: TrueFalsePublicPayload;
  answerPayload: TrueFalseAnswerPayload;
  explanation: null;
}

export interface FillBlankQuestionBankItem extends QuestionBankItemBase {
  itemType: 'fill_blank';
  publicPayload: FillBlankPublicPayload;
  answerPayload: FillBlankAnswerPayload;
  explanation: string | null;
}

export interface FlashcardQuestionBankItem extends QuestionBankItemBase {
  itemType: 'flashcard';
  publicPayload: FlashcardPublicPayload;
  answerPayload: FlashcardAnswerPayload;
  explanation: null;
}

export type QuestionBankItem =
  | McqQuestionBankItem
  | TrueFalseQuestionBankItem
  | FillBlankQuestionBankItem
  | FlashcardQuestionBankItem;

export interface QuestionListFilter {
  itemType?: QuestionItemType;
  topic?: string;
  difficulty?: QuestionDifficulty;
  tag?: string;
  search?: string;
}

export interface QuestionCountsByType {
  total: number;
  mcq: number;
  true_false: number;
  fill_blank: number;
  flashcard: number;
}

export interface QuestionListResult {
  items: QuestionBankItem[];
  topics: string[];
  counts: QuestionCountsByType;
}

export interface BulkImportError {
  index: number;
  message: string;
}

export interface BulkImportPreviewResult {
  validItems: CreateQuestionInput[];
  errors: BulkImportError[];
}

export interface BulkImportRequest {
  format: BulkImportFormat;
  content: string;
  dryRun?: boolean;
}

export interface BulkImportCommitResult {
  dryRun: boolean;
  importedCount: number;
  validCount: number;
  errorCount: number;
  validItems: CreateQuestionInput[];
  createdItems?: QuestionBankItem[];
  errors: BulkImportError[];
}
