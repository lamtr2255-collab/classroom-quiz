import { z } from 'zod';
import { isValidJoinCodeFormat, normalizeJoinCode } from './join-code';
import { CLASS_MEMBER_STATUSES } from './types';

export const classIdSchema = z.string().uuid('ID lớp học không hợp lệ.');

export const studentIdSchema = z.string().uuid('ID học viên không hợp lệ.');

export const joinCodeSchema = z
  .string()
  .transform((value) => normalizeJoinCode(value))
  .refine((value) => isValidJoinCodeFormat(value), {
    message:
      'Mã lớp phải gồm đúng 6 ký tự hợp lệ (A–Z, 2–9; không chứa 0, O, 1, I, L).',
  });

export const createClassSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Tên lớp học phải có ít nhất 2 ký tự.')
      .max(120, 'Tên lớp học không được vượt quá 120 ký tự.'),
    subject: z
      .string()
      .trim()
      .max(120, 'Tên môn học không được vượt quá 120 ký tự.')
      .optional()
      .default(''),
  })
  .strict();

export const updateClassSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Tên lớp học phải có ít nhất 2 ký tự.')
      .max(120, 'Tên lớp học không được vượt quá 120 ký tự.')
      .optional(),
    subject: z
      .string()
      .trim()
      .max(120, 'Tên môn học không được vượt quá 120 ký tự.')
      .optional(),
    isArchived: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Cần ít nhất một trường dữ liệu để cập nhật lớp học.',
  });

export const joinClassSchema = z
  .object({
    joinCode: joinCodeSchema,
  })
  .strict();

export const updateClassMemberStatusSchema = z
  .object({
    status: z.enum(CLASS_MEMBER_STATUSES, {
      errorMap: () => ({
        message: 'Trạng thái thành viên lớp không hợp lệ.',
      }),
    }),
  })
  .strict();
