export default function TeacherLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Đang tải không gian Giảng viên"
      className="space-y-6"
    >
      <div className="ds-card p-6 sm:p-7">
        <div className="h-5 w-36 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
        <div className="mt-3 h-8 w-64 max-w-full animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
        <div className="mt-2 h-4 w-96 max-w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="ds-card p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="h-6 w-44 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
              <div className="h-5 w-16 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
            </div>
            <div className="mt-4 h-4 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-[var(--bg-subtle)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
