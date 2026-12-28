import { timingSafeEqual } from 'node:crypto';

export function isAuthorizedCronRequest(authHeader: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim() ?? '';
  if (!expected || !authHeader || !authHeader.startsWith('Bearer ')) return false;
  const provided = authHeader.slice('Bearer '.length);
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
