import { describe, expect, it, vi } from 'vitest';
import { SupabaseAdminAnalyticsRepository } from './admin-analytics.repository.js';
import type { SupabaseDataClient } from './supabase-path.repository.js';

describe('SupabaseAdminAnalyticsRepository pagination', () => {
  it('pages through learning_events in 1000-row batches when range() is available', async () => {
    const batch1 = Array.from({ length: 1000 }, (_, i) => ({
      user_id: `u-${i}`,
      type: 'lesson_opened',
      payload: {},
      occurred_at: '2026-12-01T00:00:00.000Z',
    }));
    const batch2 = Array.from({ length: 8 }, (_, i) => ({
      user_id: `u-${1000 + i}`,
      type: 'lesson_completed',
      payload: { lessonId: 'l1' },
      occurred_at: '2026-12-02T00:00:00.000Z',
    }));

    const range = vi
      .fn()
      .mockResolvedValueOnce({ data: batch1, error: null })
      .mockResolvedValueOnce({ data: batch2, error: null });

    const client = {
      from: () => ({
        select: () => ({
          range,
          eq: () => ({ range }),
        }),
        upsert: async () => ({ error: null }),
        delete: () => ({ eq: async () => ({ error: null }) }),
      }),
    } as unknown as SupabaseDataClient;

    const repo = new SupabaseAdminAnalyticsRepository(client);
    const events = await repo.listAllEvents();

    expect(events).toHaveLength(1008);
    expect(range).toHaveBeenCalledTimes(2);
    expect(range).toHaveBeenNthCalledWith(1, 0, 999);
    expect(range).toHaveBeenNthCalledWith(2, 1000, 1999);
  });
});
