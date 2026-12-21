/**
 * @file admin-publish.usecases.ts
 * @description اعتماد/إلغاء اعتماد المسارات والكورسات والوحدات والدروس هرميًا (Cascade Up + Cascade Down):
 * - عند الاعتماد: يُعتمد العنصر وكل ما تحته وكل آبائه، دون المساس بالإخوة.
 * - عند السحب: يُسحب العنصر وكل ما تحته، ويُسحب كل أب فقط إن لم يبقَ فيه أي ابن معتمد.
 */

import { createCourseId, createLessonId, createModuleId } from '@qalam/domain';
import { NotFoundError } from '../../errors.js';
import { requireAdmin, loadPath, type AdminDeps, type AdminRequest } from './admin-deps.js';

/** اعتماد/إلغاء اعتماد مسار بكل كورساته ووحداته ودروسه */
export class PublishPathUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    await this.deps.paths.save(request.publish ? path.publishPathTree() : path.unpublishPathTree());
  }
}

/** اعتماد/إلغاء اعتماد كورس مع وحداته ودروسه وتحديث حالة مساره (لا يمس بقية الكورسات) */
export class PublishCourseUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; courseId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const courseId = createCourseId(request.courseId);
    if (!path.findCourse(courseId)) throw new NotFoundError('الكورس');
    await this.deps.paths.save(request.publish ? path.publishCourseTree(courseId) : path.unpublishCourseTree(courseId));
  }
}

/** اعتماد/إلغاء اعتماد وحدة مع دروسها وتحديث حالة كورسها ومسارها (لا يمس الإخوة) */
export class PublishModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; moduleId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const moduleId = createModuleId(request.moduleId);
    if (!path.findModule(moduleId)) throw new NotFoundError('الوحدة');
    await this.deps.paths.save(request.publish ? path.publishModuleTree(moduleId) : path.unpublishModuleTree(moduleId));
  }
}

/** اعتماد/إلغاء اعتماد درس مع تحديث حالة وحدته وكورسه ومساره (لا يمس الإخوة) */
export class PublishLessonUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; lessonId: string; publish: boolean }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const lessonId = createLessonId(request.lessonId);
    if (!path.findLesson(lessonId)) throw new NotFoundError('الدرس');
    await this.deps.paths.save(request.publish ? path.publishLessonTree(lessonId) : path.unpublishLessonTree(lessonId));
  }
}
