/**
 * @file exercise.ts
 * @description كيان التمرين العملي البرمجي (PRD-15 — Python وC++ معًا من البداية).
 * يلتزم بعقد docs/evaluator-contract.md v1.1.0 دون أي اعتماديات خارجية.
 */

import type { ConceptId, ExerciseId, LessonId, PathId } from '../value-objects/identifiers.js';

export const EXERCISE_LANGUAGES = ['python', 'cpp'] as const;
export type ExerciseLanguage = (typeof EXERCISE_LANGUAGES)[number];

export const EXERCISE_VERDICTS = [
  'accepted',
  'wrong_answer',
  'compile_error',
  'time_limit_exceeded',
  'memory_limit_exceeded',
  'runtime_error',
  'internal_error',
] as const;
export type ExerciseVerdict = (typeof EXERCISE_VERDICTS)[number];

export const ERROR_CATEGORIES = [
  'syntax_error',
  'indentation_error',
  'assignment_vs_comparison',
  'off_by_one',
  'infinite_loop',
  'uninitialized_variable',
  'division_by_zero',
  'out_of_bounds',
  'type_error',
] as const;
export type ErrorCategory = (typeof ERROR_CATEGORIES)[number];

export const ERROR_CATEGORY_LABELS: Record<ErrorCategory, string> = {
  syntax_error: 'خطأ في صياغة اللغة',
  indentation_error: 'خطأ في المسافات البادئة (Indentation)',
  assignment_vs_comparison: 'خلط علامة الإسناد (=) بالمقارنة (==)',
  off_by_one: 'خطأ في حدود الحلقة أو الفهرس',
  infinite_loop: 'حلقة غير منتهية أو تجاوز الوقت',
  uninitialized_variable: 'استخدام متغير قبل تعريفه أو تهيئته',
  division_by_zero: 'قسمة على صفر',
  out_of_bounds: 'وصول خارج حدود المصفوفة أو الذاكرة',
  type_error: 'تعارض في أنواع البيانات',
};

export const EXERCISE_VERDICT_LABELS: Record<ExerciseVerdict, string> = {
  accepted: 'مقبول — اجتزت جميع الاختبارات ✓',
  wrong_answer: 'إجابة غير مطابقة للمتوقع',
  compile_error: 'خطأ في الصياغة أو التجميع',
  time_limit_exceeded: 'تجاوز الوقت المسموح',
  memory_limit_exceeded: 'تجاوز الذاكرة المسموحة',
  runtime_error: 'خطأ أثناء التشغيل',
  internal_error: 'خطأ داخلي في محرّك التقييم',
};

export interface ExerciseTestCase {
  id: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
}

export interface ExerciseProps {
  id: ExerciseId;
  pathId: PathId;
  lessonId: LessonId;
  conceptId: ConceptId;
  title: string;
  prompt: string;
  language: ExerciseLanguage;
  starterCode: string;
  testCases: readonly ExerciseTestCase[];
  status: 'draft' | 'approved';
}

export class Exercise {
  readonly id: ExerciseId;
  readonly pathId: PathId;
  readonly lessonId: LessonId;
  readonly conceptId: ConceptId;
  readonly title: string;
  readonly prompt: string;
  readonly language: ExerciseLanguage;
  readonly starterCode: string;
  readonly testCases: readonly ExerciseTestCase[];
  readonly status: 'draft' | 'approved';

  constructor(props: ExerciseProps) {
    if (!props.title.trim()) throw new Error('عنوان التمرين مطلوب');
    if (!props.prompt.trim()) throw new Error('نص التمرين مطلوب');
    if (!EXERCISE_LANGUAGES.includes(props.language)) {
      throw new Error(`لغة التمرين غير مدعومة: ${String(props.language)}`);
    }
    if (props.testCases.length === 0) {
      throw new Error('يلزم إضافة حالة اختبار واحدة على الأقل للتمرين');
    }
    this.id = props.id;
    this.pathId = props.pathId;
    this.lessonId = props.lessonId;
    this.conceptId = props.conceptId;
    this.title = props.title.trim();
    this.prompt = props.prompt.trim();
    this.language = props.language;
    this.starterCode = props.starterCode;
    this.testCases = props.testCases.map((tc) => Object.freeze({ ...tc }));
    this.status = props.status;
  }

  /** عرض آمن للمتعلم: يُخفي حالات الاختبار المخفية قبل إرسالها للمتصفح */
  publicTestCases(): ExerciseTestCase[] {
    return this.testCases.filter((tc) => !tc.isHidden).map((tc) => ({ ...tc }));
  }

  withStatus(status: 'draft' | 'approved'): Exercise {
    return new Exercise({
      id: this.id,
      pathId: this.pathId,
      lessonId: this.lessonId,
      conceptId: this.conceptId,
      title: this.title,
      prompt: this.prompt,
      language: this.language,
      starterCode: this.starterCode,
      testCases: this.testCases,
      status,
    });
  }
}

export function getErrorCategoryLabel(category: string | null | undefined): string | null {
  if (!category) return null;
  return (ERROR_CATEGORY_LABELS as Record<string, string>)[category] ?? null;
}
