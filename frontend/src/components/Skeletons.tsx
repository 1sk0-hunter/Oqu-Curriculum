export function DashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Загрузка данных">
      {/* Hero Skeleton */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="w-full max-w-xl space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="h-3.5 w-36 rounded-full bg-brand-100" />
              <div className="h-3.5 w-44 rounded-full bg-slate-200" />
            </div>
            <div className="h-7 w-4/5 rounded-lg bg-slate-200" />
            <div className="h-4 w-full rounded bg-slate-100" />
          </div>
          <div className="flex gap-2.5">
            <div className="h-10 w-40 rounded-xl bg-slate-100" />
            <div className="h-10 w-44 rounded-xl bg-brand-100" />
          </div>
        </div>
      </section>

      {/* 3 Core Decision Row Skeletons */}
      {[0, 1, 2].map((idx) => (
        <section
          key={idx}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-1 items-start gap-3.5">
              <div className="h-9 w-9 shrink-0 rounded-xl bg-slate-200" />
              <div className="flex-1 space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-3 w-28 rounded-full bg-slate-200" />
                  <div className="h-5 w-28 rounded-full bg-slate-100" />
                </div>
                <div className="h-6 w-3/4 rounded-lg bg-slate-200" />
                <div className="h-4 w-5/6 rounded bg-slate-100" />
                {idx === 0 && (
                  <div className="mt-3 grid gap-2.5 pt-1 sm:grid-cols-3">
                    <div className="h-20 rounded-xl bg-slate-100" />
                    <div className="h-20 rounded-xl bg-slate-100" />
                    <div className="h-20 rounded-xl bg-slate-100" />
                  </div>
                )}
                {idx === 1 && (
                  <div className="mt-3 grid gap-2.5 pt-1 sm:grid-cols-2">
                    <div className="h-24 rounded-xl bg-slate-100" />
                    <div className="h-24 rounded-xl bg-slate-100" />
                  </div>
                )}
              </div>
            </div>
            <div className="h-9 w-36 shrink-0 rounded-xl bg-slate-100" />
          </div>
        </section>
      ))}

      {/* Bottom 2 Quick Cards Skeleton */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="h-3.5 w-36 rounded bg-slate-200" />
          <div className="mt-3 h-4 w-full rounded bg-slate-100" />
          <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />
        </div>
        <div className="h-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="h-3.5 w-40 rounded bg-slate-200" />
          <div className="mt-3 h-4 w-full rounded bg-slate-100" />
          <div className="mt-2 h-4 w-3/4 rounded bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

export function MemoSkeleton() {
  return (
    <div
      className="mt-5 grid grid-cols-1 gap-6 animate-pulse lg:grid-cols-12"
      aria-busy="true"
      aria-label="Формирование записки"
    >
      {/* Left column: Official Memo */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-5 lg:col-span-6">
        <div className="flex items-center justify-between">
          <div className="h-6 w-52 rounded-full bg-amber-100/80" />
          <div className="h-4 w-24 rounded bg-slate-200" />
        </div>
        <div className="h-12 w-full rounded-lg bg-white ring-1 ring-slate-200/70" />
        <div className="h-6 w-4/5 rounded-lg bg-slate-200" />
        <div className="space-y-2">
          <div className="h-3.5 w-full rounded bg-slate-200/80" />
          <div className="h-3.5 w-11/12 rounded bg-slate-200/80" />
          <div className="h-3.5 w-4/5 rounded bg-slate-200/80" />
        </div>
        <div className="space-y-2 pt-1">
          <div className="h-12 w-full rounded-lg bg-white ring-1 ring-slate-200/70" />
          <div className="h-12 w-full rounded-lg bg-white ring-1 ring-slate-200/70" />
          <div className="h-12 w-full rounded-lg bg-white ring-1 ring-slate-200/70" />
        </div>
        <div className="h-16 w-full rounded-xl bg-brand-50/80" />
      </div>

      {/* Right column: 45-min Lesson Plan */}
      <div className="space-y-3.5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
        <div className="h-4 w-44 rounded bg-brand-100" />
        <div className="h-6 w-3/4 rounded-lg bg-slate-200" />
        <div className="h-4 w-full rounded bg-slate-100" />
        <div className="space-y-3 pt-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="rounded-xl border border-slate-200/80 p-3.5">
              <div className="flex items-center justify-between">
                <div className="h-4 w-40 rounded bg-slate-200" />
                <div className="h-5 w-16 rounded-full bg-slate-100" />
              </div>
              <div className="mt-2 h-3.5 w-full rounded bg-slate-100" />
              <div className="mt-1.5 h-3.5 w-5/6 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TableSkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="animate-pulse">
          <td className="px-2.5 py-2.5">
            <div className="h-4 w-20 rounded bg-slate-200" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-4 w-8 rounded bg-slate-200" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-4 w-12 rounded bg-slate-100" />
          </td>
          <td className="px-2.5 py-2.5">
            <div className="h-4 w-32 rounded bg-slate-200" />
            <div className="mt-1 h-3 w-14 rounded bg-slate-100" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-4 w-12 rounded bg-slate-100" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-4 w-6 rounded bg-slate-100" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-4 w-6 rounded bg-slate-100" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-7 w-14 rounded-lg bg-slate-100" />
          </td>
          <td className="px-2 py-2.5">
            <div className="h-7 w-14 rounded-lg bg-slate-100" />
          </td>
          <td className="px-2.5 py-2.5 text-right">
            <div className="ml-auto h-6 w-16 rounded bg-slate-100" />
          </td>
        </tr>
      ))}
    </>
  );
}
