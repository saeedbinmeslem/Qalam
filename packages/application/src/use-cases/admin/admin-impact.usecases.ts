/**
 * @file admin-impact.usecases.ts
 * @description حالات استخدام لوحة قياس الأثر للمدير فقط (PRD-16):
 *  - `GetImpactReportUseCase`: تقرير مؤشرات الأثر ومقارنة المجموعات وتوزيع قرارات الوكيل.
 *  - `SaveStudyParticipantUseCase`: تحديد مجموعة مشارك وتسجيل الدرجة القبلية/البعدية والتقييم.
 *  - `ExportImpactCsvUseCase`: تصدير CSV مجهّل الهوية بالكامل.
 * كل حالة محمية بـ `requireAdmin`.
 */

import {
  STUDY_COHORTS,
  calculateImpactReport,
  formatImpactCsv,
  type ImpactReport,
  type LearningPath,
  type StudyCohort,
  type StudyParticipant,
} from '@qalam/domain';
import type { AdminAnalyticsRepositoryPort } from '../../ports/admin-analytics.port.js';
import type { ClockPort } from '../../ports/event-recorder.port.js';
import { requireAdmin, type AdminDeps, type AdminRequest } from './admin-deps.js';

export interface AdminImpactDeps extends Pick<AdminDeps, 'paths' | 'policy'> {
  analytics: AdminAnalyticsRepositoryPort;
  clock: ClockPort;
}

export interface GetImpactReportResult {
  report: ImpactReport;
  participants: StudyParticipant[];
}

export class GetImpactReportUseCase {
  constructor(private readonly deps: AdminImpactDeps) {}

  async execute(request: AdminRequest): Promise<GetImpactReportResult> {
    requireAdmin(this.deps.policy, request.actor);
    const [rawPaths, events, participants] = await Promise.all([
      this.deps.paths.findAll(),
      this.deps.analytics.listAllEvents(),
      this.deps.analytics.listParticipants(),
    ]);
    const paths = rawPaths
      .map((p) => p.toPublishedView())
      .filter((p): p is LearningPath => p !== null);
    const report = calculateImpactReport({ paths, events, participants });
    return { report, participants };
  }
}

export interface SaveStudyParticipantRequest extends AdminRequest {
  userId: string;
  cohort: StudyCohort;
  preTestScore?: number | null;
  postTestScore?: number | null;
  satisfactionRating?: number | null;
  notes?: string;
}

function validateScore(value: number | null | undefined, label: string): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${label} يجب أن تكون بين 0 و100`);
  }
  return value;
}

function validateRating(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    throw new Error('تقييم الرضا يجب أن يكون عددًا صحيحًا بين 1 و5');
  }
  return value;
}

export class SaveStudyParticipantUseCase {
  constructor(private readonly deps: Pick<AdminImpactDeps, 'policy' | 'analytics' | 'clock'>) {}

  async execute(request: SaveStudyParticipantRequest): Promise<StudyParticipant> {
    requireAdmin(this.deps.policy, request.actor);
    const userId = request.userId.trim();
    if (!userId) throw new Error('معرّف المشارك (User ID) مطلوب');
    if (!(STUDY_COHORTS as readonly string[]).includes(request.cohort)) {
      throw new Error('المجموعة غير صالحة (اختر: قلم / ضابطة / عام)');
    }
    const notes = (request.notes ?? '').trim();
    if (notes.length > 500) {
      throw new Error('الملاحظات طويلة؛ الحد الأقصى 500 حرف');
    }

    const participant: StudyParticipant = {
      userId,
      cohort: request.cohort,
      preTestScore: validateScore(request.preTestScore, 'درجة الاختبار القبلي'),
      postTestScore: validateScore(request.postTestScore, 'درجة الاختبار البعدي'),
      satisfactionRating: validateRating(request.satisfactionRating),
      notes,
      updatedAt: this.deps.clock.now(),
    };
    await this.deps.analytics.upsertParticipant(participant);
    return participant;
  }
}

export class ExportImpactCsvUseCase {
  constructor(private readonly deps: AdminImpactDeps) {}

  async execute(request: AdminRequest): Promise<string> {
    requireAdmin(this.deps.policy, request.actor);
    const [rawPaths, events, participants] = await Promise.all([
      this.deps.paths.findAll(),
      this.deps.analytics.listAllEvents(),
      this.deps.analytics.listParticipants(),
    ]);
    const paths = rawPaths
      .map((p) => p.toPublishedView())
      .filter((p): p is LearningPath => p !== null);
    const report = calculateImpactReport({ paths, events, participants });
    return formatImpactCsv(report.rows);
  }
}
