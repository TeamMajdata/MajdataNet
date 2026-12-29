import { expect, it } from 'vitest';
import { recordedJudgements } from '@/utils/scoreJudgements';

it('groups each of the fifteen recorded grades without merging Too Fast into the raw miss count', () => {
  const tap = {
    miss: 1, lateGood: 2, lateGreat3rd: 3, lateGreat2nd: 4, lateGreat: 5, latePerfect3rd: 6, latePerfect2nd: 7,
    perfect: 8, fastPerfect2nd: 9, fastPerfect3rd: 10, fastGreat: 11, fastGreat2nd: 12, fastGreat3rd: 13, fastGood: 14, tooFast: 15,
  };
  const result = recordedJudgements({ tap, break: { perfect: 1, fastPerfect2nd: 2 } })!;
  expect(result.detail.tap).toEqual(tap);
  expect(result.byType.tap).toEqual({ critical: 8, perfect: 32, great: 48, good: 16, miss: 16, dxScore: 136 });
  expect(result.byType.break).toEqual({ critical: 1, perfect: 2, great: 0, good: 0, miss: 0, dxScore: 7 });
  expect(result.byType.hold).toEqual({ critical: 0, perfect: 0, great: 0, good: 0, miss: 0, dxScore: 0 });
  expect(Object.values(result.detail.touch)).toEqual(Array(15).fill(0));
});

it('distinguishes omitted or malformed details from real zero counts', () => {
  expect(recordedJudgements(undefined)).toBeNull();
  expect(recordedJudgements(null)).toBeNull();
  expect(recordedJudgements({})).toBeNull();
  expect(recordedJudgements({ tap: { perfect: 0 } })?.byType.tap.dxScore).toBe(0);
  for (const miss of [-1, 1.5, Infinity, 2 ** 31]) {
    expect(recordedJudgements({ tap: { perfect: 2 }, slide: { miss } })).toBeNull();
  }
});
