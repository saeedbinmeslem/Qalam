import { describe, expect, it } from 'vitest';
import { GetStudentAchievementsUseCase } from './get-student-achievements.usecase.js';
import type { ConceptRepositoryPort } from '../ports/concept-repository.port.js';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import {
  Concept,
  createConceptId,
  createPathId,
  LearningEvent,
  LearningPath,
} from '@qalam/domain';

describe('GetStudentAchievementsUseCase', () => {
  const dummyPath = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار الاختبار',
    description: 'الوصف',
    targetGoal: 'الهدف',
    subject: 'برمجة',
  });

  const dummyConcept = new Concept({
    id: createConceptId('c1'),
    pathId: dummyPath.id,
    name: 'المفهوم 1',
    description: 'وصف',
    level: 1,
  });

  const mockPaths: PathRepositoryPort = {
    save: async () => {},
    delete: async () => {},
    findById: async () => dummyPath,
    findBySubject: async () => [dummyPath],
    findAll: async () => [dummyPath],
  };

  const mockConcepts: ConceptRepositoryPort = {
    save: async () => {},
    delete: async () => {},
    findById: async () => dummyConcept,
    findByPath: async () => [dummyConcept],
    findAll: async () => [dummyConcept],
  };

  it('يجلب بيانات الطالب ويحسب الإنجازات', async () => {
    const fixedNow = new Date('2026-11-09T12:00:00Z');
    const mockEvents: EventReaderPort = {
      listByUser: async (uid) => [
        new LearningEvent({
          userId: uid,
          type: 'lesson_completed',
          payload: { lessonId: 'l1' },
          occurredAt: fixedNow,
        }),
      ],
    };

    const usecase = new GetStudentAchievementsUseCase(
      mockPaths,
      mockEvents,
      mockConcepts,
      { now: () => fixedNow },
    );

    const result = await usecase.execute({ userId: 'u123' });
    expect(result).toBeDefined();
    expect(result.stats).toBeDefined();
    expect(result.charts).toBeDefined();
    expect(result.charts.skillsMastery).toBeDefined();
    expect(result.charts.pathDistribution).toBeDefined();
    expect(result.charts.progressOverTime).toBeDefined();
  });
});
