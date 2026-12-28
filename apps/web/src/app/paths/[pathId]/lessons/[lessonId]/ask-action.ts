'use server';

/**
 * @file ask-action.ts
 * @description «اسأل قلم» الحواري (PRD-13 + PRD-12): يحوّل السؤال وسجل المحادثة والنية السريعة والطابع الزمني إلى use case.
 * لا منطق عمل هنا.
 */
import { ASK_QUICK_INTENTS, type AskChatMessage, type AskQuickIntent } from '@qalam/application';
import { getAuth } from '../../../../../composition/auth';
import { getContainer } from '../../../../../composition/container';

export interface AskState {
  question?: string;
  answer?: string;
  grounded?: boolean;
  followUps?: string[];
  error?: string;
  /** معرّف متسلسل ليعرف العميل أن هناك ردًا جديدًا ويضيفه إلى سجل المحادثة */
  turnId?: number;
  atSeconds?: number;
  quickIntent?: AskQuickIntent;
}

function parseHistory(raw: FormDataEntryValue | null): AskChatMessage[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is AskChatMessage =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as AskChatMessage).role === 'user' || (m as AskChatMessage).role === 'assistant') &&
          typeof (m as AskChatMessage).content === 'string',
      )
      .slice(-6);
  } catch {
    return [];
  }
}

export async function askLessonAction(previous: AskState, data: FormData): Promise<AskState> {
  const question = String(data.get('question') ?? '').trim();
  const nextTurn = (previous.turnId ?? 0) + 1;
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) return { question, error: 'سجّل الدخول لتسأل', turnId: nextTurn };

  const rawIntent = String(data.get('quickIntent') ?? '').trim();
  const quickIntent = (ASK_QUICK_INTENTS as readonly string[]).includes(rawIntent)
    ? (rawIntent as AskQuickIntent)
    : undefined;

  const rawAtSeconds = String(data.get('atSeconds') ?? '').trim();
  const parsedAt = rawAtSeconds ? Number(rawAtSeconds) : Number.NaN;
  const atSeconds = Number.isFinite(parsedAt) && parsedAt >= 0 ? Math.floor(parsedAt) : undefined;

  const history = parseHistory(data.get('history'));

  try {
    const { askLesson } = await getContainer();
    const result = await askLesson.execute({
      pathId: String(data.get('pathId') ?? ''),
      lessonId: String(data.get('lessonId') ?? ''),
      question,
      userId: user.id,
      history,
      ...(quickIntent ? { quickIntent } : {}),
      ...(atSeconds !== undefined ? { atSeconds } : {}),
    });
    return {
      question,
      answer: result.answer,
      grounded: result.grounded,
      followUps: result.followUps,
      turnId: nextTurn,
      ...(atSeconds !== undefined ? { atSeconds } : {}),
      ...(quickIntent ? { quickIntent } : {}),
    };
  } catch (error) {
    return {
      question,
      error: error instanceof Error ? error.message : 'تعذّر الإجابة الآن',
      turnId: nextTurn,
    };
  }
}
