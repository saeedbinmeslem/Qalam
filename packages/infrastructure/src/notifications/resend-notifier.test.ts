import { describe, expect, it, vi } from 'vitest';
import { FakeNotifier, ResendNotifier } from './resend-notifier.js';

describe('ResendNotifier & FakeNotifier (PRD-14)', () => {
  it('sends payload to Resend REST API with Bearer token', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    const notifier = new ResendNotifier({
      apiKey: 're_test_123',
      fromEmail: 'Qalam <noreply@qalam.app>',
      fetchFn,
    });

    await notifier.sendEmail({
      to: 'learner@example.com',
      subject: 'مراجعة سريعة',
      html: '<p>مرحبًا</p>',
      text: 'مرحبًا',
    });

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer re_test_123');
    expect(JSON.parse(init.body)).toEqual({
      from: 'Qalam <noreply@qalam.app>',
      to: ['learner@example.com'],
      subject: 'مراجعة سريعة',
      html: '<p>مرحبًا</p>',
      text: 'مرحبًا',
    });
  });

  it('throws clear error on non-2xx Resend response or missing config', async () => {
    const badFetch = vi.fn().mockResolvedValue(new Response('rate limited', { status: 429 }));
    const notifier = new ResendNotifier({
      apiKey: 're_test_123',
      fromEmail: 'noreply@qalam.app',
      fetchFn: badFetch,
    });
    await expect(
      notifier.sendEmail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
    ).rejects.toThrow(/429/);

    const unconfigured = new ResendNotifier({ apiKey: '', fromEmail: '' });
    await expect(
      unconfigured.sendEmail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
    ).rejects.toThrow(/RESEND_API_KEY/);
  });

  it('records messages in FakeNotifier without network calls', async () => {
    const fake = new FakeNotifier();
    await fake.sendEmail({ to: 'a@b.com', subject: 'sub', html: '<p>hi</p>', text: 'hi' });
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]!.to).toBe('a@b.com');
  });
});
