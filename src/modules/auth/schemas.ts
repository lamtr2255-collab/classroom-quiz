import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Địa chỉ email không hợp lệ.')
    .max(255, 'Email tối đa 255 ký tự.'),
  password: z
    .string()
    .min(8, 'Mật khẩu phải có tối thiểu 8 ký tự.')
    .max(128, 'Mật khẩu tối đa 128 ký tự.'),
});

export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Địa chỉ email không hợp lệ.')
      .max(255, 'Email tối đa 255 ký tự.'),
    password: z
      .string()
      .min(8, 'Mật khẩu phải có tối thiểu 8 ký tự.')
      .max(128, 'Mật khẩu tối đa 128 ký tự.'),
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ và tên phải có tối thiểu 2 ký tự.')
      .max(120, 'Họ và tên tối đa 120 ký tự.'),
    role: z.enum(['student', 'teacher']).default('student'),
    studentCode: z
      .string()
      .trim()
      .max(40, 'Mã sinh viên tối đa 40 ký tự.')
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
    teacherInviteCode: z
      .string()
      .trim()
      .max(128, 'Mã mời Giảng viên không hợp lệ.')
      .optional()
      .transform((value) => (value && value.length > 0 ? value : undefined)),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'teacher' && !data.teacherInviteCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['teacherInviteCode'],
        message: 'Vui lòng nhập Mã mời Giảng viên.',
      });
    }
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
