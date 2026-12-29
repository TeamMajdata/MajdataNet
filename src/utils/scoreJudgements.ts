import { gradeNames, scoreCategories, summarizeGrades, type JudgeDetail, type JudgeInfo, type ReplayBreakdown } from '@majdata/majview/replay';
import type { PlayScoreDetails } from '@/types/score';

export interface ScoreJudgements {
  detail: JudgeDetail;
  byType: ReplayBreakdown;
}

/** 判定明细是可选的。服务端允许省略计数为零的类型和档位，不能把整份缺失的明细当成零分。 */
export function recordedJudgements(source: PlayScoreDetails['detail']): ScoreJudgements | null {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return null;
  const detail = {} as JudgeDetail;
  const byType = {} as ReplayBreakdown;
  let hasCounts = false;
  for (const kind of scoreCategories) {
    const input = source[kind];
    if (input !== undefined && (!input || typeof input !== 'object' || Array.isArray(input))) return null;
    const row = {} as JudgeInfo;
    for (const grade of gradeNames) {
      const count = input?.[grade];
      if (count !== undefined) {
        if (!Number.isInteger(count) || count < 0 || count > 0x7fffffff) return null;
        hasCounts = true;
      }
      row[grade] = count ?? 0;
    }
    detail[kind] = row;
    byType[kind] = summarizeGrades(row);
  }
  return hasCounts ? { detail, byType } : null;
}
