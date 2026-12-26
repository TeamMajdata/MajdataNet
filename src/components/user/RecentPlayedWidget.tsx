import { useTranslation } from 'react-i18next';
import SectionLoading from '@/components/ui/SectionLoading';
import EmptyState from '@/components/ui/EmptyState';
import { ReplayFilter, ScorePager } from '@/components/score/ScoreListControls';
import { useScoreList } from '@/hooks/useScoreList';
import { useMemo, useRef } from 'react';
import useSWR from 'swr';
import { endpoints } from '@/config/api';
import { ScoreCard } from '@/components/score/ScoreCard';
import type { RecentPlayedWidgetProps, RecentPlayedData, Score } from '@/types';
import { m } from 'framer-motion';
import RecentActivityChart from '@/components/chart/RecentActivityChart';
import { SONG_GRID_CLASS } from '@/components/song/songGrid';
import { apiFetcher } from '@/utils/apiClient';
import { parseRecentTime } from '@/utils/recentActivity';

async function fetchRecent(url: string) {
  const data = await apiFetcher<RecentPlayedData[]>(url);
  if (!Array.isArray(data) || data.some(play => typeof play?.chartId !== 'string'
    || !Number.isFinite(play.acc) || !Number.isInteger(Number(play.level)) || play.level < 0 || play.level > 6)) {
    throw new TypeError('Invalid recent plays');
  }
  return data;
}

// ─── Data conversion ─────────────────────────────────────────────────────────

/**
 * 将 RecentPlayedData 转换为 Score 类型
 */
function convertToScore(data: RecentPlayedData): Score {
  const chartLevel = Number(data.level);
  const levels = new Array(chartLevel + 1).fill('');
  levels[chartLevel] = data.difficulty;

  return {
    acc: {
      dx: data.acc,
      classic: data.acc
    },
    dxScore: 0,
    comboState: data.comboState,
    userAgent: data.userAgent,
    chartLevel,
    hash: '',
    chartInfo: {
      id: data.chartId,
      title: data.title,
      artist: data.artist,
      designer: data.designer,
      description: '',
      levels: levels,
      uploader: data.uploader,
      timestamp: data.timestamp || '',
      hash: '',
      tags: [],
      publicTags: []
    },
    timestamp: data.timestamp || ''
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * 最近游玩记录组件
 * 显示指定用户最近游玩的谱面、成绩与活跃度折线图
 */
export default function RecentPlayedWidget({ username, onDataLoaded, gridClassName }: RecentPlayedWidgetProps) {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);

  const { data, error, isLoading } = useSWR<RecentPlayedData[]>(
    endpoints.account.recent(username),
    fetchRecent,
    {
      onSuccess: (data) => {
        onDataLoaded?.(data.length > 0);
      },
    }
  );

  const sortedData = useMemo(() => {
    if (!data) return [];
    return [...data].sort((a, b) => {
      const timeA = parseRecentTime(a.timestamp)?.getTime() ?? 0;
      const timeB = parseRecentTime(b.timestamp)?.getTime() ?? 0;
      return timeB - timeA;
    });
  }, [data]);

  const { visible, replaysOnly, mixed, toggleReplays, pagination } = useScoreList('recent', sortedData, list);

  // ── Loading / Error / Empty ──────────────────────────────────────────────

  if (error) {
    return (
      <EmptyState>{t("user/RecentPlayedWidget.ServerError")}</EmptyState>
    );
  }

  if (isLoading) {
    return (
      <SectionLoading />
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState>{t("user/RecentPlayedWidget.NoRecentRecords")}</EmptyState>;
  }

  // ── Score cards ──────────────────────────────────────────────────────────

  // 活跃度图始终统计全部游玩。先筛选再分页，只为当前页挂载成绩卡和请求排名。
  const scoreCards = visible.map((recentData, index) => {
    const score = convertToScore(recentData);

    return (
      <m.div
        key={recentData.id || `${recentData.chartId}-${recentData.timestamp || index}`}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="min-w-0"
      >
        <ScoreCard
          score={score}
          recentPlay={recentData}
          showComboEffects={true}
          showRank={true}
          rankUsername={username}
        />
      </m.div>
    );
  });

  return (
    <>
      <RecentActivityChart records={sortedData} />
      <div ref={list} className="scroll-mt-20">
        {(replaysOnly || mixed) && (
          <div className="-mt-2 mb-3 flex justify-end">
            <ReplayFilter checked={replaysOnly} onChange={toggleReplays} />
          </div>
        )}
        {visible.length ? (
          <div className={gridClassName ?? SONG_GRID_CLASS}>{scoreCards}</div>
        ) : (
          <EmptyState>{t('score/ScorePage.NoReplays')}</EmptyState>
        )}
        <ScorePager {...pagination} />
      </div>
    </>
  );
}
