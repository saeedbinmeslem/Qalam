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
  ListLessonQuizAttemptsUseCase,
  LearningAgent,
  ListLearningPathsUseCase,
  RecordLearningEventUseCase,
  SubmitQuizUseCase,
  type EventReaderPort,
  type EventRecorderPort,
  type PathRepositoryPort,
  type QuestionRepositoryPort,
} from '@qalam/application';
import {
  InMemoryConceptRepository,
  InMemoryEventRecorder,
  InMemoryPathRepository,
  InMemoryQuestionRepository,
  PublishedPathRepository,
  FileSnapshotStore,
  takeSnapshot,
  SupabaseConceptRepository,
  SupabaseEventReader,
  SupabaseQuestionRepository,
  SupabaseEventRecorder,
  SupabasePathRepository,
  createInitialSeedPath,
  randomIdGenerator,
  systemClock,
  type SupabaseDataClient,
  type SupabaseInsertClient,
} from '@qalam/infrastructure';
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
}

function assemble(
  paths: PathRepositoryPort,
  events: EventRecorderPort & EventReaderPort,
  questions: QuestionRepositoryPort,
  concepts: ConceptRepositoryPort,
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
    askLesson: new AskLessonUseCase({ paths: publishedPaths, llm: getPlanLlmClient(120000, { fast: true }) }),
    startOnboarding: new StartOnboardingUseCase(planDeps),
    // صياغة العناوين تجري في الخلفية، فمهلتها أطول من مهلة اختيار المسار
    buildPersonalPlan: new BuildPersonalPlanUseCase({ ...planDeps, llm: getPlanLlmClient(100000) }),
    getPersonalPlan: new GetPersonalPlanUseCase(planDeps),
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
  };
}

/** مخزن الذاكرة المحلي: تشاركه الصفحات العامة ولوحة التحكم ليظهر كل تعديل فورًا */
export interface LocalStore {
  paths: InMemoryPathRepository;
  concepts: InMemoryConceptRepository;
  questions: InMemoryQuestionRepository;
  events: InMemoryEventRecorder;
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
  if (isSupabaseConfigured()) {
    // عميل لكل طلب لأن الجلسة (RLS) مرتبطة بملفات ارتباط الطلب
    const client = await createSupabaseServerClient();
    const recorder = new SupabaseEventRecorder(client as unknown as SupabaseInsertClient);
    const reader = new SupabaseEventReader(client as unknown as SupabaseDataClient);
    // الأسئلة بمفتاح الخدمة على الخادم فقط: التصحيح هنا ولا تصل الإجابات الصحيحة للمتصفح قبل التسليم
    return assemble(
      new SupabasePathRepository(client as unknown as SupabaseDataClient),
      {
        record: (event) => recorder.record(event),
        listByUser: (userId, types) => reader.listByUser(userId, types),
      },
      new SupabaseQuestionRepository(getServiceClient()),
      new SupabaseConceptRepository(client as unknown as SupabaseDataClient),
    );
  }
  const local = await getLocalStore();
  return assemble(local.paths, local.events, local.questions, local.concepts);
}
