export default function StudentLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Đang tải không gian Học viên"
      className="space-y-5"
    >
      <div className="ds-card p-5 sm:p-7">
        <div className="h-5 w-36 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
        <div className="mt-3 h-8 w-60 max-w-full animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
        <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1].map((idx) => (
          <div key={idx} className="ds-card p-5">
            <div className="h-6 w-40 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-[var(--bg-subtle)]" />
            <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-[var(--bg-subtle)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
