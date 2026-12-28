import { describe, expect, it } from 'vitest';
import { isAuthorizedCronRequest } from './route';

describe('isAuthorizedCronRequest (PRD-14)', () => {
  it('rejects missing secret or missing/wrong bearer token', () => {
    expect(isAuthorizedCronRequest(null, undefined)).toBe(false);
    expect(isAuthorizedCronRequest(null, '')).toBe(false);
    expect(isAuthorizedCronRequest('Bearer secret', undefined)).toBe(false);
    expect(isAuthorizedCronRequest(null, 'secret')).toBe(false);
    expect(isAuthorizedCronRequest('Basic secret', 'secret')).toBe(false);
    expect(isAuthorizedCronRequest('Bearer wrong', 'secret')).toBe(false);
    expect(isAuthorizedCronRequest('Bearer secret2', 'secret')).toBe(false);
  });

  it('accepts exact matching Bearer secret', () => {
    expect(isAuthorizedCronRequest('Bearer my-cron-secret', 'my-cron-secret')).toBe(true);
  });
});
