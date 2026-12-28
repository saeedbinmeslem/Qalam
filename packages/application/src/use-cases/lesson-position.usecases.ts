/**
 * @file lesson-position.usecases.ts
 * @description حفظ واسترجاع آخر موضع مشاهدة للدرس داخل حساب المتعلم للمزامنة بين كل الأجهزة (PRD-12).
 * يعتمد على جدول `learning_events` القائم (`lesson_position_saved`) المحمي بـ RLS دون هجرة SQL جديدة.
 * يتجاهل القيم غير الصالحة ويقيّد الثانية داخل `[startSeconds, endSeconds]` ويمنع التكرار عند فرق أقل من 5 ثوانٍ.
 */

import { LearningEvent, createLessonId, createPathId } from '@qalam/domain';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { ClockPort, EventRecorderPort } from '../ports/event-recorder.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';

/** أقل فرق بالثواني بين حفظتين متتاليتين لمنع إغراق جدول الأحداث */
export const MIN_POSITION_SAVE_DELTA_SECONDS = 5;
/** لا نقترح استكمال المشاهدة عند البداية الأولى أو الثواني الأخيرة من الدرس */
const MIN_RESUME_OFFSET_SECONDS = 5;
const END_RESUME_MARGIN_SECONDS = 10;

export interface SavedLessonPosition {
  seconds: number;
  updatedAt: Date;
}

function clampSeconds(seconds: number, start: number, end: number): number {
  return Math.min(end, Math.max(start, Math.floor(seconds)));
}

function findLatestEvent(
  events: readonly LearningEvent[],
  lessonId: string,
): { seconds: number; updatedAt: Date } | null {
  let latest: LearningEvent | null = null;
  for (const e of events) {
    if (e.type !== 'lesson_position_saved') continue;
    if (e.payload['lessonId'] !== lessonId) continue;
    if (typeof e.payload['seconds'] !== 'number' || !Number.isFinite(e.payload['seconds'])) continue;
    if (!latest || e.occurredAt.getTime() > latest.occurredAt.getTime()) {
      latest = e;
    }
  }
  if (!latest) return null;
  return { seconds: latest.payload['seconds'] as number, updatedAt: latest.occurredAt };
}

export class SaveLessonPositionUseCase {
  constructor(
    private readonly deps: {
      paths: PathRepositoryPort;
      events: EventReaderPort & EventRecorderPort;
      clock: ClockPort;
    },
  ) {}

  async execute(request: {
    userId: string;
    pathId: string;
    lessonId: string;
    seconds: number;
  }): Promise<{ saved: boolean; seconds: number | null }> {
    if (!Number.isFinite(request.seconds) || request.seconds < 0) {
      return { saved: false, seconds: null };
    }
    const path = await this.deps.paths.findById(createPathId(request.pathId));
    const found = path?.findLesson(createLessonId(request.lessonId));
    if (!found) {
      throw new Error('الدرس غير موجود');
    }
    const { startSeconds, endSeconds } = found.lesson.segment;
    const clamped = clampSeconds(request.seconds, startSeconds, endSeconds);

    const existing = await this.deps.events.listByUser(request.userId, ['lesson_position_saved']);
    const previous = findLatestEvent(existing, request.lessonId);
    if (previous && Math.abs(previous.seconds - clamped) < MIN_POSITION_SAVE_DELTA_SECONDS) {
      return { saved: false, seconds: previous.seconds };
    }

    await this.deps.events.record(
      new LearningEvent({
        userId: request.userId,
        type: 'lesson_position_saved',
        payload: { pathId: request.pathId, lessonId: request.lessonId, seconds: clamped },
        occurredAt: this.deps.clock.now(),
      }),
    );
    return { saved: true, seconds: clamped };
  }
}

export class GetLessonPositionUseCase {
  constructor(
    private readonly deps: {
      paths: PathRepositoryPort;
      events: EventReaderPort;
    },
  ) {}

  async execute(request: {
    userId: string;
    pathId: string;
    lessonId: string;
  }): Promise<SavedLessonPosition | null> {
    const path = await this.deps.paths.findById(createPathId(request.pathId));
    const found = path?.findLesson(createLessonId(request.lessonId));
    if (!found) return null;

    const events = await this.deps.events.listByUser(request.userId, ['lesson_position_saved']);
    const latest = findLatestEvent(events, request.lessonId);
    if (!latest) return null;

    const { startSeconds, endSeconds } = found.lesson.segment;
    const clamped = clampSeconds(latest.seconds, startSeconds, endSeconds);
    if (
      clamped < startSeconds + MIN_RESUME_OFFSET_SECONDS ||
      clamped > endSeconds - END_RESUME_MARGIN_SECONDS
    ) {
      return null;
    }
    return { seconds: clamped, updatedAt: latest.updatedAt };
  }
}
