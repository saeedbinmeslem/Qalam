/**
 * @file get-student-achievements.usecase.ts
 * @description حالة استخدام جلب إنجازات وتحليلات الطالب (Student Achievements & Analytics).
 * تقرأ المسارات والمفاهيم وأحداث المتعلّم وتستدعي خدمة النطاق النقية للحساب.
 */

import {
  calculateStudentAchievements,
  type StudentAchievements,
} from '@qalam/domain';
import type { ClockPort } from '../ports/event-recorder.port.js';
import type { ConceptRepositoryPort } from '../ports/concept-repository.port.js';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';

export interface GetStudentAchievementsRequest {
  userId: string;
}

export class GetStudentAchievementsUseCase {
  constructor(
    private readonly paths: PathRepositoryPort,
    private readonly events: EventReaderPort,
    private readonly concepts: ConceptRepositoryPort,
    private readonly clock?: ClockPort,
  ) {}

  async execute(request: GetStudentAchievementsRequest): Promise<StudentAchievements> {
    const [paths, concepts, events] = await Promise.all([
      this.paths.findAll(),
      this.concepts.findAll(),
      this.events.listByUser(request.userId),
    ]);

    return calculateStudentAchievements({
      paths,
      concepts,
      events,
      now: this.clock ? this.clock.now() : new Date(),
    });
  }
}
