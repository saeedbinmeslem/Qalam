/**
 * @file route.ts
 * @description مسار Cron اليومي لإرسال تذكيرات البريد الاستباقية والملخص الأسبوعي (PRD-14).
 * محمي بسر `Authorization: Bearer <CRON_SECRET>`؛ أي طلب بلا سر صحيح يُرفض بـ 401.
 */
import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getReminderRunner } from '../../../../composition/container';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export function isAuthorizedCronRequest(authHeader: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim() ?? '';
  if (!expected || !authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice('Bearer '.length);
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function handle(request: Request) {
  if (!isAuthorizedCronRequest(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'غير مصرّح' }, { status: 401 });
  }
  try {
    const runner = await getReminderRunner();
    const result = await runner.execute();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذّر تشغيل التذكيرات';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
