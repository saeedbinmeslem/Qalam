import { describe, expect, it } from 'vitest';
import {
  AdminPolicy,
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
  type StudyParticipant,
} from '@qalam/domain';
import { ForbiddenError, UnauthenticatedError } from '../../errors.js';
import type { AdminAnalyticsRepositoryPort } from '../../ports/admin-analytics.port.js';
import type { PathRepositoryPort } from '../../ports/path-repository.port.js';
import {
  ExportImpactCsvUseCase,
  GetImpactReportUseCase,
  SaveStudyParticipantUseCase,
} from './admin-impact.usecases.js';

const NOW = new Date('2026-12-20T12:00:00Z');
const ADMIN = { id: 'admin-1', email: 'admin@qalam.app' };
const LEARNER = { id: 'user-1', email: 'learner@example.com' };

function makePath(): LearningPath {
  const m = new Module({
    id: createModuleId('m1'),
    title: 'وحدة 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  m.addLesson(
    new Lesson({
      id: createLessonId('l1'),
      title: 'درس 1',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 300 }),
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
  const path = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار 1',
    description: 'وصف',
    targetGoal: 'هدف',
    subject: 'برمجة',
    isPublished: true,
    createdAt: NOW,
    updatedAt: NOW,
  });
  path.addCourse(c);
  return path;
}

class FakeAnalytics implements AdminAnalyticsRepositoryPort {
  events: LearningEvent[] = [];
  participants = new Map<string, StudyParticipant>();
  async listAllEvents() {
    return this.events;
  }
  async listParticipants() {
    return [...this.participants.values()];
  }
  async upsertParticipant(p: StudyParticipant) {
    this.participants.set(p.userId, p);
  }
}

describe('Admin impact use cases (PRD-16)', () => {
  it('blocks unauthenticated and non-admin callers on report, save, and CSV export', async () => {
    const path = makePath();
    const deps = {
      paths: {
        findAll: async () => [path],
        findById: async () => path,
        findBySubject: async () => [path],
        save: async () => undefined,
        delete: async () => undefined,
      } satisfies PathRepositoryPort,
      analytics: new FakeAnalytics(),
      policy: AdminPolicy.fromList('admin@qalam.app'),
      clock: { now: () => NOW },
    };
    const reportUc = new GetImpactReportUseCase(deps);
    const saveUc = new SaveStudyParticipantUseCase(deps);
    const csvUc = new ExportImpactCsvUseCase(deps);

    await expect(reportUc.execute({ actor: null })).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(reportUc.execute({ actor: LEARNER })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(saveUc.execute({ actor: LEARNER, userId: 'u1', cohort: 'qalam' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(csvUc.execute({ actor: null })).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(csvUc.execute({ actor: LEARNER })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('saves participant scores, builds report, and exports fully anonymized CSV', async () => {
    const path = makePath();
    const analytics = new FakeAnalytics();
    analytics.events.push(
      new LearningEvent({
        userId: 'secret-uuid-999',
        type: 'lesson_completed',
        payload: { lessonId: 'l1' },
        occurredAt: NOW,
      }),
    );
    const deps = {
      paths: {
        findAll: async () => [path],
        findById: async () => path,
        findBySubject: async () => [path],
        save: async () => undefined,
        delete: async () => undefined,
      } satisfies PathRepositoryPort,
      analytics,
      policy: AdminPolicy.fromList('admin@qalam.app'),
      clock: { now: () => NOW },
    };

    const saveUc = new SaveStudyParticipantUseCase(deps);
    await saveUc.execute({
      actor: ADMIN,
      userId: 'secret-uuid-999',
      cohort: 'qalam',
      preTestScore: 30,
      postTestScore: 80,
      satisfactionRating: 5,
      notes: 'must never appear in csv',
    });

    const { report } = await new GetImpactReportUseCase(deps).execute({ actor: ADMIN });
    expect(report.totalLearners).toBe(1);
    expect(report.totalCompletedLessons).toBe(1);
    expect(report.cohorts.find((c) => c.cohort === 'qalam')?.avgScoreGain).toBe(50);

    const csv = await new ExportImpactCsvUseCase(deps).execute({ actor: ADMIN });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('participant_01,qalam,1,0,100');
    expect(csv).not.toContain('secret-uuid-999');
    expect(csv).not.toContain('must never appear in csv');
    expect(csv).not.toContain('learner@example.com');
  });
});
