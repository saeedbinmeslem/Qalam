/**
 * @file route.ts
 * @description حفظ آخر موضع مشاهدة للدرس داخل حساب المتعلم للمزامنة بين الأجهزة (PRD-12).
 * يعتمد على المستخدم المصادق في الخادم فقط (لا يقبل userId من جسم الطلب).
 */
import { NextResponse } from 'next/server';
import { getAuth } from '../../../composition/auth';
import { getContainer } from '../../../composition/container';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) return NextResponse.json({ error: 'سجّل الدخول أولًا' }, { status: 401 });

  let body: { pathId?: unknown; lessonId?: unknown; seconds?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 });
  }

  const pathId = typeof body.pathId === 'string' ? body.pathId : '';
  const lessonId = typeof body.lessonId === 'string' ? body.lessonId : '';
  const seconds = typeof body.seconds === 'number' ? body.seconds : Number(body.seconds);
  if (!pathId || !lessonId || !Number.isFinite(seconds) || seconds < 0) {
    return NextResponse.json({ error: 'بيانات الموضع غير صالحة' }, { status: 400 });
  }

  try {
    const { saveLessonPosition } = await getContainer();
    const result = await saveLessonPosition.execute({
      userId: user.id,
      pathId,
      lessonId,
      seconds,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذّر حفظ موضع المشاهدة';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
