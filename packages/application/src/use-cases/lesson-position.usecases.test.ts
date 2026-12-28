import { describe, expect, it } from 'vitest';
import {
  Course,
  LearningEvent,
  LearningPath,
  Lesson,
  Module,
  VideoSegment,
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
} from '@qalam/domain';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import { GetLessonPositionUseCase, SaveLessonPositionUseCase } from './lesson-position.usecases.js';

const BASE = new Date('2026-12-28T08:00:00Z');

function makePath(): LearningPath {
  const m = new Module({ id: createModuleId('m1'), title: 'وحدة 1', description: '', orderIndex: 1, isPublished: true });
  m.addLesson(
    new Lesson({
      id: createLessonId('l1'),
      title: 'درس 1',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 60, endSeconds: 600 }),
      sourceUrl: 'https://youtube.com/watch?v=1',
      channelName: 'قناة',
      language: 'ar',
      reviewedByHuman: true,
      isPublished: true,
    }),
  );
  const c = new Course({
    id: createCourseId('c1'),
    conceptId: createConceptId('con1'),
    title: 'كورس 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  c.addModule(m);
  const p = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار 1',
    description: 'وصف',
    targetGoal: 'هدف',
    subject: 'برمجة',
    isPublished: true,
    createdAt: BASE,
    updatedAt: BASE,
  });
  p.addCourse(c);
  return p;
}

class FakeEvents {
  items: LearningEvent[] = [];
  async record(e: LearningEvent) {
    this.items.push(e);
  }
  async listByUser(userId: string) {
    return this.items.filter((e) => e.userId === userId);
  }
}

describe('LessonPosition use cases (PRD-12 cross-device sync)', () => {
  it('clamps saved seconds to segment bounds, throttles <5s deltas, and isolates users', async () => {
    const path = makePath();
    const events = new FakeEvents();
    let now = BASE;
    const paths: PathRepositoryPort = {
      findAll: async () => [path],
      findById: async (id) => (id === path.id ? path : null),
      findBySubject: async () => [path],
      save: async () => undefined,
      delete: async () => undefined,
    };

    const saveUc = new SaveLessonPositionUseCase({ paths, events, clock: { now: () => now } });
    const getUc = new GetLessonPositionUseCase({ paths, events });

    // Below startSeconds -> clamped to 60
    const r1 = await saveUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1', seconds: 20 });
    expect(r1).toEqual({ saved: true, seconds: 60 });
    // Too close to segment start -> no resume prompt
    expect(await getUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1' })).toBeNull();

    // Valid mid-lesson position
    now = new Date(BASE.getTime() + 10_000);
    const r2 = await saveUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1', seconds: 245.9 });
    expect(r2).toEqual({ saved: true, seconds: 245 });

    // Delta < 5s -> skipped
    const r3 = await saveUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1', seconds: 248 });
    expect(r3).toEqual({ saved: false, seconds: 245 });
    expect(events.items).toHaveLength(2);

    // Cross-device read for u1 returns 245; u2 gets null
    expect((await getUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1' }))?.seconds).toBe(245);
    expect(await getUc.execute({ userId: 'u2', pathId: 'p1', lessonId: 'l1' })).toBeNull();

    // Near end -> clamped to 600 and returns null for resume prompt
    now = new Date(BASE.getTime() + 20_000);
    await saveUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1', seconds: 999 });
    expect(await getUc.execute({ userId: 'u1', pathId: 'p1', lessonId: 'l1' })).toBeNull();
  });
});
