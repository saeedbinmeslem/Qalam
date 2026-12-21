/**
 * @file loading.tsx
 * @description هيكل تحميل مساحة عمل الدرس المنقسمة (مطابق لتخطيط العمودين 60/40 لمنع قفز التخطيط).
 * يلزم ملف لكل مقطع جديد: React لا يُظهر fallback حدٍّ ظاهر أصلًا (مثل loading الجذر) أثناء الانتقال.
 */
export default function Loading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="القلم يفتح الدرس…"
      className="mx-auto w-full max-w-7xl px-5 py-6 md:px-8 md:py-8"
    >
      <span className="sr-only">القلم يفتح الدرس…</span>
      <div className="h-4 w-48 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
      <div className="mb-6 mt-3 flex flex-wrap items-baseline justify-between gap-4">
        <div className="h-9 w-80 max-w-full animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
        <div className="h-4 w-40 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8">
        {/* هيكل العمود الرئيسي (60%): الفيديو وشريط المعلومات */}
        <div className="min-w-0 space-y-4">
          <div className="aspect-video w-full animate-pulse rounded-xl bg-surface-container-high motion-reduce:animate-none" />
          <div className="h-4 w-56 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
          <div className="card-outlined space-y-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="h-4 w-52 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
              <div className="h-6 w-24 animate-pulse rounded-full bg-surface-container-high motion-reduce:animate-none" />
            </div>
            <div className="space-y-2 border-t border-outline-variant pt-3">
              <div className="h-3 w-20 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
              <div className="h-4 w-full animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
            </div>
            <div className="border-t border-outline-variant pt-3">
              <div className="h-8 w-44 animate-pulse rounded-full bg-surface-container-high motion-reduce:animate-none" />
            </div>
            <div className="flex justify-between gap-3 border-t border-outline-variant pt-3">
              <div className="h-9 w-36 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
              <div className="h-9 w-36 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
            </div>
          </div>
        </div>

        {/* هيكل العمود الجانبي (40%): شريط التبويبات ومحتوى اللوحة */}
        <div className="card-outlined min-w-0">
          <div className="flex gap-1 border-b border-outline-variant bg-surface-container-low p-1.5">
            <div className="h-10 flex-1 animate-pulse rounded-[var(--radius-sm)] bg-surface-container-high motion-reduce:animate-none" />
            <div className="h-10 flex-1 animate-pulse rounded-[var(--radius-sm)] bg-surface-container-high motion-reduce:animate-none" />
            <div className="h-10 flex-1 animate-pulse rounded-[var(--radius-sm)] bg-surface-container-high motion-reduce:animate-none" />
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="h-5 w-32 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
            <div className="space-y-2">
              <div className="h-4 w-full animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-surface-container-high motion-reduce:animate-none" />
            </div>
            <div className="h-8 w-40 animate-pulse rounded-full bg-surface-container-high motion-reduce:animate-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
