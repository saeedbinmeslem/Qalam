import { describe, expect, it } from 'vitest';
import { formatApproxMinutes, skippedLessonsSummary } from './format';

describe('formatApproxMinutes', () => {
  it('يصوغ الدقائق والساعات بالعربية المجرورة السليمة لما بعد «نحو»', () => {
    expect(formatApproxMinutes(1)).toBe('دقيقة واحدة');
    expect(formatApproxMinutes(2)).toBe('دقيقتين');
    expect(formatApproxMinutes(7)).toBe('7 دقائق');
    expect(formatApproxMinutes(14)).toBe('14 دقيقة');
    expect(formatApproxMinutes(60)).toBe('ساعة');
    expect(formatApproxMinutes(61)).toBe('ساعة ودقيقة');
    expect(formatApproxMinutes(62)).toBe('ساعة ودقيقتين');
    expect(formatApproxMinutes(65)).toBe('ساعة و5 دقائق');
    expect(formatApproxMinutes(120)).toBe('ساعتين');
    expect(formatApproxMinutes(180)).toBe('3 ساعات');
    expect(formatApproxMinutes(195)).toBe('3 ساعات و15 دقيقة');
  });
});

describe('skippedLessonsSummary', () => {
  it('يصوغ عدد الدروس المتخطاة بالعربية السليمة بعد «بتخطي»', () => {
    expect(skippedLessonsSummary(1)).toBe('بتخطي درس واحد أتقنتَ مفهومه');
    expect(skippedLessonsSummary(2)).toBe('بتخطي درسين أتقنتَ مفاهيمهما');
    expect(skippedLessonsSummary(3)).toBe('بتخطي 3 دروس أتقنتَ مفاهيمها');
    expect(skippedLessonsSummary(12)).toBe('بتخطي 12 درسًا أتقنتَ مفاهيمها');
  });
});
