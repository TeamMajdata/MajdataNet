import { endpoints } from '@/config/api';
import type { ScoreDetails } from '@/types/score';
import { ApiError, apiRequest } from './apiClient';

export function isScoreId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value);
}

function isScoreDetails(value: unknown, scoreId: string): value is ScoreDetails {
  if (!value || typeof value !== 'object') return false;
  const score = value as Partial<ScoreDetails>;
  if (!isScoreId(score.id) || score.id.toLowerCase() !== scoreId.toLowerCase()
    || typeof score.playerId !== 'string' || typeof score.chartId !== 'string'
    || typeof score.levelHash !== 'string'
    || !Number.isFinite(score.acc?.dx) || !Number.isFinite(score.acc?.classic)
    || !Number.isInteger(score.dxScore) || !Number.isInteger(score.comboState)
    || typeof score.timestamp !== 'string' || !Number.isFinite(Date.parse(score.timestamp))
    || (score.userAgent != null && typeof score.userAgent !== 'string')) return false;

  // 空数组也是最佳成绩。只有单次成绩具有顶层 hasRecord。
  if (score.modifications === undefined) return typeof score.hasRecord === 'boolean';
  return score.hasRecord === undefined && Array.isArray(score.modifications)
    && score.modifications.every(entry => isScoreId(entry?.play_record_id)
      && Number.isInteger(entry.type) && typeof entry.hasRecord === 'boolean');
}

/** 只查询成绩数值与回放可用性，不下载回放事件。 */
export async function fetchScoreDetails(scoreId: string, signal?: AbortSignal): Promise<ScoreDetails> {
  if (!isScoreId(scoreId)) throw new ApiError(400, undefined, 'Invalid score ID');
  const result = await apiRequest<unknown>(endpoints.maiscore.byId(scoreId), { signal });
  signal?.throwIfAborted();
  if (!isScoreDetails(result, scoreId)) throw new TypeError('Invalid score details');
  return result;
}
