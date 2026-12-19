import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Lora } from 'next/font/google';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

const lora = Lora({
  subsets: ['latin', 'vietnamese'],
  weight: ['600', '700'],
  variable: '--font-lora',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Classroom Quiz — Quản lý câu hỏi & Theo dõi tiến độ học viên',
  description:
    'Hệ thống quản lý câu hỏi 4 dạng (Trắc nghiệm 4 đáp án, Đúng/Sai, Điền từ, Flashcard) và theo dõi tiến độ học tập hai chiều cho Giảng viên và Học viên.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`${beVietnamPro.variable} ${lora.variable}`}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
