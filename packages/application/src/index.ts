/**
 * @file index.ts
 * @description نقطة التصدير الموحّدة لحزمة @qalam/application
 */

// المنافذ (Ports)
export * from './ports/background-job.port.js';
export * from './ports/transcript.port.js';
export * from './ports/path-repository.port.js';
export * from './ports/learner-repository.port.js';

// حالات الاستخدام (Use Cases)
export * from './use-cases/get-learning-path.usecase.js';
export * from './use-cases/list-learning-paths.usecase.js';
export * from './use-cases/get-lesson.usecase.js';
export * from './ports/auth.port.js';
export * from './use-cases/auth.usecases.js';
export * from './ports/event-recorder.port.js';
export * from './use-cases/record-learning-event.usecase.js';

// تقدم المتعلم
export * from './ports/event-reader.port.js';
export * from './use-cases/get-path-progress.usecase.js';
export * from './use-cases/get-student-achievements.usecase.js';

// الاختبارات القصيرة والذكاء الاصطناعي
export * from './ports/llm-client.port.js';
export * from './ports/question-repository.port.js';
export * from './use-cases/admin/generated-questions.js';
export * from './use-cases/admin/admin-quiz.usecases.js';
export * from './use-cases/admin/admin-study-guide.usecases.js';
export * from './use-cases/learner-quiz.usecases.js';
export * from './use-cases/diagnostic.usecases.js';

// لوحة التحكم الإدارية
export * from './errors.js';
export * from './ports/concept-repository.port.js';
export * from './ports/id-generator.port.js';
export * from './use-cases/admin/admin-deps.js';
export * from './use-cases/admin/admin-paths.usecases.js';
export * from './use-cases/admin/admin-lessons.usecases.js';
export * from './use-cases/admin/admin-concepts.usecases.js';
export * from './ports/playlist-catalog.port.js';
export * from './use-cases/admin/admin-playlist-import.usecases.js';
export * from './use-cases/admin/admin-videos-import.usecases.js';
export * from './use-cases/admin/admin-path-enrichment.usecases.js';
export * from './use-cases/fetch-transcripts.usecases.js';
export * from './use-cases/admin/admin-transcripts.usecases.js';
export * from './use-cases/admin/admin-background-jobs.usecases.js';
export * from './use-cases/admin/admin-title-translation.usecases.js';
export * from './ports/media-upload.port.js';
export * from './use-cases/admin/admin-media.usecases.js';
export * from './use-cases/admin/admin-publish.usecases.js';

// أقسام المنصة: المكتبة وخريطة المفاهيم ولوحة المتعلم
export * from './use-cases/catalog.usecases.js';

// وكيل التعلّم
export * from './agent/decision-explanation.js';
export * from './agent/learning-agent.js';
export * from './use-cases/personal-plan.usecases.js';
export * from './use-cases/ask-lesson.usecase.js';

// التذكيرات البريدية الاستباقية
export * from './ports/notifier.port.js';
export * from './ports/reminder-preferences.port.js';
export * from './use-cases/reminders.usecases.js';

// قياس الأثر للمدير فقط (PRD-16)
export * from './ports/admin-analytics.port.js';
export * from './use-cases/admin/admin-impact.usecases.js';

// مزامنة موضع مشاهدة الدرس عبر الحساب (PRD-12)
export * from './use-cases/lesson-position.usecases.js';

// التمارين العملية البرمجية ومحرّك التقييم (PRD-15 — Python & C++)
export * from './ports/code-evaluator.port.js';
export * from './ports/exercise-repository.port.js';
export * from './use-cases/exercise.usecases.js';
