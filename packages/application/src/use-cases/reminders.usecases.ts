/**
 * @file reminders.usecases.ts
 * @description حالات استخدام تذكيرات البريد الاستباقية والملخص الأسبوعي (PRD-14).
 *  - تحترم موافقة المتعلم (Opt-in / Opt-out).
 *  - لا ترسل أكثر من تذكير واحد كل 48 ساعة.
 *  - تدمج المراجعات المتباعدة المستحقة وكشف الانقطاع (>= 3 أيام) في رسالة عربية مختصرة.
 */

import {
  INACTIVITY_THRESHOLD_DAYS,
  LearningEvent,
  buildWeeklyDigestSummary,
  calculatePathProgress,
  canSendReminder,
  canSendWeeklyDigest,
  createPathId,
  getInactivityDays,
  listDueReviews,
  type LearningPath,
} from '@qalam/domain';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { ClockPort, EventRecorderPort } from '../ports/event-recorder.port.js';
import type { NotifierPort } from '../ports/notifier.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import type {
  ReminderPreference,
  ReminderPreferencesPort,
} from '../ports/reminder-preferences.port.js';

export interface ReminderDeps {
  preferences: ReminderPreferencesPort;
  paths: PathRepositoryPort;
  events: EventReaderPort & EventRecorderPort;
  notifier: NotifierPort;
  clock: ClockPort;
  /** رابط الموقع الأساسي لتوليد روابط مباشرة داخل البريد (مثال: https://qalam.app) */
  siteUrl: string;
}

export class GetReminderPreferencesUseCase {
  constructor(private readonly preferences: ReminderPreferencesPort) {}

  async execute(request: { userId: string; email: string }): Promise<ReminderPreference> {
    const existing = await this.preferences.get(request.userId);
    if (existing) return existing;
    return {
      userId: request.userId,
      email: request.email,
      remindersEnabled: false,
      weeklyDigestEnabled: false,
      lastReminderSentAt: null,
      lastDigestSentAt: null,
      updatedAt: new Date(0),
    };
  }
}

export class UpdateReminderPreferencesUseCase {
  constructor(
    private readonly preferences: ReminderPreferencesPort,
    private readonly clock: ClockPort,
  ) {}

  async execute(request: {
    userId: string;
    email: string;
    remindersEnabled: boolean;
    weeklyDigestEnabled: boolean;
  }): Promise<ReminderPreference> {
    const email = request.email.trim();
    if (!email) throw new Error('البريد الإلكتروني مطلوب لحفظ إعدادات التذكير');
    const existing = await this.preferences.get(request.userId);
    const updated: ReminderPreference = {
      userId: request.userId,
      email,
      remindersEnabled: request.remindersEnabled,
      weeklyDigestEnabled: request.weeklyDigestEnabled,
      lastReminderSentAt: existing?.lastReminderSentAt ?? null,
      lastDigestSentAt: existing?.lastDigestSentAt ?? null,
      updatedAt: this.clock.now(),
    };
    await this.preferences.upsert(updated);
    return updated;
  }
}

export interface SendStudyRemindersResult {
  checked: number;
  remindersSent: number;
  digestsSent: number;
  skippedCooldown: number;
  errors: number;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function cleanSiteUrl(siteUrl: string): string {
  return siteUrl.replace(/\/+$/, '') || 'https://qalam.app';
}

function pickActivePath(
  allPaths: readonly LearningPath[],
  events: readonly LearningEvent[],
): LearningPath | null {
  const goalEvent = events
    .filter((e) => e.type === 'goal_set')
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0];
  const goalPathId = typeof goalEvent?.payload['pathId'] === 'string' ? goalEvent.payload['pathId'] : null;
  if (goalPathId) {
    const match = allPaths.find((p) => p.id === createPathId(goalPathId));
    if (match) return match;
  }
  return allPaths.find((p) => p.modules.some((m) => m.lessons.length > 0)) ?? null;
}

function buildReminderHtml(heading: string, body: string, ctaLabel: string, ctaUrl: string): string {
  const h = escapeHtml(heading);
  const b = escapeHtml(body).replaceAll('\n', '<br />');
  const c = escapeHtml(ctaLabel);
  const u = escapeHtml(ctaUrl);
  return `<div dir="rtl" lang="ar" style="font-family:Arial,sans-serif;line-height:1.8;color:#142B4A;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E2E8F0;border-radius:12px;">
  <h2 style="margin:0 0 12px;color:#142B4A;">${h}</h2>
  <p style="margin:0 0 20px;color:#334155;">${b}</p>
  <a href="${u}" style="display:inline-block;background:#142B4A;color:#FFFFFF;text-decoration:none;padding:10px 20px;border-radius:8px;font-weight:bold;">${c}</a>
  <p style="margin:24px 0 0;font-size:12px;color:#64748B;">تصلك هذه الرسالة لأنك فعّلت التذكيرات في حسابك على قلم. يمكنك إيقافها في أي وقت من صفحة حسابي.</p>
</div>`;
}

export class SendStudyRemindersUseCase {
  constructor(private readonly deps: ReminderDeps) {}

  async execute(options: { includeWeeklyDigest?: boolean } = {}): Promise<SendStudyRemindersResult> {
    const now = this.deps.clock.now();
    const baseUrl = cleanSiteUrl(this.deps.siteUrl);
    const includeWeeklyDigest = options.includeWeeklyDigest ?? true;

    const optedIn = await this.deps.preferences.listOptedIn();
    const rawPaths = await this.deps.paths.findAll();
    const publishedPaths = rawPaths
      .map((p) => p.toPublishedView())
      .filter((p): p is LearningPath => p !== null);

    let remindersSent = 0;
    let digestsSent = 0;
    let skippedCooldown = 0;
    let errors = 0;

    for (const pref of optedIn) {
      if (!pref.remindersEnabled && !pref.weeklyDigestEnabled) continue;
      try {
        const events = await this.deps.events.listByUser(pref.userId);
        const path = pickActivePath(publishedPaths, events);
        if (!path) continue;

        let latestLastReminder = pref.lastReminderSentAt;
        let latestLastDigest = pref.lastDigestSentAt;
        let sentReminderThisRun = false;

        // 1) تذكير واحد مختصر: مراجعة متباعدة مستحقة أو عودة لطيفة بعد انقطاع >= 3 أيام
        if (pref.remindersEnabled) {
          if (!canSendReminder(pref.lastReminderSentAt, now)) {
            skippedCooldown++;
          } else {
            const due = listDueReviews(path, events, now, 3);
            const inactivityDays = getInactivityDays(events, now);
            const progress = calculatePathProgress(path, events);
            const titles = new Map(
              path.modules.flatMap((m) => m.lessons.map((l) => [l.id as string, l.title])),
            );

            if (due.length > 0) {
              const first = due[0]!;
              const title = titles.get(first.lessonId) ?? 'درسك السابق';
              const extra = due.length > 1 ? ` (ولديك ${due.length - 1} مراجعات أخرى قصيرة)` : '';
              const subject = `حان وقت مراجعة سريعة على قلم: ${title}`;
              const text = `مرحبًا! مرّ ${first.daysSince} يومًا على نجاحك في «${title}»${extra}. خصّص 5 دقائق الآن لتثبيت ما تعلّمته قبل أن تنساه.`;
              const ctaUrl = `${baseUrl}/paths/${path.id}/lessons/${first.lessonId}`;
              await this.deps.notifier.sendEmail({
                to: pref.email,
                subject,
                text: `${text}\n\nابدأ المراجعة: ${ctaUrl}`,
                html: buildReminderHtml('مراجعة سريعة لتثبيت الفهم', text, 'ابدأ المراجعة الآن', ctaUrl),
              });
              latestLastReminder = now;
              sentReminderThisRun = true;
              remindersSent++;
            } else if (inactivityDays !== null && inactivityDays >= INACTIVITY_THRESHOLD_DAYS && progress.nextLesson) {
              const nextLesson = progress.nextLesson;
              const subject = 'خفّفنا لك خطة اليوم على قلم لتعود بسلاسة';
              const text = `غبتَ ${inactivityDays} أيام عن «${path.title}»، ولا بأس بذلك! خفّفنا لك خطة اليوم لتبدأ بدرس واحد فقط: «${nextLesson.title}».`;
              const ctaUrl = `${baseUrl}/paths/${path.id}/lessons/${nextLesson.id}`;
              await this.deps.notifier.sendEmail({
                to: pref.email,
                subject,
                text: `${text}\n\nعد للدرس: ${ctaUrl}`,
                html: buildReminderHtml('مرحبًا بعودتك إلى قلم', text, 'افتح درس العودة', ctaUrl),
              });
              await this.deps.events.record(
                new LearningEvent({
                  userId: pref.userId,
                  type: 'plan_decision',
                  payload: {
                    pathId: path.id,
                    lessonId: nextLesson.id,
                    source: 'reminder',
                    reason: `تذكير عودة بعد انقطاع ${inactivityDays} أيام وتخفيف خطة اليوم إلى درس واحد.`,
                  },
                  occurredAt: now,
                }),
              );
              latestLastReminder = now;
              sentReminderThisRun = true;
              remindersSent++;
            }
          }
        }

        // 2) الملخص الأسبوعي (لا يُرسل في نفس اللحظة مع تذكير يومي حتى لا يصبح بريدًا مزدوجًا)
        if (
          includeWeeklyDigest &&
          !sentReminderThisRun &&
          pref.weeklyDigestEnabled &&
          canSendWeeklyDigest(pref.lastDigestSentAt, now)
        ) {
          const summary = buildWeeklyDigestSummary(path, events, now);
          const progress = calculatePathProgress(path, events);
          const avgText =
            summary.averageQuizPercent === null ? '—' : `${summary.averageQuizPercent}%`;
          const nextStep = progress.nextLesson
            ? `خطوتك للأسبوع القادم: «${progress.nextLesson.title}».`
            : 'أنهيت كل دروس المسار الحالي — اختر مسارك القادم!';
          const text = `ملخص أسبوعك في «${path.title}»:\n- الدروس المكتملة: ${summary.lessonsCompleted}\n- المفاهيم المتقنة: ${summary.conceptsMastered}\n- متوسط الاختبارات: ${avgText}\n\n${nextStep}`;
          const ctaUrl = `${baseUrl}/dashboard`;
          await this.deps.notifier.sendEmail({
            to: pref.email,
            subject: `ملخصك الأسبوعي على قلم — ${path.title}`,
            text: `${text}\n\nافتح مركز اليوم: ${ctaUrl}`,
            html: buildReminderHtml('ملخص أسبوعك على قلم', text, 'افتح مركز اليوم', ctaUrl),
          });
          latestLastDigest = now;
          digestsSent++;
        }

        if (
          latestLastReminder !== pref.lastReminderSentAt ||
          latestLastDigest !== pref.lastDigestSentAt
        ) {
          await this.deps.preferences.upsert({
            ...pref,
            lastReminderSentAt: latestLastReminder,
            lastDigestSentAt: latestLastDigest,
            updatedAt: now,
          });
        }
      } catch {
        errors++;
      }
    }

    return {
      checked: optedIn.length,
      remindersSent,
      digestsSent,
      skippedCooldown,
      errors,
    };
  }
}
