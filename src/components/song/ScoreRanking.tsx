import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import useSWR from 'swr';
import { endpoints } from '@/config/api';
import { apiFetcher } from '@/utils/apiClient';
import { getComboState } from '@/utils/comboUtils';
import { getMobileScorePlatform } from '@/utils/scorePlatform';
import { isScoreId } from '@/utils/scoreLookup';
import SectionLoading from '@/components/ui/SectionLoading';
import EmptyState from '@/components/ui/EmptyState';
import { CARD_SURFACE_CLASS } from '@/components/ui/surface';
import { RANK_BADGE_CLASS } from '@/components/score/rankBadge';
import ScoreLink from '@/components/score/ScoreLink';
import UserAvatar from '@/components/user/UserAvatar';
import type { ChartLeaderboardResponse, ChartScore, ScoreListProps } from '@/types';

/** Lucide 的新版图形，当前 react-icons 内置版本的手机更宽。https://lucide.dev/icons/tablet-smartphone */
function TabletSmartphone({ platform }: { platform: string }) {
  return (
    <svg role="img" aria-label={platform} className="size-3" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <title>{platform}</title>
      <path d="M5 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2h-4.4" />
      <path d="M7 18h.01" />
      <rect x="3" y="8" width="8" height="14" rx="2" />
    </svg>
  );
}

/** 评级标签和达成率的颜色：AP 金色、FC 蓝色、其余中性，未通过（低于 80%）红色 */
function resultStyle(score: ChartScore) {
  const combo = getComboState(score.comboState);
  if (score.acc < 80) return { text: 'Failed', badge: 'bg-red-500/20 text-red-300', acc: 'text-white/70' };
  if (combo === 'AP' || combo === 'AP+') return { text: combo, badge: 'bg-amber-400/20 text-amber-300', acc: 'text-amber-300' };
  if (combo === 'FC' || combo === 'FC+') return { text: combo, badge: 'bg-sky-400/20 text-sky-300', acc: 'text-sky-300' };
  return { text: combo || 'Clear', badge: 'bg-white/10 text-white/70', acc: 'text-white' };
}

function RankingRow({ score, rank, showHistory }: { score: ChartScore; rank: number; showHistory: boolean }) {
  const result = resultStyle(score);
  const platform = getMobileScorePlatform(score.userAgent);
  const columns = showHistory
    ? 'grid-cols-[1.75rem_minmax(0,1fr)_1rem_3rem_5rem_2rem] @lg:grid-cols-[2rem_minmax(0,1fr)_1.125rem_3rem_5.5rem_5rem]'
    : 'grid-cols-[2rem_minmax(0,1fr)_1.125rem_3rem_5.5rem]';
  return (
    <li className={`grid ${columns} items-center gap-1 @xs:gap-1.5 @lg:gap-3 hover:bg-white/[0.04] px-2 @lg:px-4 py-2.5 transition-colors`}>
      {RANK_BADGE_CLASS[rank - 1] ? (
        <span className={`justify-self-start px-1.5 py-0.5 rounded font-bold text-[0.7rem] tabular-nums leading-none ${RANK_BADGE_CLASS[rank - 1]}`}>#{rank}</span>
      ) : (
        <span className="pl-0.5 font-semibold text-white/40 text-xs tabular-nums">#{rank}</span>
      )}
      <Link to={'/space?id=' + encodeURIComponent(score.player.username)} className="@container group flex items-center gap-1.5 @lg:gap-2.5 min-w-0 no-underline">
        <UserAvatar username={score.player.username} avatarId={score.player.avatarId} alt="" className="@max-[5rem]:hidden! border border-white/15 rounded-full size-8 object-cover shrink-0" />
        <span className="font-medium text-white/90 group-hover:text-white text-sm truncate group-hover:underline underline-offset-2">{score.player.nickname || score.player.username}</span>
      </Link>
      {/* 仅标记移动端，桌面和未知平台保留空列以对齐连击状态和达成率。 */}
      <span className="justify-self-end text-white/80">
        {platform && <TabletSmartphone platform={platform} />}
      </span>
      <span className={`justify-self-center px-1.5 py-0.5 rounded font-semibold text-[0.7rem] leading-none ${result.badge}`}>{result.text}</span>
      <strong className={`font-semibold text-sm text-right tabular-nums ${result.acc}`}>{score.acc.toFixed(4)}%</strong>
      <ScoreLink id={score.id} action="history" subject={score.player.nickname || score.player.username} placement="ranking" />
    </li>
  );
}

export function ScoreRanking({ songid, chartLevel }: ScoreListProps) {
  const { t } = useTranslation();
  const { data, error, isLoading } = useSWR<ChartLeaderboardResponse>(
    endpoints.maiscore.chartLeaderboard(songid),
    apiFetcher,
  );

  if (error) return <p role="alert" className="py-6 text-sm">{t('song/ScoreRanking.FailedToLoad')}</p>;
  if (isLoading) return <SectionLoading />;

  const scores = chartLevel === undefined ? [] : data?.scores?.[chartLevel] ?? [];
  const showHistory = scores.some(score => isScoreId(score.id));
  // 排行榜跟着页头选中的难度走（页头已经标出选中的难度），人数在页签上
  return scores.length ? (
    <ol className={`@container ${CARD_SURFACE_CLASS} m-0 p-0 py-1 divide-y divide-white/[0.06] overflow-hidden list-none`}>
      {scores.map((score, index) => <RankingRow key={score.player.username} score={score} rank={index + 1} showHistory={showHistory} />)}
    </ol>
  ) : (
    <EmptyState>{t('song/ScoreRanking.NoRecords')}</EmptyState>
  );
}
