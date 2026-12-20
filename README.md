# Classroom Quiz

Ứng dụng web quản lý ngân hàng câu hỏi và theo dõi tiến độ học tập giữa giảng viên và học viên. Phiên bản đang chạy tại https://classroom-quiz-ten.vercel.app.

## Chức năng chính

Giảng viên quản lý nội dung tại `/teacher`. Kho câu hỏi hỗ trợ 4 dạng học liệu dùng lại cho nhiều lớp:

- Trắc nghiệm 4 đáp án có lời giải thích sau khi công bố.
- Câu Đúng / Sai chỉ chấm và hiển thị kết quả Đúng hoặc Sai, không có phần giải thích.
- Điền từ vào chỗ trống dùng cú pháp `{{blank_1}}`, hỗ trợ nhiều chỗ trống, danh sách từ đồng nghĩa và chuẩn hóa tiếng Việt Unicode NFC ở phía server (chấp nhận cả kiểu bỏ dấu cũ và mới như "hoà" và "hòa").
- Thẻ Flashcard 2 mặt theo dõi mức độ thuộc bằng hệ thống 5 hộp Leitner (Chưa nhớ, Nhớ mờ, Đã thuộc).

Từ kho câu hỏi, giảng viên tạo lớp học với mã 6 ký tự kèm mã QR tải về dạng PNG, sau đó tạo bài giao theo 4 chế độ (`practice`, `exam`, `flashcard_deck`, `mixed`). Mỗi bài giao lưu một bản chụp (snapshot) câu hỏi độc lập, nên việc sửa hoặc xóa câu gốc trong kho không làm lệch điểm các bài đã thi. Trang tiến độ lớp hiển thị ma trận điểm của học viên, thống kê câu sai nhiều nhất (kèm các từ hay gõ sai ở câu điền từ) và xuất báo cáo Excel 4 sheet (`.xlsx`) hoặc PDF tiếng Việt (`.pdf`).

Học viên học và làm bài tại `/student` trên điện thoại hoặc máy tính. Sau khi nhập mã lớp hoặc quét QR, học viên làm bài với phiếu trả lời OMR, tự theo dõi điểm trung bình và mức nắm vững theo từng chủ đề tại `/student/progress`, đồng thời ôn lại riêng các câu từng làm sai tại `/student/mistakes`.

## Công nghệ sử dụng

- Next.js 15 (App Router), React 19, TypeScript (`strict: true`)
- Tailwind CSS v4
- Supabase (PostgreSQL, Auth, Row Level Security)
- Zod, `qrcode`, `exceljs`, `pdfmake` (nhúng font Roboto tiếng Việt), Vitest
- Triển khai trên Vercel

## Bảo mật và chấm điểm

Toàn bộ logic chấm điểm chạy ở server và ghi kết quả qua hàm PostgreSQL nguyên tử `submit_graded_attempt`. Ràng buộc `UNIQUE (attempt_id, assignment_item_id)` chặn nộp trùng, còn hạn giờ làm bài kiểm tra bằng đồng hồ `NOW()` của PostgreSQL.

Các bảng chứa đáp án (`question_items` và `assignment_items`) khóa hoàn toàn quyền `SELECT` trực tiếp đối với học viên và người dùng chưa đăng nhập thông qua Supabase RLS. Học viên chỉ nhận phần nội dung công khai qua hàm `get_assignment_public_items`, còn đáp án chỉ trả về khi thỏa mãn chính sách công bố của bài giao (`immediate`, `after_submit`, `after_due`). Tài khoản đăng ký mới mặc định có quyền `student`; đăng ký `teacher` cần mã mời `TEACHER_INVITE_CODE` kiểm tra bằng `crypto.timingSafeEqual` ở server.

## Cấu trúc thư mục

```text
classroom-quiz/
├── agent.md                 # Quy chuẩn kiến trúc, rào chắn phụ thuộc và bảo mật
├── supabase/migrations/     # 5 file SQL migration (0001 đến 0005)
├── src/
│   ├── app/                 # Trang giao diện (/teacher, /student, /login) và API Routes
│   ├── components/          # UI tách riêng cho từng dạng câu (editors, renderers)
│   ├── lib/                 # Validate biến môi trường (env.ts) và Supabase clients
│   └── modules/             # Các module nghiệp vụ tách lớp, giao tiếp qua index.ts
└── tests/
    ├── unit/                # Unit test chấm điểm, SRS, auth, schema, báo cáo
    ├── integration/         # Kiểm toán bảo mật và mô phỏng 100 học viên đồng thời
    └── load/                # Script bắn 100 kết nối HTTP đồng thời (live-http-load.mjs)
```

Chi tiết quy tắc tách tầng và quyền sở hữu bảng dữ liệu nằm trong [agent.md](./agent.md).

## Cài đặt và chạy cục bộ

Yêu cầu Node.js 20 trở lên và một project Supabase.

1. Cài gói phụ thuộc:

```bash
npm install
```

2. Tạo file `.env.local` từ mẫu `.env.example` và điền thông tin project Supabase:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
TEACHER_INVITE_CODE=your-secret-teacher-code
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

3. Mở Supabase SQL Editor và chạy lần lượt 5 file trong `supabase/migrations/` theo đúng thứ tự:
   - `0001_core_schema.sql`
   - `0002_rls_policies.sql`
   - `0003_grading_and_progress_rpc.sql`
   - `0004_role_grants.sql`
   - `0005_revoke_authenticated_ddl.sql`

4. Khởi chạy môi trường phát triển:

```bash
npm run dev
```

Mở `http://localhost:3000` trên trình duyệt. Endpoint `GET /api/health` trả về trạng thái cấu hình Supabase.

## Lệnh kiểm tra

```bash
npm run typecheck    # Kiểm tra kiểu TypeScript (tsc --noEmit)
npm test             # Chạy toàn bộ 167 unit test, security audit và load test 100 SV
npm run build        # Build bản production Next.js
```

Kiểm tra tải HTTP thực tế trên server đang chạy:

```bash
node tests/load/live-http-load.mjs --url http://localhost:3000 --concurrency 100
```

## Triển khai trên Vercel

Import repo này vào Vercel, giữ mặc định Framework Preset là `Next.js`, khai báo đủ 5 biến môi trường giống `.env.local` (với `NEXT_PUBLIC_APP_URL` đặt bằng domain `.vercel.app` của dự án) rồi bấm Deploy. Trên gói Supabase Free, cơ sở dữ liệu sẽ tự tạm dừng nếu 7 ngày liên tiếp không có truy cập; khi cần dùng lại chỉ cần bấm Restore trong Supabase Dashboard.
