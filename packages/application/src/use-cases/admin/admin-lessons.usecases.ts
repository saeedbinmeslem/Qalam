/**
 * @file admin-lessons.usecases.ts
 * @description إدارة الدروس. قاعدة الجودة: أي تعديل على محتوى الدرس (الفيديو أو المقطع أو العنوان
 * أو المفهوم أو القناة أو الملخص) يُسقط وسم «مراجعة بشرية» والاعتماد للنشر (ومعه سحب هرمي للآباء الفارغة
 * إن كان الدرس معتمدًا قبل التعديل)، فلا يبقى درس معتمدًا بعد تغييره.
 * وسم المراجعة والاعتماد لا يُمنح إلا عبر SetLessonReviewUseCase أو PublishLessonUseCase أو ApproveLessonsUseCase.
 */

import {
  Lesson,
  VideoSegment,
  createCourseId,
  createLessonId,
  createModuleId,
  parseCloudinaryVideoUrl,
  parseTimecode,
  parseYouTubeVideoId,
  toWatchUrl,
  type LearningPath,
} from '@qalam/domain';
import { NotFoundError } from '../../errors.js';
import { requireAdmin, loadPath, type AdminDeps, type AdminRequest } from './admin-deps.js';

/** حقول الدرس كما تُدخل في النموذج (روابط وتوقيتات نصية) */
export interface LessonFields {
  title: string;
  /** رابط يوتيوب أو معرّف الفيديو */
  videoUrl: string;
  /** «1:23» أو ثوانٍ */
  start: string;
  end: string;
  channelName: string;
  language: string;
  summary: string;
  /** ملاحظات المالك عن المحتوى (أساس توليد الأسئلة؛ لا تُعرض للمتعلم) */
  notes?: string;
  /** رابط فيديو مرفوع إلى Cloudinary؛ إن وُجد حلّ محل رابط يوتيوب */
  mediaUrl?: string;
  /** مدة الفيديو المرفوع بالثواني (يرسلها Cloudinary)، تُستعمل نهايةً للمقطع إن تُركت النهاية فارغة */
  mediaDurationSeconds?: number;
}

/** المقطع والمصدر: فيديو مرفوع (Cloudinary) أو تضمين يوتيوب */
function resolveVideo(fields: LessonFields) {
  const mediaUrl = fields.mediaUrl?.trim();
  if (mediaUrl) {
    const media = parseCloudinaryVideoUrl(mediaUrl);
    const end = fields.end.trim() !== '' ? parseTimecode(fields.end) : Math.ceil(fields.mediaDurationSeconds ?? 0);
    return {
      segment: new VideoSegment({
        videoId: media.publicId,
        startSeconds: fields.start.trim() !== '' ? parseTimecode(fields.start) : 0,
        endSeconds: end,
      }),
      sourceUrl: media.url,
      mediaUrl: media.url,
    };
  }
  const videoId = parseYouTubeVideoId(fields.videoUrl);
  return {
    segment: new VideoSegment({
      videoId,
      startSeconds: parseTimecode(fields.start),
      endSeconds: parseTimecode(fields.end),
    }),
    sourceUrl: toWatchUrl(videoId),
    mediaUrl: undefined,
  };
}

/** مفهوم الدرس من كورسه، فلا يُدخَل مع حقول الدرس */
function buildLessonChanges(fields: LessonFields) {
  return {
    title: fields.title,
    ...resolveVideo(fields),
    channelName: fields.channelName,
    language: fields.language,
    summary: fields.summary.trim() === '' ? undefined : fields.summary,
    notes: fields.notes?.trim() ? fields.notes : undefined,
  };
}

function locateModule(path: LearningPath, moduleId: string) {
  const module = path.findModule(createModuleId(moduleId));
  if (!module) throw new NotFoundError('الوحدة');
  return module;
}

export class AddLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & LessonFields & { pathId: string; moduleId: string },
  ): Promise<{ lessonId: string }> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const module = locateModule(path, request.moduleId);

    const lesson = new Lesson({
      id: createLessonId(this.deps.ids.next('les')),
      ...buildLessonChanges(request),
      reviewedByHuman: false,
      isPublished: false,
    });
    module.addLesson(lesson);
    await this.deps.paths.save(path);
    return { lessonId: lesson.id };
  }
}

export class UpdateLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & LessonFields & { pathId: string; lessonId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const found = path.findLesson(createLessonId(request.lessonId));
    if (!found) throw new NotFoundError('الدرس');

    const wasPublished = found.lesson.isPublished;
    const changes = buildLessonChanges(request);
    found.module.replaceLesson(found.lesson.update({ ...changes, reviewedByHuman: false, isPublished: false }));
    await this.deps.paths.save(wasPublished ? path.unpublishLessonTree(found.lesson.id) : path);
  }
}

export class DeleteLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; lessonId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const found = path.findLesson(createLessonId(request.lessonId));
    if (!found) throw new NotFoundError('الدرس');
    found.module.removeLesson(found.lesson.id);
    await this.deps.paths.save(path);
  }
}

export class MoveLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; lessonId: string; direction: 'up' | 'down' },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const found = path.findLesson(createLessonId(request.lessonId));
    if (!found) throw new NotFoundError('الدرس');
    found.module.moveLesson(found.lesson.id, request.direction);
    await this.deps.paths.save(path);
  }
}

/**
 * الوسيلة الوحيدة لمنح/سحب «مراجعة بشرية»؛ يقررها المالك بعد مشاهدة المقطع.
 * يتبع الاعتماد الهرمي: المنح يعتمد الوحدة والكورس والمسار دون الإخوة،
 * والسحب يسحب الآباء فقط إن لم يبقَ فيها أبناء معتمدون.
 */
export class SetLessonReviewUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; lessonId: string; reviewed: boolean },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const found = path.findLesson(createLessonId(request.lessonId));
    if (!found) throw new NotFoundError('الدرس');
    if (request.reviewed) {
      await this.deps.paths.save(path.publishLessonTree(found.lesson.id));
      return;
    }
    // سحب وسم المراجعة صراحةً يمسح الوسم والنشر معًا (بخلاف سحب النشر المؤقت الذي يُبقي سجل المراجعة)
    const wasPublished = found.lesson.isPublished;
    found.module.replaceLesson(found.lesson.update({ reviewedByHuman: false, isPublished: false }));
    await this.deps.paths.save(wasPublished ? path.unpublishLessonTree(found.lesson.id) : path);
  }
}

/**
 * اعتماد دفعة من الدروس بضغطة واحدة: كل دروس كورس (`courseId`) أو كل دروس وحدة (`moduleId`)
 * وفق الاعتماد الهرمي (مع اعتماد الآباء حتى المسار ودون المساس بالإخوة).
 * القرار قرار المالك كالاعتماد الفردي، ويعيد عدد الدروس التي لم تكن معتمدة ومراجعة سابقًا.
 */
export class ApproveLessonsUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string } & ({ courseId: string } | { moduleId: string }),
  ): Promise<{ approved: number }> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);

    let approved = 0;
    let ancestorsUnpublished = false;
    let updatedPath: LearningPath;

    if ('courseId' in request) {
      const course = path.findCourse(createCourseId(request.courseId));
      if (!course) throw new NotFoundError('الكورس');
      approved = course.pendingLessonsCount;
      ancestorsUnpublished = !path.isPublished || !course.isPublished || course.modules.some((m) => !m.isPublished);
      updatedPath = path.publishCourseTree(course.id);
    } else {
      const module = locateModule(path, request.moduleId);
      const course = path.courseOfModule(module.id)!;
      approved = module.pendingLessonsCount;
      ancestorsUnpublished = !path.isPublished || !course.isPublished || !module.isPublished;
      updatedPath = path.publishModuleTree(module.id);
    }

    if (approved > 0 || ancestorsUnpublished) await this.deps.paths.save(updatedPath);
    return { approved };
  }
}
