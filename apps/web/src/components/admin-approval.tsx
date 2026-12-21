/**
 * @file admin-approval.tsx
 * @description مساعدات عرض موحّدة لحالة اعتماد ونشر الكورسات والوحدات والدروس في لوحة التحكم.
 */
import type { Course, Lesson, Module } from '@qalam/domain';

export interface ApprovalState {
  pending: number;
  approved: number;
  total: number;
  fullyApproved: boolean;
}

/** حساب حالة الاعتماد الموحّدة لكورس أو وحدة (المعيار الموحّد: منشور ومراجَع بشريًا) */
export function getApprovalState(entity: Course | Module): ApprovalState {
  const total = entity.lessonsCount;
  const pending = entity.pendingLessonsCount;
  const approved = total - pending;
  return {
    pending,
    approved,
    total,
    fullyApproved: entity.isPublished && total > 0 && pending === 0,
  };
}

/** شارة حالة النشر الموحّدة لكورس أو وحدة في كل صفحات لوحة التحكم */
export function ContainerStatusChip({ entity }: { entity: Course | Module }) {
  const state = getApprovalState(entity);
  if (state.fullyApproved) {
    return <span className="chip chip-primary text-xs">معتمد ✓</span>;
  }
  if (entity.isPublished && state.total === 0) {
    return <span className="chip chip-warn text-xs">معتمد (بلا دروس)</span>;
  }
  if (state.approved > 0 || entity.publishedLessonsCount > 0) {
    return (
      <span className="chip chip-warn text-xs">
        معتمد جزئيًا: {state.approved} من {state.total} درس
      </span>
    );
  }
  return <span className="chip chip-warn text-xs">مسودة</span>;
}

/** شارة حالة النشر والمراجعة الموحّدة لدرس واحد */
export function LessonStatusChip({ lesson }: { lesson: Lesson }) {
  if (lesson.isPublished && lesson.reviewedByHuman) {
    return <span className="chip chip-primary text-xs">معتمد ومنشور ✓</span>;
  }
  if (lesson.isPublished && !lesson.reviewedByHuman) {
    return <span className="chip chip-warn text-xs">منشور (بانتظار إعادة المراجعة)</span>;
  }
  if (!lesson.isPublished && lesson.reviewedByHuman) {
    return <span className="chip chip-warn text-xs">مسودة (مراجَع سابقًا)</span>;
  }
  return <span className="chip chip-warn text-xs">مسودة</span>;
}

export function unpublishCourseMessage(course: Course): string {
  return `سيُسحب نشر الكورس «${course.title}» وكل وحداته (${course.modules.length}) ودروسه (${course.lessonsCount})، وسيُسحب المسار تلقائيًا إن لم يبقَ فيه كورس معتمد آخر. سجل المراجعة البشرية للدروس سيبقى محفوظًا. متابعة؟`;
}

export function unpublishModuleMessage(module: Module): string {
  return `سيُسحب نشر الوحدة «${module.title}» وكل دروسها (${module.lessonsCount})، وسيُسحب الكورس ثم المسار تلقائيًا إن لم يبقَ فيهما محتوى معتمد آخر. سجل المراجعة البشرية للدروس سيبقى محفوظًا. متابعة؟`;
}

export function unpublishLessonMessage(lessonTitle: string): string {
  return `سيُسحب نشر الدرس «${lessonTitle}»، وستُسحب وحدته ثم كورسه ثم مساره تلقائيًا إن لم يبقَ فيها محتوى معتمد آخر. سجل المراجعة البشرية سيبقى محفوظًا. متابعة؟`;
}

export function revokeReviewMessage(lessonTitle: string): string {
  return `سيُسحب وسم «المراجعة البشرية» عن الدرس «${lessonTitle}» ويُسحب نشره (مع الآباء إن خلت من محتوى معتمد). متابعة؟`;
}
