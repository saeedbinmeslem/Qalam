/**
 * @file container.ts
 * @description Composition Root: النقطة الوحيدة التي تربط التنفيذات (Infrastructure)
 * بالمنافذ (Ports) وحالات الاستخدام. الصفحات تستورد من هنا فقط.
 * مع مفاتيح Supabase: قاعدة البيانات الفعلية. بدونها: ذاكرة + بذرة (للتطوير والاختبار).
 */
import {
  GetConceptDetailUseCase,
  GetConceptMapUseCase,
  GetLearnerDashboardUseCase,
  GetStudentAchievementsUseCase,
  SearchLessonLibraryUseCase,
  GetDiagnosticAttemptResultUseCase,
  GetDiagnosticUseCase,
  SubmitDiagnosticUseCase,
  type ConceptRepositoryPort,
  GetLearningPathUseCase,
  GetExerciseUseCase,
  GetLessonPositionUseCase,
  GetLessonQuizUseCase,
  StartOnboardingUseCase,
  AskLessonUseCase,
  BuildPersonalPlanUseCase,
  GetPersonalPlanUseCase,
  ListPlanHistoryUseCase,
  RestorePlanVersionUseCase,
  DeletePlanVersionUseCase,
  RevisePersonalPlanUseCase,
  EditPersonalPlanUseCase,
  ChangePlanPathUseCase,
  CompleteLessonUseCase,
  GetLessonUseCase,
  GetPathProgressUseCase,
  GetQuizAttemptResultUseCase,
  GetReminderPreferencesUseCase,
  ListLessonQuizAttemptsUseCase,
  LearningAgent,
  ListExercisesUseCase,
  ListLearningPathsUseCase,
  RecordLearningEventUseCase,
  SaveLessonPositionUseCase,
  SendStudyRemindersUseCase,
  SubmitExerciseAttemptUseCase,
  SubmitQuizUseCase,
  UpdateReminderPreferencesUseCase,
  type CodeEvaluatorPort,
  type EventReaderPort,
  type EventRecorderPort,
  type ExerciseRepositoryPort,
  type PathRepositoryPort,
  type QuestionRepositoryPort,
  type ReminderPreferencesPort,
} from '@qalam/application';
import {
  FakeNotifier,
  HttpCodeEvaluator,
  InMemoryConceptRepository,
  InMemoryEventRecorder,
  InMemoryExerciseRepository,
  InMemoryPathRepository,
  InMemoryQuestionRepository,
  InMemoryReminderPreferencesRepository,
  InMemoryTranscriptStore,
  PublishedPathRepository,
  FileSnapshotStore,
  ResendNotifier,
  takeSnapshot,
  SupabaseConceptRepository,
  SupabaseEventReader,
  SupabaseExerciseRepository,
  SupabaseQuestionRepository,
  SupabaseEventRecorder,
  SupabasePathRepository,
  SupabaseReminderPreferencesRepository,
  SupabaseTranscriptStore,
  createInitialSeedPath,
  randomIdGenerator,
  systemClock,
  type SupabaseDataClient,
  type SupabaseInsertClient,
} from '@qalam/infrastructure';
import type { TranscriptStorePort } from '@qalam/application';
import { join } from 'node:path';
import { createSupabaseServerClient, isSupabaseConfigured } from './auth';
import { getAgentLlmClient, getPlanLlmClient } from './llm';
import { getServiceClient } from './service-client';

export interface Container {
  /** «اسأل قلم»: يجيب من مادة الدرس فقط */
  askLesson: AskLessonUseCase;
  /** التعارف والخطة الشخصية */
  startOnboarding: StartOnboardingUseCase;
  buildPersonalPlan: BuildPersonalPlanUseCase;
  getPersonalPlan: GetPersonalPlanUseCase;
  listPlanHistory: ListPlanHistoryUseCase;
  restorePlanVersion: RestorePlanVersionUseCase;
  deletePlanVersion: DeletePlanVersionUseCase;
  /** تعديل الخطة بعد إنشائها: بالمحادثة (ذكاء اصطناعي) أو يدويًا */
  revisePersonalPlan: RevisePersonalPlanUseCase;
  editPersonalPlan: EditPersonalPlanUseCase;
  changePlanPath: ChangePlanPathUseCase;
  getDiagnostic: GetDiagnosticUseCase;
  getDiagnosticAttemptResult: GetDiagnosticAttemptResultUseCase;
  submitDiagnostic: SubmitDiagnosticUseCase;
  getLessonQuiz: GetLessonQuizUseCase;
  getQuizAttemptResult: GetQuizAttemptResultUseCase;
  listLessonQuizAttempts: ListLessonQuizAttemptsUseCase;
  submitQuiz: SubmitQuizUseCase;
  completeLesson: CompleteLessonUseCase;
  getPathProgress: GetPathProgressUseCase;
  getLearningPath: GetLearningPathUseCase;
  getLesson: GetLessonUseCase;
  listLearningPaths: ListLearningPathsUseCase;
  recordLearningEvent: RecordLearningEventUseCase;
  /** وكيل التعلّم: القواعد حتمية، والنموذج اللغوي اختياري لصياغة الشرح فقط */
  learningAgent: LearningAgent;
  /** أقسام المنصة: المكتبة، خريطة المفاهيم، لوحة المتعلم، ولوحة الإنجازات */
  searchLessonLibrary: SearchLessonLibraryUseCase;
  getConceptMap: GetConceptMapUseCase;
  getConceptDetail: GetConceptDetailUseCase;
  getLearnerDashboard: GetLearnerDashboardUseCase;
  getStudentAchievements: GetStudentAchievementsUseCase;
  /** تفضيلات تذكيرات البريد والملخص الأسبوعي */
  getReminderPreferences: GetReminderPreferencesUseCase;
  updateReminderPreferences: UpdateReminderPreferencesUseCase;
  /** مزامنة موضع مشاهدة الدرس عبر أجهزة المتعلم (PRD-12) */
  saveLessonPosition: SaveLessonPositionUseCase;
  getLessonPosition: GetLessonPositionUseCase;
  /** التمارين العملية البرمجية (PRD-15 — Python & C++) */
  listExercises: ListExercisesUseCase;
  getExercise: GetExerciseUseCase;
  submitExerciseAttempt: SubmitExerciseAttemptUseCase;
  evaluatorConfigured: boolean;
}

function assemble(
  paths: PathRepositoryPort,
  events: EventRecorderPort & EventReaderPort,
  questions: QuestionRepositoryPort,
  concepts: ConceptRepositoryPort,
  reminders: ReminderPreferencesPort,
  transcriptStore: TranscriptStorePort,
  exercises: ExerciseRepositoryPort,
  evaluator: CodeEvaluatorPort,
): Container {
  const publishedPaths = new PublishedPathRepository(paths);
  const diagnosticDeps = { paths: publishedPaths, questions, concepts };
  const learningAgent = new LearningAgent({
    paths: publishedPaths,
    events,
    recorder: events,
    clock: systemClock,
    llm: getAgentLlmClient(),
  });
  const planDeps = { paths: publishedPaths, events, clock: systemClock, llm: getPlanLlmClient(), concepts };
  return {
    // السؤال: نماذج خفيفة أولًا، وإجمالي 120ث (تحت maxDuration لصفحة الدرس) ليبقى الردّ مفتوحًا لدقيقتين عند البطء
    askLesson: new AskLessonUseCase({
      paths: publishedPaths,
      llm: getPlanLlmClient(120000, { fast: true }),
      events,
      recorder: events,
      clock: systemClock,
      questions,
      transcriptStore,
    }),
    startOnboarding: new StartOnboardingUseCase(planDeps),
    // صياغة العناوين تجري في الخلفية، فمهلتها أطول من مهلة اختيار المسار
    buildPersonalPlan: new BuildPersonalPlanUseCase({ ...planDeps, llm: getPlanLlmClient(100000) }),
    getPersonalPlan: new GetPersonalPlanUseCase({ ...planDeps, recorder: events }),
    listPlanHistory: new ListPlanHistoryUseCase(planDeps),
    restorePlanVersion: new RestorePlanVersionUseCase(planDeps),
    deletePlanVersion: new DeletePlanVersionUseCase(planDeps),
    // تحت maxDuration لصفحة الخطة (60ث)
    revisePersonalPlan: new RevisePersonalPlanUseCase({ ...planDeps, llm: getPlanLlmClient(50000) }),
    editPersonalPlan: new EditPersonalPlanUseCase(planDeps),
    changePlanPath: new ChangePlanPathUseCase(planDeps),
    getDiagnostic: new GetDiagnosticUseCase(diagnosticDeps),
    getDiagnosticAttemptResult: new GetDiagnosticAttemptResultUseCase(diagnosticDeps, events),
    submitDiagnostic: new SubmitDiagnosticUseCase(diagnosticDeps, events, systemClock, randomIdGenerator),
    getLessonQuiz: new GetLessonQuizUseCase(questions),
    getQuizAttemptResult: new GetQuizAttemptResultUseCase(questions, events),
    listLessonQuizAttempts: new ListLessonQuizAttemptsUseCase(events),
    submitQuiz: new SubmitQuizUseCase(questions, events, systemClock, events, randomIdGenerator),
    completeLesson: new CompleteLessonUseCase(questions, events, events, systemClock),
    getPathProgress: new GetPathProgressUseCase(publishedPaths, events),
    getLearningPath: new GetLearningPathUseCase(publishedPaths, concepts, { onlyPublished: true }),
    getLesson: new GetLessonUseCase(publishedPaths, { onlyPublished: true }),
    listLearningPaths: new ListLearningPathsUseCase(publishedPaths, { onlyPublished: true }),
    recordLearningEvent: new RecordLearningEventUseCase(events, systemClock),
    learningAgent,
    searchLessonLibrary: new SearchLessonLibraryUseCase(publishedPaths),
    getConceptMap: new GetConceptMapUseCase(concepts, publishedPaths),
    getConceptDetail: new GetConceptDetailUseCase(concepts, publishedPaths),
    getLearnerDashboard: new GetLearnerDashboardUseCase(publishedPaths, events, learningAgent),
    getStudentAchievements: new GetStudentAchievementsUseCase(publishedPaths, events, concepts, systemClock),
    getReminderPreferences: new GetReminderPreferencesUseCase(reminders),
    updateReminderPreferences: new UpdateReminderPreferencesUseCase(reminders, systemClock),
    saveLessonPosition: new SaveLessonPositionUseCase({ paths: publishedPaths, events, clock: systemClock }),
    getLessonPosition: new GetLessonPositionUseCase({ paths: publishedPaths, events }),
    listExercises: new ListExercisesUseCase(exercises),
    getExercise: new GetExerciseUseCase(exercises),
    submitExerciseAttempt: new SubmitExerciseAttemptUseCase({
      exercises,
      evaluator,
      recorder: events,
      clock: systemClock,
      ids: randomIdGenerator,
      agent: learningAgent,
    }),
    evaluatorConfigured: evaluator.configured,
  };
}

/** مخزن الذاكرة المحلي: تشاركه الصفحات العامة ولوحة التحكم ليظهر كل تعديل فورًا */
export interface LocalStore {
  paths: InMemoryPathRepository;
  concepts: InMemoryConceptRepository;
  questions: InMemoryQuestionRepository;
  events: InMemoryEventRecorder;
  reminders: InMemoryReminderPreferencesRepository;
  exercises: InMemoryExerciseRepository;
}

// على globalThis لأن Next في وضع التطوير قد يحمّل الوحدة أكثر من مرة (صفحات وإجراءات الخادم)
const globalForQalam = globalThis as typeof globalThis & { __qalamLocalStore?: Promise<LocalStore> };

/**
 * المخزن المحلي يُحفظ كلقطة JSON بعد كل تعديل (لا تضيع المسودات عند إعادة التشغيل)،
 * ويُقرأ منها عند البدء؛ فإن لم توجد نبدأ من البذرة. المسار بـ QALAM_LOCAL_STORE أو .data/ (مستثنى من git).
 */
export function localStorePath(): string {
  return process.env.QALAM_LOCAL_STORE || join(process.cwd(), '.data', 'local-store.json');
}

async function buildLocal(): Promise<LocalStore> {
  const file = new FileSnapshotStore(localStorePath());
  let ready = false;
  const store: LocalStore = {} as LocalStore;
  const persist = () => {
    if (!ready) return;
    file.save(
      takeSnapshot({
        paths: store.paths.list(),
        concepts: store.concepts.list(),
        questions: store.questions.list(),
        events: store.events.events,
      }),
    );
  };
  store.paths = new InMemoryPathRepository(persist);
  store.concepts = new InMemoryConceptRepository(persist);
  store.questions = new InMemoryQuestionRepository(persist);
  store.events = new InMemoryEventRecorder(persist);
  store.reminders = new InMemoryReminderPreferencesRepository();
  store.exercises = new InMemoryExerciseRepository();

  const saved = file.load();
  if (saved) {
    for (const path of saved.paths) await store.paths.save(path);
    for (const concept of saved.concepts) await store.concepts.save(concept);
    for (const question of saved.questions) await store.questions.save(question);
    for (const event of saved.events) await store.events.record(event);
  } else {
    const { path, concepts } = createInitialSeedPath();
    await store.paths.save(path);
    for (const concept of concepts) await store.concepts.save(concept);
  }
  ready = true;
  if (!saved) persist();
  return store;
}

export function getLocalStore(): Promise<LocalStore> {
  globalForQalam.__qalamLocalStore ??= buildLocal();
  return globalForQalam.__qalamLocalStore;
}

export async function getContainer(): Promise<Container> {
  const evaluator = new HttpCodeEvaluator({
    baseUrl: process.env.EVALUATOR_URL,
    token: process.env.EVALUATOR_TOKEN,
  });
  if (isSupabaseConfigured()) {
    // عميل لكل طلب لأن الجلسة (RLS) مرتبطة بملفات ارتباط الطلب
    const client = await createSupabaseServerClient();
    const recorder = new SupabaseEventRecorder(client as unknown as SupabaseInsertClient);
    const reader = new SupabaseEventReader(client as unknown as SupabaseDataClient);
    // الأسئلة والتمارين بمفتاح الخدمة على الخادم فقط: التصحيح هنا ولا تصل الإجابات/الحالات المخفية للمتصفح
    return assemble(
      new SupabasePathRepository(client as unknown as SupabaseDataClient),
      {
        record: (event) => recorder.record(event),
        listByUser: (userId, types) => reader.listByUser(userId, types),
      },
      new SupabaseQuestionRepository(getServiceClient()),
      new SupabaseConceptRepository(client as unknown as SupabaseDataClient),
      new SupabaseReminderPreferencesRepository(client as unknown as SupabaseDataClient),
      new SupabaseTranscriptStore(getServiceClient()),
      new SupabaseExerciseRepository(getServiceClient()),
      evaluator,
    );
  }
  const local = await getLocalStore();
  return assemble(
    local.paths,
    local.events,
    local.questions,
    local.concepts,
    local.reminders,
    new InMemoryTranscriptStore(),
    local.exercises,
    evaluator,
  );
}

/** مشغّل تذكيرات البريد لمسار Cron اليومي: يستخدم مفتاح الخدمة على الخادم وResend عند توفر مفاتيحه */
export async function getReminderRunner(): Promise<SendStudyRemindersUseCase> {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() ?? '';
  const notifier = apiKey && fromEmail ? new ResendNotifier({ apiKey, fromEmail }) : new FakeNotifier();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://qalam.app';

  if (isSupabaseConfigured()) {
    const client = getServiceClient();
    const recorder = new SupabaseEventRecorder(client as unknown as SupabaseInsertClient);
    const reader = new SupabaseEventReader(client);
    return new SendStudyRemindersUseCase({
      preferences: new SupabaseReminderPreferencesRepository(client),
      paths: new PublishedPathRepository(new SupabasePathRepository(client)),
      events: {
        record: (event) => recorder.record(event),
        listByUser: (userId, types) => reader.listByUser(userId, types),
      },
      notifier,
      clock: systemClock,
      siteUrl,
    });
  }

  const local = await getLocalStore();
  return new SendStudyRemindersUseCase({
    preferences: local.reminders,
    paths: new PublishedPathRepository(local.paths),
    events: local.events,
    notifier,
    clock: systemClock,
    siteUrl,
  });
}
