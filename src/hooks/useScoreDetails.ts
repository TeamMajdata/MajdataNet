import useSWR from 'swr';
import type { ScoreDetails } from '@/types/score';
import { fetchScoreDetails, isScoreId } from '@/utils/scoreLookup';

/** 历史列表与单次成绩页共用同一条游玩记录，切换 ID 时不沿用上一局。 */
export function useScoreDetails(id: string | null) {
  return useSWR<ScoreDetails, Error>(
    isScoreId(id) ? ['score', id.toLowerCase()] : null,
    ([, scoreId]: [string, string]) => fetchScoreDetails(scoreId),
    {
      dedupingInterval: 30_000,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
    },
  );
}
