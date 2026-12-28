/**
 * @file route.ts
 * @description مسار Cron اليومي لإرسال تذكيرات البريد الاستباقية والملخص الأسبوعي (PRD-14).
 * محمي بسر `Authorization: Bearer <CRON_SECRET>`؛ أي طلب بلا سر صحيح يُرفض بـ 401.
 */
import { NextResponse } from 'next/server';
import { getReminderRunner } from '../../../../composition/container';
import { isAuthorizedCronRequest } from './auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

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
