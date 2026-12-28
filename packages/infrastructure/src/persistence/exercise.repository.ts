/**
 * @file exercise.repository.ts
 * @description مستودعا التمارين العملية: بالذاكرة (مع تمرينين حقيقيين: Python وC++) وSupabase (جدول exercises).
 */

import type { ExerciseRepositoryPort } from '@qalam/application';
import {
  Exercise,
  createConceptId,
  createExerciseId,
  createLessonId,
  createPathId,
  type ExerciseId,
  type ExerciseLanguage,
  type ExerciseTestCase,
  type LessonId,
} from '@qalam/domain';
import type { SupabaseDataClient } from './supabase-path.repository.js';

/** بذرة أولية لتمرينين معتمدَين (Python وC++) ليظهر قسم التمارين عمليًا فورًا في التطوير */
export function createStarterExercises(): Exercise[] {
  return [
    new Exercise({
      id: createExerciseId('ex-py-sum'),
      pathId: createPathId('path-cs-basics'),
      lessonId: createLessonId('lesson-1'),
      conceptId: createConceptId('concept-basics'),
      title: 'مجموع عددين (Python)',
      prompt: 'اقرأ عددين صحيحين مفصولين بمسافة من الإدخال القياسي، ثم اطبع مجموعهما في سطر واحد.',
      language: 'python',
      starterCode: 'a, b = map(int, input().split())\n# اطبع مجموع a و b\n',
      testCases: [
        { id: 'tc-1', input: '5 10\n', expectedOutput: '15\n', isHidden: false },
        { id: 'tc-2', input: '-3 7\n', expectedOutput: '4\n', isHidden: false },
        { id: 'tc-3', input: '100 250\n', expectedOutput: '350\n', isHidden: true },
      ],
      status: 'approved',
    }),
    new Exercise({
      id: createExerciseId('ex-cpp-sum'),
      pathId: createPathId('path-cs-basics'),
      lessonId: createLessonId('lesson-1'),
      conceptId: createConceptId('concept-basics'),
      title: 'مجموع عددين (C++)',
      prompt: 'اقرأ عددين صحيحين من `std::cin`، ثم اطبع مجموعهما باستخدام `std::cout`.',
      language: 'cpp',
      starterCode:
        '#include <iostream>\n\nint main() {\n    int a, b;\n    if (std::cin >> a >> b) {\n        // اطبع مجموع a و b\n    }\n    return 0;\n}\n',
      testCases: [
        { id: 'tc-1', input: '5 10\n', expectedOutput: '15\n', isHidden: false },
        { id: 'tc-2', input: '-3 7\n', expectedOutput: '4\n', isHidden: false },
        { id: 'tc-3', input: '100 250\n', expectedOutput: '350\n', isHidden: true },
      ],
      status: 'approved',
    }),
  ];
}

export class InMemoryExerciseRepository implements ExerciseRepositoryPort {
  private readonly items = new Map<string, Exercise>();

  constructor(seed: readonly Exercise[] = createStarterExercises()) {
    for (const ex of seed) this.items.set(ex.id, ex);
  }

  async findAll(): Promise<Exercise[]> {
    return [...this.items.values()];
  }

  async findById(id: ExerciseId): Promise<Exercise | null> {
    return this.items.get(id) ?? null;
  }

  async findByLesson(lessonId: LessonId): Promise<Exercise[]> {
    return [...this.items.values()].filter((e) => e.lessonId === lessonId);
  }

  async save(exercise: Exercise): Promise<void> {
    this.items.set(exercise.id, exercise);
  }

  async delete(id: ExerciseId): Promise<void> {
    this.items.delete(id);
  }
}

interface ExerciseRow {
  id: string;
  path_id: string;
  lesson_id: string;
  concept_id: string;
  title: string;
  prompt: string;
  language: string;
  starter_code: string;
  test_cases: ExerciseTestCase[];
  status: 'draft' | 'approved';
}

function toExercise(row: ExerciseRow): Exercise {
  return new Exercise({
    id: createExerciseId(row.id),
    pathId: createPathId(row.path_id),
    lessonId: createLessonId(row.lesson_id),
    conceptId: createConceptId(row.concept_id),
    title: row.title,
    prompt: row.prompt,
    language: (row.language === 'cpp' ? 'cpp' : 'python') as ExerciseLanguage,
    starterCode: row.starter_code ?? '',
    testCases: Array.isArray(row.test_cases) ? row.test_cases : [],
    status: row.status === 'approved' ? 'approved' : 'draft',
  });
}

export class SupabaseExerciseRepository implements ExerciseRepositoryPort {
  constructor(private readonly client: SupabaseDataClient) {}

  private readonly cols =
    'id, path_id, lesson_id, concept_id, title, prompt, language, starter_code, test_cases, status';

  async findAll(): Promise<Exercise[]> {
    const { data, error } = await this.client.from('exercises').select(this.cols);
    if (error) throw new Error(`تعذّرت قراءة التمارين: ${error.message}`);
    return ((data ?? []) as ExerciseRow[]).map(toExercise);
  }

  async findById(id: ExerciseId): Promise<Exercise | null> {
    const { data, error } = await this.client.from('exercises').select(this.cols).eq('id', id);
    if (error) throw new Error(`تعذّرت قراءة التمرين: ${error.message}`);
    const row = ((data ?? []) as ExerciseRow[])[0];
    return row ? toExercise(row) : null;
  }

  async findByLesson(lessonId: LessonId): Promise<Exercise[]> {
    const { data, error } = await this.client
      .from('exercises')
      .select(this.cols)
      .eq('lesson_id', lessonId);
    if (error) throw new Error(`تعذّرت قراءة تمارين الدرس: ${error.message}`);
    return ((data ?? []) as ExerciseRow[]).map(toExercise);
  }

  async save(exercise: Exercise): Promise<void> {
    const { error } = await this.client.from('exercises').upsert([
      {
        id: exercise.id,
        path_id: exercise.pathId,
        lesson_id: exercise.lessonId,
        concept_id: exercise.conceptId,
        title: exercise.title,
        prompt: exercise.prompt,
        language: exercise.language,
        starter_code: exercise.starterCode,
        test_cases: exercise.testCases,
        status: exercise.status,
      },
    ]);
    if (error) throw new Error(`تعذّر حفظ التمرين: ${error.message}`);
  }

  async delete(id: ExerciseId): Promise<void> {
    const { error } = await this.client.from('exercises').delete().eq('id', id);
    if (error) throw new Error(`تعذّر حذف التمرين: ${error.message}`);
  }
}
