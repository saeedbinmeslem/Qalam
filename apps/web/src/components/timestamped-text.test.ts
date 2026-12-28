import { describe, expect, it } from 'vitest';
import { clampSegmentSeconds } from './lesson-player-controller';
import { parseTimestampParts } from './timestamped-text';

describe('PRD-12 player helpers', () => {
  it('clamps seek and sync positions strictly within [startSeconds, endSeconds]', () => {
    expect(clampSegmentSeconds(10, 60, 300)).toBe(60);
    expect(clampSegmentSeconds(120.8, 60, 300)).toBe(120);
    expect(clampSegmentSeconds(500, 60, 300)).toBe(300);
    expect(clampSegmentSeconds(Number.NaN, 60, 300)).toBe(60);
  });

  it('converts in-range [MM:SS] tokens into clickable jump parts and leaves out-of-range plain', () => {
    const parts = parseTimestampParts('انظر [02:30] ثم [09:00] للمثال [00:15]', 60, 300);
    expect(parts).toEqual([
      { kind: 'text', value: 'انظر ' },
      { kind: 'timestamp', label: '02:30', seconds: 150 },
      { kind: 'text', value: ' ثم [09:00] للمثال [00:15]' },
    ]);
  });
});
