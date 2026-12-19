# AGENT.md — Engineering Constitution & Architecture Contract

> **Dự án:** Phần mềm Quản lý Câu hỏi (4 dạng) & Theo dõi Tiến độ Học viên (`classroom-quiz`)
> **Mục đích file này:** Quy định bắt buộc cho mọi AI Agent và kỹ sư khi phân tích, thiết kế, viết code, sửa lỗi và kiểm thử. Mọi quyết định kỹ thuật phải tuân thủ tuyệt đối tài liệu này để không phát sinh lỗi logic, không chồng chéo phụ thuộc và sửa một module không làm hỏng các module khác.

---

## 1. Phạm vi sản phẩm & Stack cố định

### 1.1. Hai không gian người dùng
1. **Teacher Studio (`/teacher`):** Quản lý Kho câu hỏi 4 dạng (CRUD + Import/Export), quản lý Lớp học (mã lớp + QR), giao học liệu (Bài luyện tập / Đề kiểm tra / Bộ Flashcard), xem ma trận tiến độ cả lớp, phân tích câu sai nhiều nhất, xuất báo cáo Excel (`.xlsx`) và PDF tiếng Việt.
2. **Student Portal (`/student`):** Tham gia lớp bằng mã/QR, làm bài tối ưu điện thoại & máy tính với đủ 4 dạng nội dung, tự theo dõi tiến độ cá nhân (điểm số, chủ đề mạnh/yếu, sổ lỗi sai cá nhân, lịch ôn Flashcard SRS).

*(Đường mở rộng tương lai — không xây trước khi được duyệt: **M11 — Phòng thi Live 4 vòng + Máy chiếu + Top 4 Realtime** dùng lại nguyên vẹn kho câu hỏi & lớp học.)*

### 1.2. Stack công nghệ bất biến
- **Framework:** Next.js (App Router) + TypeScript (`strict: true`)
- **UI:** Tailwind CSS (responsive mobile-first 360px+ và desktop)
- **Backend / DB / Auth / Realtime:** Supabase (PostgreSQL + RLS + Supabase Auth + Supabase Realtime)
- **Deploy & VCS:** Vercel + GitHub

**Luật cứng:** Không tự ý thay đổi stack, không tự ý cài thêm thư viện ngoài danh sách đã duyệt (`zod`, `qrcode`, `lucide-react`, `exceljs`, thư viện PDF Unicode, `vitest`, `@testing-library/react`, `tsx`) nếu chưa xin phép Operator.

---

## 2. Đặc tả bất biến cho 4 dạng nội dung (Domain Invariants)

Mọi form nhập liệu, Zod schema, DB payload, động cơ chấm điểm và giao diện hiển thị phải tuân thủ đúng bảng hợp đồng sau — **không được suy diễn khác**:

| `item_type` | `public_payload` (trả cho học viên khi đang làm bài) | `answer_payload` (khóa RLS, chỉ Server đọc) | Trường `explanation` | Cách tính tiến độ / điểm |
|---|---|---|---|---|
| `mcq` | `{ options: [string, string, string, string] }` (bắt buộc đúng 4 đáp án không rỗng) | `{ correct_index: 0 \| 1 \| 2 \| 3 }` | **Có** (tùy chọn nhập, hiển thị sau khi công bố đáp án) | Chấm tự động ở Server (đúng = đủ điểm câu, sai = 0) |
| `true_false` | `{}` (chỉ dùng `prompt` làm mệnh đề khẳng định) | `{ correct_value: boolean }` | **KHÔNG DÙNG.** Ẩn ở form tạo câu của giảng viên và không hiển thị ô giải thích ở kết quả học viên (chỉ báo Đúng/Sai + đáp án đúng) | Chấm tự động ở Server (đúng = đủ điểm câu, sai = 0) |
| `fill_blank` | `{ template: string, blanks: [{ id: string, hint?: string }] }` (dùng cú pháp `{{blank_1}}`, `{{blank_2}}`...) | `{ blanks: [{ id: string, accepted: string[], case_sensitive: boolean, ignore_diacritics: boolean }] }` | Tùy chọn | Chấm ở Server sau chuẩn hóa tiếng Việt `Unicode NFC` + trim + gộp khoảng trắng. Hỗ trợ nhiều từ đồng nghĩa |
| `flashcard` | `{ front: string, hint?: string }` | `{ back: string, example?: string }` *(trả khi học viên lật thẻ trong chế độ Flashcard)* | Không dùng (dùng `back`) | **Không tính điểm bài thi.** Tính qua `flashcard_progress` (SRS Leitner Box 1..5 với 3 mức: `again`, `hard`, `mastered`) |

### Luật chống lỗi logic cho 4 dạng câu hỏi
1. **Không trộn Flashcard vào điểm thi:** Nếu `assignment.mode = 'exam'`, validator bắt buộc từ chối gắn item có `item_type = 'flashcard'`. Nếu `assignment.mode = 'mixed'`, điểm thang 10 chỉ tính trên tổng điểm các câu có chấm điểm (`mcq`, `true_false`, `fill_blank`), tiến độ `flashcard` tính riêng bằng `% thẻ đã thuộc`.
2. **Chuẩn hóa tiếng Việt cho `fill_blank` (bắt buộc 1 hàm duy nhất):**
   - Mọi so sánh đáp án điền từ đi qua `normalizeFillBlankAnswer(input, options)` trong `src/modules/grading/fill-blank-normalizer.ts`.
   - Bắt buộc thực hiện theo thứ tự: `.normalize('NFC')` → `.trim()` → gộp nhiều khoảng trắng thành 1 dấu cách → bỏ dấu câu thừa đầu/cuối → áp dụng `case_sensitive` / `ignore_diacritics`.
   - Không bao giờ so sánh chuỗi thô `===` trực tiếp trên câu trả lời học viên.
3. **Bất biến Snapshot (`assignment_items`):**
   - Khi giảng viên gắn câu từ `question_items` vào `assignments`, hệ thống **sao chép cứng** `prompt`, `public_payload`, `answer_payload`, `explanation` vào `assignment_items`.
   - Sửa hoặc xóa câu gốc trong `question_items` **tuyệt đối không** làm đổi đề đang mở hay làm sai lệch điểm/báo cáo của học viên đã nộp trước đó.

---

## 3. Kiến trúc chống chồng chéo (Strict Boundary & Dependency Law)

Để sửa một phần **không bao giờ làm hỏng phần khác**, toàn bộ mã nguồn tuân theo mô hình **4 lớp một chiều (Unidirectional Layered Architecture)**:

```text
[Layer 4] UI Pages & Components   (src/app/**, src/components/**)
                 │ chỉ gọi API HTTP hoặc đọc Server Component DTO
                 ▼
[Layer 3] API Route Handlers      (src/app/api/**)
                 │ xác thực Auth/Role + validate Zod + gọi Module Service
                 ▼
[Layer 2] Domain Modules          (src/modules/<module>/index.ts)
                 │ chỉ import từ Layer 1 hoặc public barrel của module tầng dưới
                 ▼
[Layer 1] Pure Core & Infra       (src/modules/grading, src/modules/flashcard-srs, src/lib/**)
```

### 3.1. Ma trận phụ thuộc ĐƯỢC PHÉP / BỊ CẤM

| Thành phần | Được phép import | BỊ CẤM tuyệt đối |
|---|---|---|
| `src/modules/grading/**` & `src/modules/flashcard-srs/**` | Chỉ TypeScript thuần + `zod` + types của chính nó | Cấm import `next/*`, `react`, `@supabase/*`, DB client, hoặc module khác |
| `src/modules/<A>/**` | Chỉ import `src/modules/<B>/index.ts` (public barrel) của module tầng dưới theo đồ thị phụ thuộc | **Cấm import vòng (`A → B → A`)**. Cấm chọc vào file nội bộ (`src/modules/<B>/internal/*` hoặc repo của module khác) |
| `src/components/**` | Chỉ nhận props typed từ DTO (`types.ts`), gọi `/api/*` | **Cấm** import `supabase/admin.ts`, **cấm** tính điểm ở client, **cấm** truy vấn thẳng DB cho thao tác ghi |
| `src/app/api/**` | Auth guard + Zod schema + gọi 1–2 Module Service | **Cấm** viết logic nghiệp vụ (tính điểm, tính SRS, chuẩn hóa tiếng Việt) trực tiếp trong file `route.ts` |
| `src/lib/supabase/admin.ts` | Chỉ được import trong Server Route Handlers & Server Services | **Cấm** import vào bất kỳ file `'use client'` nào |

### 3.2. Quy tắc quyền sở hữu bảng Database (Table Ownership)
Mỗi bảng PostgreSQL chỉ có **duy nhất 1 module được quyền ghi (`INSERT`/`UPDATE`/`DELETE`)** để tránh 2 nơi sửa chồng chéo cùng 1 trạng thái:

- `profiles` → chỉ `modules/auth`
- `question_items` → chỉ `modules/question-bank`
- `classes`, `class_members` → chỉ `modules/classes`
- `assignments`, `assignment_items` → chỉ `modules/assignments`
- `attempts`, `attempt_answers` → chỉ `modules/attempts` (thông qua `modules/grading` & RPC PostgreSQL)
- `flashcard_progress` → chỉ `modules/flashcard-srs`
- `modules/progress` & `modules/reports` → **CHỈ ĐỌC (Read-Only)** tổng hợp số liệu, tuyệt đối không ghi đè dữ liệu gốc của các module khác.

### 3.3. Quy tắc Contract-First (Hợp đồng giao tiếp đóng băng)
Mỗi module `src/modules/<name>/` phải tổ chức thống nhất:
- `types.ts` — Kiểu dữ liệu công khai (DTO).
- `schemas.ts` — Zod schemas validate input/output.
- `service.ts` — Logic nghiệp vụ & gọi DB/RPC.
- `index.ts` — **Cửa ngõ duy nhất** export ra ngoài.

**Khi sửa 1 module:**
- Nếu không đổi chữ ký trong `types.ts` / `schemas.ts` / `index.ts` → các module khác an toàn 100%.
- Nếu **bắt buộc** phải đổi contract → phải liệt kê toàn bộ caller đang dùng contract đó, báo trong kế hoạch, xin duyệt trước khi sửa và chạy test toàn bộ caller liên quan.

---

## 4. Luật bảo mật & toàn vẹn dữ liệu (Bắt buộc kiểm chứng)

1. **Không hardcode secrets:** Mọi biến môi trường (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TEACHER_INVITE_CODE`) phải đi qua `src/lib/env.ts` (validate bằng Zod) và khai báo mẫu trong `.env.example`.
2. **Bảo vệ tuyệt đối `answer_payload`:**
   - Học viên và role `anon` **không bao giờ** có quyền `SELECT` cột `answer_payload` / `answer_payload_snapshot` qua Supabase RLS.
   - API lấy đề (`GET /api/assignments/[id]/start` hoặc `GET /api/attempts/[id]`) chỉ select tường minh các cột công khai; không bao giờ dùng `SELECT *` rồi lọc ở client.
   - Đáp án đúng chỉ được trả về khi `attempt.status === 'submitted'` VÀ thỏa mãn `assignment.show_answer_policy` (`immediate` | `after_submit` | `after_due`).
3. **Chống tự nâng quyền (Privilege Escalation):**
   - Tài khoản đăng ký mới mặc định `role = 'student'`.
   - Đăng ký `teacher` chỉ thực hiện qua Route Handler server xác thực `TEACHER_INVITE_CODE` (so sánh an toàn bằng `crypto.timingSafeEqual`).
   - RLS trên bảng `profiles` chặn mọi lệnh `UPDATE` thay đổi cột `role` từ phía người dùng.
4. **Server-Authoritative Scoring & Chống nộp trùng:**
   - Điểm số tính 100% ở Server / PostgreSQL RPC, bỏ qua mọi trường điểm nếu client gửi lên.
   - Thời gian làm bài kiểm tra bằng `NOW()` của PostgreSQL (`NOW() <= started_at + time_limit_min + grace_sec`).
   - Ràng buộc `UNIQUE(attempt_id, assignment_item_id)` chống nộp trùng / race condition.
   - Kiểm tra `max_attempts` trong transaction trước khi tạo lượt làm mới.
5. **Di chuyển Database bất biến (Immutable Migrations):**
   - Không bao giờ sửa file migration đã chạy (`0001_*.sql`, `0002_*.sql`). Muốn đổi schema phải tạo file mới tăng dần (`0004_*.sql`) và cập nhật lại `database.types.ts`.
6. **Chống XSS & Injection:**
   - Không dùng `dangerouslySetInnerHTML` trên nội dung câu hỏi/đáp án nhập từ người dùng.
   - Validate mọi request body/query/params bằng Zod trước khi đụng vào DB.

---

## 5. Quy trình làm việc bắt buộc cho mỗi Module (10 bước)

Agent **không được gộp nhiều module trong 1 lần triển khai**. Mỗi module (`M0` → `M10`) đi đúng 10 bước:

1. **Đọc tài liệu:** Đọc lại `agent.md` và đặc tả module mục tiêu.
2. **Kiểm tra code hiện tại:** Rà các file liên quan, kiểm tra git status, chạy test nền hiện có (`npm test`) để chắc chắn hệ thống đang xanh trước khi sửa.
3. **Phân tích yêu cầu:** Liệt kê rõ input, output, edge cases và tiêu chí nghiệm thu (Acceptance Criteria).
4. **Phân tích phụ thuộc & vùng ảnh hưởng (Blast Radius):** Chỉ rõ module nào phụ thuộc vào phần sắp làm, liệt kê chính xác danh sách file sẽ tạo/sửa.
5. **Lập kế hoạch ngắn:** Trình bày thiết kế chi tiết của riêng module đó (≤ 5–8 file mỗi lần làm; nếu lớn hơn phải tách nhỏ tiếp).
6. **Chờ phê duyệt:** Dừng và chờ Operator duyệt kế hoạch khi có yêu cầu hoặc khi có thay đổi contract/schema.
7. **Triển khai đúng phạm vi:** Chỉ tạo/sửa đúng các file thuộc module hiện tại. Không tự ý refactor hay xóa file của module khác.
8. **Kiểm thử đầy đủ (Test Gate):**
   - Viết và chạy **Unit Test** cho logic nghiệp vụ (bắt buộc 100% pass cho grading, NFC normalizer, SRS, validation).
   - Viết và chạy **Integration / Security Test** cho API & RLS (kiểm tra chống lộ đáp án, chống nộp trùng, chặn sai role).
   - Chạy lại **toàn bộ bộ test cũ (Regression Test)** để chứng minh không làm hỏng các module trước.
9. **Kiểm tra kiểu & Build Gate:**
   - `npx tsc --noEmit` → **0 lỗi TypeScript** (cấm dùng `@ts-ignore`, cấm dùng `any` bừa bãi).
   - `npm run build` → **Build production Next.js thành công 100%**.
   - Nếu có giao diện UI: kiểm thử thực tế trên cả desktop và mobile (`390×844`) — 0 lỗi console, 0 tràn ngang.
10. **Báo cáo cuối module:** Bắt buộc dùng đúng mẫu Mục 7 bên dưới. Không tự deploy production khi chưa được chấp thuận.

---

## 6. Lộ trình Module chuẩn (M0 → M10)

| Module | Tên & Phạm vi | Phụ thuộc vào | Cổng kiểm chứng bắt buộc |
|---|---|---|---|
| **M0** | Foundation & QA Harness (Next.js, TS strict, Tailwind, Supabase clients, `env.ts`, Vitest) | Không | `tsc --noEmit`, `npm test`, `npm run build` xanh |
| **M1** | Auth & Role Guard (`teacher` / `student`, `TEACHER_INVITE_CODE`, middleware chặn chéo) | M0 | Test chặn truy cập trái phép `/teacher` & `/api/questions` từ role `student` |
| **M2** | Database Schema (9 bảng), Indexes & RLS Policies | M0 | Kiểm chứng SQL/RLS: `student`/`anon` không đọc được `answer_payload`, không tự sửa `role` |
| **M3** | Question Bank — 4 dạng (`mcq`, `true_false` không giải thích, `fill_blank`, `flashcard`) + Import/Export | M1, M2 | Unit test Zod schema 4 dạng + parser import + UI tạo/lọc/sửa đủ 4 dạng |
| **M4** | Class Management (Mã lớp + QR) & Assignment Builder (Snapshot câu hỏi, policy đáp án) | M3 | Test snapshot: sửa câu trong kho không làm đổi nội dung trong bài đã giao |
| **M5** | Grading Engine (`mcq`, `true_false`, `fill_blank` chuẩn hóa tiếng Việt `NFC`) & Flashcard SRS (Box 1..5) | M0 | Unit test phủ 100% edge case tiếng Việt (`NFD`/`NFC`, khoảng trắng, đồng nghĩa) & SRS |
| **M6** | Student Study & Exam Interface (Mobile-First 4 dạng + RPC chấm bài nguyên tử) | M4, M5 | Test nộp bài chống trùng (409), chống quá giờ, chống lộ đáp án, test mobile `390×844` |
| **M7** | Student Personal Progress Dashboard & Sổ lỗi sai cá nhân (Mistake Notebook + Topic Mastery) | M6 | Xác minh số liệu tiến độ & luồng ôn lại câu sai cập nhật đúng sau khi làm lại |
| **M8** | Teacher Progress Analytics (Ma trận lớp, chi tiết SV, Item Analysis & log từ sai Điền từ) | M6 | Xác minh số liệu khớp DB, phân quyền chỉ GV chủ lớp xem được |
| **M9** | Report & Export (Excel `.xlsx` nhiều sheet + PDF nhúng font tiếng Việt Unicode) | M8 | Mở kiểm chứng thực tế file `.xlsx` và `.pdf` không vỡ layout, không lỗi dấu |
| **M10** | Security Audit, RLS Verification & 100-Student Load Test | M7, M9 | 100 học viên nộp đồng thời 0 lỗi 500, 0 trùng đáp án, 0 lộ đáp án → xin duyệt deploy |

---

## 7. Mẫu báo cáo bắt buộc cuối mỗi Module

Sau khi hoàn thành một module, Agent phải báo cáo ngắn gọn, trung thực theo đúng 9 mục sau:

```markdown
### Báo cáo Module [M?] — [Tên Module]
- **Mục tiêu:** ...
- **Các file đã tạo:** ...
- **Các file đã sửa:** ...
- **Các chức năng hoàn thành:** ...
- **Các test đã chạy:** (liệt kê lệnh cụ thể: `tsc`, `vitest`, `next build`, test giao diện/API)
- **Kết quả test:** (PASS/FAIL + số test pass/fail thực tế)
- **Lỗi còn tồn tại:** (nếu không có ghi rõ "Không có")
- **Rủi ro bảo mật / lưu ý cần kiểm tra:** ...
- **Việc cần làm tiếp theo:** (đề xuất chuyển sang Module kế tiếp chờ phê duyệt)
```

---

## 8. Quy tắc cấm vi phạm (Hard Red Lines)

- **Cấm** tuyên bố hoàn thành khi chưa chạy đủ `tsc --noEmit`, `npm test` và `npm run build`.
- **Cấm** sửa code của module trước theo kiểu "tiện tay dọn lại" ngoài phạm vi đã duyệt.
- **Cấm** bỏ qua lỗi test hoặc xóa/skip test để làm xanh build.
- **Cấm** gửi `answer_payload` xuống trình duyệt trong trạng thái học viên chưa được phép xem đáp án.
- **Cấm** hiển thị ô nhập/hiển thị giải thích cho dạng `true_false`.
- **Cấm** tự ý deploy lên Vercel Production trước khi Operator xác nhận duyệt.

---

## 9. Chuẩn Thiết kế Giao diện (UI/UX Contract)

- **Phong cách:** Sổ học vụ & Phiếu ôn thi hiện đại, tách biệt rõ 2 không gian:
  - **Teacher Studio (`/teacher`):** Desktop-first, sidebar gọn trái + vùng làm việc rộng (≤ 1200px), ưu tiên quét nhanh ma trận lớp 100 SV và tạo câu hỏi 4 dạng.
  - **Student Portal (`/student`):** Mobile-first (`360–430px`), Bottom Navigation 4 tab đúng tầm ngón cái trên mobile, touch target tối thiểu `44px`, phiếu OMR dạng Drawer trên mobile và cột sticky phải trên desktop.
- **CSS Design Tokens tập trung tại `src/app/globals.css`** (dễ đổi theme/màu toàn hệ thống mà không sửa logic):
  - Nền bàn làm việc `--bg-desk: #F4F6F9` · Mặt giấy `--bg-surface: #FFFFFF` · Viền `--border-line: #D6DFE9`
  - Mực chính `--ink-primary: #13263A` · Chữ phụ `--ink-secondary: #4D6278`
  - Điểm nhấn `--accent-cobalt: #1A569E`
  - Trạng thái: Đúng/Đã thuộc `--state-correct: #147A53` · Sai/Chưa nhớ `--state-wrong: #BD2B2B` · Nhớ mờ/Đánh dấu `--state-warn: #B4690E`
- **Typography:** Tiêu đề & số điểm tổng kết dùng `Lora`; toàn bộ nội dung, câu hỏi, bảng điểm dùng `Be Vietnam Pro` (`tabular-nums` cho mọi số liệu/đồng hồ; dòng câu hỏi `max-w-[66ch]`).
- **Cô lập Component theo 4 dạng nội dung:** Mỗi dạng tách riêng thành 1 editor (`src/components/question-editors/*`) và 1 renderer (`src/components/question-renderers/*`) để chỉnh giao diện 1 dạng không ảnh hưởng 3 dạng còn lại.

