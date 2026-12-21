/**
 * @file module.ts
 * @description كيان الوحدة التعليمية (Module Entity)
 *
 * الوحدة التعليمية هي مجموعة منظمة من الدروس تغطي موضوعاً مترابطاً
 * (مثال: وحدة "الأساسيات والمدخلات"، وحدة "جمل التحكم والتكرار").
 */

import type { LessonId, ModuleId } from '../value-objects/identifiers.js';
import { Lesson } from './lesson.js';

export interface ModuleProps {
  id: ModuleId;
  /** عنوان الوحدة بالعربية */
  title: string;
  /** وصف أهداف الوحدة التعليمية */
  description: string;
  /** ترتيب الوحدة داخل المسار (يبدأ من 1) */
  orderIndex: number;
  /** الدروس المندرجة تحت هذه الوحدة */
  lessons?: Lesson[];
  /** هل الوحدة معتمدة للنشر؟ الافتراضي: false (تُدار عبر الاعتماد الهرمي في LearningPath) */
  isPublished?: boolean;
}

export class Module {
  readonly id: ModuleId;
  readonly title: string;
  readonly description: string;
  readonly orderIndex: number;
  readonly isPublished: boolean;
  private _lessons: Lesson[];

  constructor(props: ModuleProps) {
    if (!props.title || props.title.trim().length === 0) {
      throw new Error('عنوان الوحدة مطلوب ولا يمكن أن يكون فارغاً');
    }

    if (props.orderIndex < 1) {
      throw new Error('ترتيب الوحدة يجب أن يبدأ من 1 أو أعلى');
    }

    this.id = props.id;
    this.title = props.title.trim();
    this.description = props.description.trim();
    this.orderIndex = props.orderIndex;
    this._lessons = [...(props.lessons ?? [])];
    this.isPublished = props.isPublished ?? false;
  }

  /**
   * قائمة دروس الوحدة (نسخة غير قابلة للتعديل المباشر من الخارج)
   */
  get lessons(): readonly Lesson[] {
    return Object.freeze([...this._lessons]);
  }

  /**
   * إجمالي عدد الدروس في الوحدة
   */
  get lessonsCount(): number {
    return this._lessons.length;
  }

  /** عدد الدروس المنشورة حاليًا في الوحدة */
  get publishedLessonsCount(): number {
    return this._lessons.filter((l) => l.isPublished).length;
  }

  /** عدد الدروس التي لم تُنشر أو لم تُراجَع بشريًا بعد (المعيار الموحّد للاعتماد) */
  get pendingLessonsCount(): number {
    return this._lessons.filter((l) => !l.isPublished || !l.reviewedByHuman).length;
  }

  /**
   * مجموع مدد مقاطع الدروس بالثواني
   */
  get totalDurationSeconds(): number {
    return this._lessons.reduce((acc, l) => acc + l.segment.durationSeconds, 0);
  }

  /**
   * إضافة درس إلى الوحدة
   */
  addLesson(lesson: Lesson): void {
    if (this._lessons.some((l) => l.id === lesson.id)) {
      throw new Error(`الدرس ذو المعرّف ${lesson.id} موجود بالفعل في هذه الوحدة`);
    }
    this._lessons.push(lesson);
  }

  findLesson(lessonId: LessonId): Lesson | undefined {
    return this._lessons.find((l) => l.id === lessonId);
  }

  /** استبدال درس موجود بنسخته المعدّلة مع بقاء موضعه */
  replaceLesson(lesson: Lesson): void {
    const index = this.indexOfLesson(lesson.id);
    this._lessons[index] = lesson;
  }

  removeLesson(lessonId: LessonId): void {
    this._lessons.splice(this.indexOfLesson(lessonId), 1);
  }

  /** تحريك درس موضعًا واحدًا؛ لا شيء يحدث عند الحافة */
  moveLesson(lessonId: LessonId, direction: 'up' | 'down'): void {
    const index = this.indexOfLesson(lessonId);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= this._lessons.length) return;
    const [lesson] = this._lessons.splice(index, 1) as [Lesson];
    this._lessons.splice(target, 0, lesson);
  }

  /** نسخة جديدة بعنوان/وصف معدَّلين، وبقية الحالة كما هي */
  updateDetails(details: { title: string; description: string }): Module {
    return new Module({
      id: this.id,
      title: details.title,
      description: details.description,
      orderIndex: this.orderIndex,
      lessons: this._lessons,
      isPublished: this.isPublished,
    });
  }

  withOrderIndex(orderIndex: number): Module {
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex,
      lessons: this._lessons,
      isPublished: this.isPublished,
    });
  }

  /** اعتماد الوحدة وحدها للنشر (نسخة جديدة)؛ للاعتماد الهرمي مع الدروس استخدم withPublishedSubtree أو LearningPath */
  publish(): Module {
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex: this.orderIndex,
      lessons: [...this._lessons],
      isPublished: true,
    });
  }

  /** إلغاء اعتماد الوحدة وحدها (نسخة جديدة)؛ للسحب الهرمي استخدم withPublishedSubtree أو LearningPath */
  unpublish(): Module {
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex: this.orderIndex,
      lessons: [...this._lessons],
      isPublished: false,
    });
  }

  /** نسخة جديدة بضبط حالة النشر للوحدة وكل دروسها (دون المساس بالكائن الأصلي) */
  withPublishedSubtree(published: boolean): Module {
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex: this.orderIndex,
      lessons: this._lessons.map((l) => (published ? l.publish() : l.unpublish())),
      isPublished: published,
    });
  }

  /**
   * نسخة جديدة بضبط حالة النشر لدرس واحد داخل الوحدة؛
   * عند الاعتماد تُعتمد الوحدة تلقائيًا، وعند السحب تُسحب فقط إن لم يبقَ فيها درس معتمد
   * (ولا يتحوّل أب غير معتمد إلى معتمد أثناء السحب).
   */
  withLessonPublished(lessonId: LessonId, published: boolean): Module {
    const index = this.indexOfLesson(lessonId);
    const lessons = this._lessons.map((l, i) => (i === index ? (published ? l.publish() : l.unpublish()) : l));
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex: this.orderIndex,
      lessons,
      isPublished: published ? true : this.isPublished && lessons.some((l) => l.isPublished),
    });
  }

  /** نسخة مقصورة على الدروس المعتمدة للنشر فقط؛ تعيد null إن كانت الوحدة غير معتمدة أو بلا دروس معتمدة */
  toPublishedView(): Module | null {
    if (!this.isPublished) return null;
    const publishedLessons = this._lessons.filter((l) => l.isPublished);
    if (publishedLessons.length === 0) return null;
    return new Module({
      id: this.id,
      title: this.title,
      description: this.description,
      orderIndex: this.orderIndex,
      isPublished: this.isPublished,
      lessons: publishedLessons,
    });
  }

  private indexOfLesson(lessonId: LessonId): number {
    const index = this._lessons.findIndex((l) => l.id === lessonId);
    if (index === -1) throw new Error(`الدرس ${lessonId} غير موجود في هذه الوحدة`);
    return index;
  }
}
