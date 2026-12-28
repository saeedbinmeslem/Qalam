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
import type { EmailMessage, NotifierPort } from '../ports/notifier.port.js';
import type {
  ReminderPreference,
  ReminderPreferencesPort,
} from '../ports/reminder-preferences.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import {
  SendStudyRemindersUseCase,
  UpdateReminderPreferencesUseCase,
} from './reminders.usecases.js';

const DAY_MS = 86_400_000;
const BASE = new Date('2026-12-01T08:00:00Z');
const at = (days: number, hours = 0) =>
  new Date(BASE.getTime() + days * DAY_MS + hours * 3_600_000);

function makePath(): LearningPath {
  const m = new Module({
    id: createModuleId('m1'),
    title: 'الوحدة 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  m.addLesson(
    new Lesson({
      id: createLessonId('l1'),
      title: 'المتغيرات',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 300 }),
      sourceUrl: 'https://youtube.com/watch?v=1',
      channelName: 'قناة',
      language: 'ar',
      reviewedByHuman: true,
      isPublished: true,
    }),
  );
  m.addLesson(
    new Lesson({
      id: createLessonId('l2'),
      title: 'الشروط',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 300 }),
      sourceUrl: 'https://youtube.com/watch?v=2',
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
    title: 'أساسيات البرمجة',
    description: 'مسار تجريبي',
    targetGoal: 'إتقان الأساسيات',
    subject: 'برمجة',
    isPublished: true,
    createdAt: BASE,
    updatedAt: BASE,
  });
  p.addCourse(c);
  return p;
}

class FakePrefs implements ReminderPreferencesPort {
  map = new Map<string, ReminderPreference>();
  async get(userId: string) {
    return this.map.get(userId) ?? null;
  }
  async upsert(pref: ReminderPreference) {
    this.map.set(pref.userId, pref);
  }
  async listOptedIn() {
    return [...this.map.values()].filter((p) => p.remindersEnabled || p.weeklyDigestEnabled);
  }
}

class FakeNotifier implements NotifierPort {
  sent: EmailMessage[] = [];
  async sendEmail(message: EmailMessage) {
    this.sent.push(message);
  }
}

class FakeEvents {
  events: LearningEvent[] = [];
  async record(e: LearningEvent) {
    this.events.push(e);
  }
  async listByUser(userId: string) {
    return this.events.filter((e) => e.userId === userId);
  }
}

describe('SendStudyRemindersUseCase (PRD-14)', () => {
  it('respects opt-in and sends spaced review email at most once per 48 hours', async () => {
    const path = makePath();
    const prefs = new FakePrefs();
    const notifier = new FakeNotifier();
    const events = new FakeEvents();
    const paths: PathRepositoryPort = {
      findAll: async () => [path],
      findById: async (id) => (id === path.id ? path : null),
      findBySubject: async (s) => (s === path.subject ? [path] : []),
      save: async () => undefined,
      delete: async () => undefined,
    };

    let now = at(0);
    const clock = { now: () => now };

    const updatePrefs = new UpdateReminderPreferencesUseCase(prefs, clock);
    await updatePrefs.execute({
      userId: 'u-opt-out',
      email: 'no@example.com',
      remindersEnabled: false,
      weeklyDigestEnabled: false,
    });
    await updatePrefs.execute({
      userId: 'u1',
      email: 'u1@example.com',
      remindersEnabled: true,
      weeklyDigestEnabled: false,
    });

    await events.record(
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l1', percent: 90 },
        occurredAt: at(0),
      }),
    );

    const uc = new SendStudyRemindersUseCase({
      preferences: prefs,
      paths,
      events,
      notifier,
      clock,
      siteUrl: 'https://qalam.app',
    });

    // Day 2 -> l1 due (interval 1d)
    now = at(2);
    const first = await uc.execute();
    expect(first).toMatchObject({ checked: 1, remindersSent: 1, skippedCooldown: 0, errors: 0 });
    expect(notifier.sent).toHaveLength(1);
    expect(notifier.sent[0]!.to).toBe('u1@example.com');
    expect(notifier.sent[0]!.subject).toContain('المتغيرات');

    // Day 3 (24h later) -> blocked by 48h cooldown
    now = at(3);
    const second = await uc.execute();
    expect(second).toMatchObject({ remindersSent: 0, skippedCooldown: 1 });
    expect(notifier.sent).toHaveLength(1);

    // Day 4 (48h later) -> allowed again
    now = at(4);
    const third = await uc.execute();
    expect(third).toMatchObject({ remindersSent: 1, skippedCooldown: 0 });
    expect(notifier.sent).toHaveLength(2);
  });

  it('sends gentle inactivity comeback email and records plan_decision after >= 3 days', async () => {
    const path = makePath();
    const prefs = new FakePrefs();
    const notifier = new FakeNotifier();
    const events = new FakeEvents();
    const paths: PathRepositoryPort = {
      findAll: async () => [path],
      findById: async (id) => (id === path.id ? path : null),
      findBySubject: async (s) => (s === path.subject ? [path] : []),
      save: async () => undefined,
      delete: async () => undefined,
    };
    const now = at(4);
    const clock = { now: () => now };

    await prefs.upsert({
      userId: 'u2',
      email: 'u2@example.com',
      remindersEnabled: true,
      weeklyDigestEnabled: false,
      lastReminderSentAt: null,
      lastDigestSentAt: null,
      updatedAt: at(0),
    });
    await events.record(
      new LearningEvent({
        userId: 'u2',
        type: 'lesson_opened',
        payload: { lessonId: 'l1' },
        occurredAt: at(0),
      }),
    );

    const uc = new SendStudyRemindersUseCase({
      preferences: prefs,
      paths,
      events,
      notifier,
      clock,
      siteUrl: 'https://qalam.app',
    });

    const result = await uc.execute();
    expect(result.remindersSent).toBe(1);
    expect(notifier.sent[0]!.subject).toContain('خفّفنا لك خطة اليوم');
    expect(events.events.some((e) => e.type === 'plan_decision')).toBe(true);
  });

  it('sends weekly digest when opted in and no daily reminder was sent in the same run', async () => {
    const path = makePath();
    const prefs = new FakePrefs();
    const notifier = new FakeNotifier();
    const events = new FakeEvents();
    const paths: PathRepositoryPort = {
      findAll: async () => [path],
      findById: async (id) => (id === path.id ? path : null),
      findBySubject: async (s) => (s === path.subject ? [path] : []),
      save: async () => undefined,
      delete: async () => undefined,
    };
    const now = at(2);
    const clock = { now: () => now };

    await prefs.upsert({
      userId: 'u3',
      email: 'u3@example.com',
      remindersEnabled: false,
      weeklyDigestEnabled: true,
      lastReminderSentAt: null,
      lastDigestSentAt: null,
      updatedAt: at(0),
    });
    await events.record(
      new LearningEvent({
        userId: 'u3',
        type: 'lesson_completed',
        payload: { lessonId: 'l1' },
        occurredAt: at(1),
      }),
    );

    const uc = new SendStudyRemindersUseCase({
      preferences: prefs,
      paths,
      events,
      notifier,
      clock,
      siteUrl: 'https://qalam.app',
    });
    const res = await uc.execute();
    expect(res.digestsSent).toBe(1);
    expect(notifier.sent[0]!.subject).toContain('ملخصك الأسبوعي');
    expect(notifier.sent[0]!.text).toContain('الدروس المكتملة: 1');
  });
});
