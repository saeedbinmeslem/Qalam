/**
 * @file route.ts
 * @description تصدير CSV مجهّل الهوية لقياس الأثر للمدير فقط (PRD-16). التحقق داخل ExportImpactCsvUseCase.
 */
import { ForbiddenError, UnauthenticatedError } from '@qalam/application';
import { NextResponse } from 'next/server';
import { getAdminContainer } from '../../../../composition/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const admin = await getAdminContainer();
    const csv = await admin.exportImpactCsv.execute({ actor: admin.actor });
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="qalam-impact-report.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return NextResponse.json({ error: 'سجّل الدخول أولًا' }, { status: 401 });
    }
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: 'للمديرين فقط' }, { status: 403 });
    }
    return NextResponse.json({ error: 'تعذّر تصدير تقرير الأثر' }, { status: 500 });
  }
}
