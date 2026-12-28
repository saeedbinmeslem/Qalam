/**
 * @file admin-paths.usecases.ts
 * @description إدارة المسارات والكورسات والوحدات من لوحة التحكم.
 */

import {
  Course,
  LearningPath,
  Module,
  createConceptId,
  createCourseId,
  createModuleId,
  createPathId,
} from '@qalam/domain';
import { NotFoundError } from '../../errors.js';
import type { QuestionRepositoryPort } from '../../ports/question-repository.port.js';
import { requireAdmin, loadPath, type AdminDeps, type AdminRequest } from './admin-deps.js';

interface PathDetails {
  title: string;
  description: string;
  targetGoal: string;
  subject: string;
  /** غائب = بلا تغيير، فارغ = إزالة الغلاف */
  coverUrl?: string;
}

/** هل المستخدم مدير؟ (تستعمله الواجهة لإظهار اللوحة أو رفضها) */
export class CheckAdminUseCase {
  constructor(private readonly deps: AdminDeps) {}

  execute(request: AdminRequest): boolean {
    return request.actor !== null && this.deps.policy.isAdmin(request.actor.email);
  }
}

export class CreatePathUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & PathDetails): Promise<{ pathId: string }> {
    requireAdmin(this.deps.policy, request.actor);
    const path = new LearningPath({
      id: createPathId(this.deps.ids.next('path')),
      title: request.title,
      description: request.description,
      targetGoal: request.targetGoal,
      subject: request.subject,
      coverUrl: request.coverUrl,
    });
    await this.deps.paths.save(path);
    return { pathId: path.id };
  }
}

export class UpdatePathUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & PathDetails & { pathId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    await this.deps.paths.save(path.updateDetails(request));
  }
}

/** يغيّر غلاف المسار وحده (يستدعيه الرفع الخلفي عند انتهائه دون المرور بنموذج الحفظ). فارغ = إزالة */
export class SetPathCoverUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; coverUrl: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    await this.deps.paths.save(path.updateDetails({ ...path, coverUrl: request.coverUrl }));
  }
}

export class DeletePathUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    await this.deps.paths.delete(path.id);
    // مفاهيم المسار تذهب معه (في Postgres تحذفها السلسلة، وهذا يكفل المخازن الأخرى)
    for (const concept of await this.deps.concepts.findByPath(path.id)) await this.deps.concepts.delete(concept.id);
  }
}

export class AddModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; courseId: string; title: string; description: string },
  ): Promise<{ moduleId: string }> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const course = path.findCourse(createCourseId(request.courseId));
    if (!course) throw new NotFoundError('الكورس');
    const module = new Module({
      id: createModuleId(this.deps.ids.next('mod')),
      title: request.title,
      description: request.description,
      orderIndex: course.nextModuleOrderIndex,
    });
    course.addModule(module);
    await this.deps.paths.save(path);
    return { moduleId: module.id };
  }
}

export class UpdateModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; moduleId: string; title: string; description: string },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const module = path.findModule(createModuleId(request.moduleId));
    if (!module) throw new NotFoundError('الوحدة');
    path.replaceModule(module.updateDetails(request));
    await this.deps.paths.save(path);
  }
}

export class DeleteModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; moduleId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    path.removeModule(createModuleId(request.moduleId));
    await this.deps.paths.save(path);
  }
}

export class MoveModuleUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; moduleId: string; direction: 'up' | 'down' },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    path.moveModule(createModuleId(request.moduleId), request.direction);
    await this.deps.paths.save(path);
  }
}

interface CourseDetails {
  title: string;
  description: string;
  /** غائب = بلا تغيير، فارغ = إزالة الغلاف */
  coverUrl?: string;
}

/** كورس جديد داخل مفهوم من مفاهيم المسار نفسه */
export class AddCourseUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & CourseDetails & { pathId: string; conceptId: string },
  ): Promise<{ courseId: string }> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const conceptId = createConceptId(request.conceptId);
    const concept = await this.deps.concepts.findById(conceptId);
    if (!concept || concept.pathId !== path.id) throw new NotFoundError('المفهوم');
    const course = new Course({
      id: createCourseId(this.deps.ids.next('course')),
      conceptId,
      title: request.title,
      description: request.description,
      coverUrl: request.coverUrl,
      orderIndex: path.nextCourseOrderIndex,
    });
    path.addCourse(course);
    await this.deps.paths.save(path);
    return { courseId: course.id };
  }
}

export class UpdateCourseUseCase {
  constructor(private readonly deps: AdminDeps & { questions?: QuestionRepositoryPort }) {}

  /** يغيّر العنوان والوصف، وينقل الكورس إلى مفهوم آخر في المسار إن أُعطي conceptId مع مزامنة مفهوم أسئلة دروسه */
  async execute(
    request: AdminRequest & CourseDetails & { pathId: string; courseId: string; conceptId?: string },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const course = path.findCourse(createCourseId(request.courseId));
    if (!course) throw new NotFoundError('الكورس');
    const previousConceptId = course.conceptId;
    let conceptId = previousConceptId;
    if (request.conceptId && request.conceptId !== previousConceptId) {
      const concept = await this.deps.concepts.findById(createConceptId(request.conceptId));
      if (!concept || concept.pathId !== path.id) throw new NotFoundError('المفهوم');
      conceptId = concept.id;
    }
    path.replaceCourse(
      course.updateDetails({
        title: request.title,
        description: request.description,
        conceptId,
        ...(request.coverUrl !== undefined ? { coverUrl: request.coverUrl } : {}),
      }),
    );
    await this.deps.paths.save(path);

    // مزامنة concept_id في أسئلة اختبارات كل دروس الكورس عند نقله لمفهوم جديد (مع حفظ حالة الاعتماد)
    if (conceptId !== previousConceptId && this.deps.questions) {
      const lessons = course.modules.flatMap((m) => m.lessons);
      for (const lesson of lessons) {
        const list = await this.deps.questions.findByLesson(lesson.id);
        for (const q of list) {
          if (q.conceptId !== conceptId) {
            await this.deps.questions.save(q.withConceptId(conceptId));
          }
        }
      }
    }
  }
}

/** يغيّر غلاف الكورس وحده (الرفع الخلفي). فارغ = إزالة */
export class SetCourseCoverUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; courseId: string; coverUrl: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    const course = path.findCourse(createCourseId(request.courseId));
    if (!course) throw new NotFoundError('الكورس');
    path.replaceCourse(course.updateDetails({ title: course.title, description: course.description, coverUrl: request.coverUrl }));
    await this.deps.paths.save(path);
  }
}

export class DeleteCourseUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(request: AdminRequest & { pathId: string; courseId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    path.removeCourse(createCourseId(request.courseId));
    await this.deps.paths.save(path);
  }
}

export class MoveCourseUseCase {
  constructor(private readonly deps: AdminDeps) {}

  async execute(
    request: AdminRequest & { pathId: string; courseId: string; direction: 'up' | 'down' },
  ): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    const path = await loadPath(this.deps.paths, request.pathId);
    path.moveCourse(createCourseId(request.courseId), request.direction);
    await this.deps.paths.save(path);
  }
}
