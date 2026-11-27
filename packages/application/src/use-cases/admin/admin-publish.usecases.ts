/**
 * @file admin-publish.usecases.ts
 * @description اعتماد/إلغاء اعتماد المسارات والكورسات والوحدات والدروس.
 * كل مستوى مستقل تماماً:
 * - اعتماد المسار لا يعتمد كورساته.
 * - اعتماد الكورس لا يعتمد وحداته أو دروسه.
 * - اعتماد الوحدة لا يعتمد دروسها.
 * - اعتماد الدرس يجعله معتمداً داخل وحدته.
 */

import { createCourseId, createLessonId, createModuleId, createPathId } from '@qalam/domain';
import { NotFoundError } from '../../errors.js';
import { requireAdmin, loadPath, type AdminDeps, type AdminRequest } from './admin-deps.js';

/** اعتماد/إلغاء اعتماد مسار */
export class PublishPathUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    await this.deps.paths.save(request.publish ? path.publish() : path.unpublish());
  }
}

/** اعتماد/إلغاء اعتماد كورس */
export class PublishCourseUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; courseId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const course = path.findCourse(createCourseId(request.courseId));
    if (!course) throw new NotFoundError('الكورس');
    path.replaceCourse(request.publish ? course.publish() : course.unpublish());
    await this.deps.paths.save(path);
  }
}

/** اعتماد/إلغاء اعتماد وحدة */
export class PublishModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; moduleId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const module = path.findModule(createModuleId(request.moduleId));
    if (!module) throw new NotFoundError('الوحدة');
    path.replaceModule(request.publish ? module.publish() : module.unpublish());
    await this.deps.paths.save(path);
  }
}

/** اعتماد/إلغاء اعتماد درس */
export class PublishLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; lessonId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const found = path.findLesson(createLessonId(request.lessonId));
    if (!found) throw new NotFoundError('الدرس');
    found.module.replaceLesson(request.publish ? found.lesson.publish() : found.lesson.unpublish());
    await this.deps.paths.save(path);
  }
}
