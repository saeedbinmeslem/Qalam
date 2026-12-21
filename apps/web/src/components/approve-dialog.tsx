'use client';

/**
 * @file approve-dialog.tsx
 * @description نافذة تأكيد الاعتماد الجماعي (كورس أو وحدة) بهوية المنصة.
 * - وضع «الدروس»: يوضّح الأثر الهرمي الكامل (الأبناء + الآباء + عدم تأثر الإخوة)، مع خيار اعتماد مسودات الاختبارات معه.
 * - وضع «الاختبارات»: يظهر حين لا يبقى درس معلّق وتبقى مسودات اختبارات، ويعتمد الاختبارات وحدها.
 * الإجراء نفسه (server action) يُمرَّر من الصفحة؛ والتحقق من الصلاحية في الخادم.
 */
import { useId, useRef } from 'react';

interface ApproveDialogProps {
  /** approveLessonsAction في وضع الدروس، وapproveQuizzesAction في وضع الاختبارات */
  action: (data: FormData) => Promise<void>;
  /** حقول مخفية: pathId + (courseId أو moduleId) + returnTo */
  fields: Record<string, string>;
  mode: 'lessons' | 'quizzes';
  /** «الكورس» أو «الوحدة» */
  scope: 'الكورس' | 'الوحدة';
  /** نص الزر الذي يفتح النافذة (اختياري) */
  triggerLabel?: string;
  /** عنوان المسار لتوضيح الأثر الهرمي */
  pathTitle?: string;
  /** عدد الوحدات داخل الكورس (يُعرض في وضع الكورس) */
  modulesCount?: number;
  /** إجمالي الدروس في النطاق */
  totalLessons?: number;
  pendingLessons: number;
  pendingQuizzes: number;
  className?: string;
}

export function ApproveDialog({
  action,
  fields,
  mode,
  scope,
  triggerLabel,
  pathTitle,
  modulesCount = 0,
  totalLessons,
  pendingLessons,
  pendingQuizzes,
  className,
}: ApproveDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const isLessons = mode === 'lessons';
  const count = isLessons ? pendingLessons : pendingQuizzes;
  const trigger =
    triggerLabel ?? (isLessons ? `اعتماد ${scope} للنشر` : `اعتماد اختبارات ${scope} (${count})`);
  const resolvedTotal = totalLessons ?? pendingLessons;
  const pathNote = pathTitle ? ` («${pathTitle}»)` : '';

  const description = (() => {
    if (!isLessons) {
      return `دروس ${scope} معتمدة، وبقي ${pendingQuizzes} سؤالًا في الاختبارات بانتظار اعتمادك. هل تريد اعتمادها الآن؟`;
    }
    if (scope === 'الكورس') {
      if (resolvedTotal === 0) {
        return `هذا الكورس لا يضم دروسًا بعد. سيُعتمد الكورس والمسار${pathNote} هيكليًا، لكنه لن يظهر للمتعلمين قبل إضافة درس معتمد. الكورسات الأخرى لن تتأثر.`;
      }
      const pendingNote =
        pendingLessons > 0 && pendingLessons < resolvedTotal
          ? `(${pendingLessons} منها بانتظار الاعتماد) `
          : '';
      return `سيُعتمد هذا الكورس بكل وحداته (${modulesCount}) ودروسه (${resolvedTotal}) ${pendingNote}كما سيُعتمد المسار${pathNote} تلقائيًا. الكورسات الأخرى لن تتأثر.`;
    }
    if (resolvedTotal === 0) {
      return `هذه الوحدة لا تضم دروسًا بعد. ستُعتمد الوحدة وكورسها والمسار${pathNote} هيكليًا، لكنها لن تظهر للمتعلمين قبل إضافة درس معتمد. الوحدات والكورسات الأخرى لن تتأثر.`;
    }
    const pendingNote =
      pendingLessons > 0 && pendingLessons < resolvedTotal
        ? `(${pendingLessons} منها بانتظار الاعتماد) `
        : '';
    return `ستُعتمد هذه الوحدة بكل دروسها (${resolvedTotal}) ${pendingNote}كما سيُعتمد كورسها والمسار${pathNote} تلقائيًا. الوحدات والكورسات الأخرى لن تتأثر.`;
  })();

  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        {trigger}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(event) => {
          // النقر على الخلفية المعتمة يغلق النافذة
          if (event.target === dialog.current) dialog.current?.close();
        }}
        className="m-auto w-[min(92vw,28rem)] rounded-lg border border-outline-variant bg-surface-container-lowest p-0 text-on-surface shadow-xl backdrop:bg-scrim/50 backdrop:backdrop-blur-sm"
      >
        <form
          action={async (data) => {
            // تُغلق النافذة أولًا ثم يبدأ الإجراء في الخادم
            dialog.current?.close();
            await action(data);
          }}
          className="p-6"
        >
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}

          <div className="mb-4 flex items-center gap-3">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-lg text-on-secondary-container">
              ✓
            </span>
            <h2 id={titleId} className="font-display text-lg font-bold">
              {isLessons ? `اعتماد ${scope}` : 'اعتماد الاختبارات'}
            </h2>
          </div>

          <p className="text-sm leading-relaxed text-on-surface-variant">{description}</p>

          {isLessons && pendingQuizzes > 0 ? (
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-md border border-outline-variant bg-surface-container-low p-3">
              <input type="checkbox" name="withQuizzes" defaultChecked className="mt-1 size-4 accent-[var(--color-primary)]" />
              <span className="text-sm">
                <span className="block font-medium">اعتماد الاختبارات مع الدروس</span>
                <span className="block text-xs text-on-surface-variant">
                  {pendingQuizzes} سؤالًا بانتظار الاعتماد. إن أزلت العلامة تُعتمد الدروس فقط ويتحول الزر إلى «اعتماد الاختبارات».
                </span>
              </span>
            </label>
          ) : null}

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-outlined btn-sm" onClick={() => dialog.current?.close()}>
              إلغاء
            </button>
            <button type="submit" className="btn-filled">
              {isLessons ? `نعم، اعتمد ${scope}` : 'اعتمد الاختبارات'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
