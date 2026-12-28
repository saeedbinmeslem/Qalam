/**
 * @file exercise-repository.port.ts
 * @description منفذ مستودع التمارين العملية البرمجية (PRD-15).
 */

import type { Exercise, ExerciseId, LessonId } from '@qalam/domain';

export interface ExerciseRepositoryPort {
  findAll(): Promise<Exercise[]>;
  findById(id: ExerciseId): Promise<Exercise | null>;
  findByLesson(lessonId: LessonId): Promise<Exercise[]>;
  save(exercise: Exercise): Promise<void>;
  delete(id: ExerciseId): Promise<void>;
}
