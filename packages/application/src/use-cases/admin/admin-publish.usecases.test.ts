import { describe, expect, it } from 'vitest';
import {
  AdminPolicy,
  Concept,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
  LearningPath,
  type ConceptId,
  type PathId,
} from '@qalam/domain';
import { ForbiddenError, NotFoundError } from '../../errors.js';
import type { ConceptRepositoryPort } from '../../ports/concept-repository.port.js';
import type { AdminDeps } from './admin-deps.js';
import {
  PublishCourseUseCase,
  PublishLessonUseCase,
  PublishModuleUseCase,
  PublishPathUseCase,
} from './admin-publish.usecases.js';
import { seedPathWithModule } from '../../test-support/admin-seed.js';
import { AddLessonUseCase } from './admin-lessons.usecases.js';
import { AddCourseUseCase, AddModuleUseCase } from './admin-paths.usecases.js';

class InMemoryPaths {
  store = new Map<string, LearningPath>();
  save = async (p: LearningPath) => void this.store.set(p.id, p);
  delete = async (id: PathId) => void this.store.delete(id);
  findById = async (id: PathId) => this.store.get(id) ?? null;
  findBySubject = async () => [...this.store.values()];
  findAll = async () => [...this.store.values()];
}

class InMemoryConcepts implements ConceptRepositoryPort {
  store = new Map<string, Concept>();
  async save(c: Concept) {
    this.store.set(c.id, c);
  }
  async findById(id: ConceptId) {
    return this.store.get(id) ?? null;
  }
  async findAll() {
    return [...this.store.values()];
  }
  async findByPath(pathId: PathId) {
    return [...this.store.values()].filter((c) => c.pathId === pathId);
  }
  async delete(id: ConceptId) {
    this.store.delete(id);
  }
}

const admin = { id: 'u1', email: 'owner@qalam.dev' };
const stranger = { id: 'u2', email: 'user@example.com' };

async function setup() {
  let n = 0;
  const deps: AdminDeps = {
    paths: new InMemoryPaths(),
    concepts: new InMemoryConcepts(),
    ids: { next: (prefix) => `${prefix}-${++n}` },
    policy: AdminPolicy.fromList('owner@qalam.dev'),
  };

  const { pathId, conceptId, courseId, moduleId } = await seedPathWithModule(deps, admin);
  const fields = {
    title: 'درس',
    videoUrl: 'dQw4w9WgXcQ',
    start: '0:00',
    end: '2:00',
    channelName: 'قناة',
    language: 'ar',
    summary: '',
  };
  const { lessonId } = await new AddLessonUseCase(deps).execute({ actor: admin, pathId, moduleId, ...fields });
  const { lessonId: siblingLessonId } = await new AddLessonUseCase(deps).execute({
    actor: admin,
    pathId,
    moduleId,
    ...fields,
    title: 'درس أخ',
  });
  const { moduleId: siblingModuleId } = await new AddModuleUseCase(deps).execute({
    actor: admin,
    pathId,
    courseId,
    title: 'وحدة أخت',
    description: '',
  });
  const { lessonId: siblingModuleLessonId } = await new AddLessonUseCase(deps).execute({
    actor: admin,
    pathId,
    moduleId: siblingModuleId,
    ...fields,
    title: 'درس في وحدة أخت',
  });
  const { courseId: siblingCourseId } = await new AddCourseUseCase(deps).execute({
    actor: admin,
    pathId,
    conceptId,
    title: 'كورس أخ',
    description: '',
  });
  const { moduleId: otherCourseModuleId } = await new AddModuleUseCase(deps).execute({
    actor: admin,
    pathId,
    courseId: siblingCourseId,
    title: 'وحدة في كورس أخ',
    description: '',
  });
  const { lessonId: otherCourseLessonId } = await new AddLessonUseCase(deps).execute({
    actor: admin,
    pathId,
    moduleId: otherCourseModuleId,
    ...fields,
    title: 'درس في كورس أخ',
  });

  return {
    deps,
    pathId,
    courseId,
    moduleId,
    lessonId,
    siblingLessonId,
    siblingModuleId,
    siblingModuleLessonId,
    siblingCourseId,
    otherCourseModuleId,
    otherCourseLessonId,
  };
}

describe('حالات استخدام الاعتماد الهرمي للمحتوى (Admin Publish Use Cases)', () => {
  it('PublishPathUseCase: يعتمد المسار وكل ما تحته ويسحبهما ويمنع غير المدير', async () => {
    const { deps, pathId, courseId, siblingCourseId, lessonId, otherCourseLessonId } = await setup();
    const useCase = new PublishPathUseCase(deps);

    await expect(useCase.execute({ actor: stranger, pathId, publish: true })).rejects.toBeInstanceOf(ForbiddenError);

    await useCase.execute({ actor: admin, pathId, publish: true });
    let path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(siblingCourseId))?.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(otherCourseLessonId))?.lesson.isPublished).toBe(true);

    await useCase.execute({ actor: admin, pathId, publish: false });
    path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(siblingCourseId))?.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(otherCourseLessonId))?.lesson.isPublished).toBe(false);

    await expect(useCase.execute({ actor: admin, pathId: 'missing', publish: true })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('PublishCourseUseCase: يعتمد المسار والكورس ووحداته ودروسه فقط دون المساس بالكورس الأخ', async () => {
    const { deps, pathId, courseId, moduleId, lessonId, siblingCourseId, otherCourseLessonId } = await setup();
    const useCase = new PublishCourseUseCase(deps);

    await expect(useCase.execute({ actor: stranger, pathId, courseId, publish: true })).rejects.toBeInstanceOf(ForbiddenError);

    await useCase.execute({ actor: admin, pathId, courseId, publish: true });
    let path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(true);
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(siblingCourseId))?.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(otherCourseLessonId))?.lesson.isPublished).toBe(false);

    await useCase.execute({ actor: admin, pathId, courseId, publish: false });
    path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(false);
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(false);

    await expect(useCase.execute({ actor: admin, pathId, courseId: 'missing', publish: true })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('PublishModuleUseCase: يعتمد الوحدة ودروسها وآباءها دون الإخوة ويسحب الأب فقط عند الفراغ', async () => {
    const { deps, pathId, courseId, moduleId, lessonId, siblingModuleId, siblingModuleLessonId, siblingCourseId } =
      await setup();
    const useCase = new PublishModuleUseCase(deps);

    await expect(useCase.execute({ actor: stranger, pathId, moduleId, publish: true })).rejects.toBeInstanceOf(ForbiddenError);

    await useCase.execute({ actor: admin, pathId, moduleId, publish: true });
    let path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(true);
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(true);
    expect(path.findModule(createModuleId(siblingModuleId))?.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(siblingModuleLessonId))?.lesson.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(siblingCourseId))?.isPublished).toBe(false);

    await useCase.execute({ actor: admin, pathId, moduleId, publish: false });
    path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(false);
    expect(path.isPublished).toBe(false);

    await expect(useCase.execute({ actor: admin, pathId, moduleId: 'missing', publish: true })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('PublishLessonUseCase: يعتمد الدرس وآباءه دون الإخوة، ويبقي الآباء عند بقاء درس أخ معتمد', async () => {
    const { deps, pathId, courseId, moduleId, lessonId, siblingLessonId, siblingModuleId, siblingCourseId } =
      await setup();
    const useCase = new PublishLessonUseCase(deps);

    await expect(useCase.execute({ actor: stranger, pathId, lessonId, publish: true })).rejects.toBeInstanceOf(ForbiddenError);

    await useCase.execute({ actor: admin, pathId, lessonId, publish: true });
    let path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(true);
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(true);
    expect(path.findLesson(createLessonId(siblingLessonId))?.lesson.isPublished).toBe(false);
    expect(path.findModule(createModuleId(siblingModuleId))?.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(siblingCourseId))?.isPublished).toBe(false);

    await useCase.execute({ actor: admin, pathId, lessonId: siblingLessonId, publish: true });
    await useCase.execute({ actor: admin, pathId, lessonId, publish: false });
    path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.findLesson(createLessonId(lessonId))?.lesson.isPublished).toBe(false);
    expect(path.findLesson(createLessonId(siblingLessonId))?.lesson.isPublished).toBe(true);
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(true);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    await useCase.execute({ actor: admin, pathId, lessonId: siblingLessonId, publish: false });
    path = (await deps.paths.findById(createPathId(pathId)))!;
    expect(path.findModule(createModuleId(moduleId))?.isPublished).toBe(false);
    expect(path.findCourse(createCourseId(courseId))?.isPublished).toBe(false);
    expect(path.isPublished).toBe(false);
    // سحب النشر لا يمسح سجل المراجعة البشرية
    expect(path.findLesson(createLessonId(lessonId))?.lesson.reviewedByHuman).toBe(true);
    expect(path.findLesson(createLessonId(siblingLessonId))?.lesson.reviewedByHuman).toBe(true);

    await expect(useCase.execute({ actor: admin, pathId, lessonId: 'missing', publish: true })).rejects.toBeInstanceOf(NotFoundError);
  });
});
