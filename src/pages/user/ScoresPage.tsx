import { useTranslation } from 'react-i18next';
import SectionLoading from '@/components/ui/SectionLoading';
import { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { apiFetcher } from '@/utils/apiClient';
import { endpoints } from '@/config/api';
import { ScoreCard } from '@/components/score/ScoreCard';
import PageLayout from '@/components/layout/PageLayout';
import SortMenu from '@/components/ui/SortMenu';
import { ScorePager } from '@/components/score/ScoreListControls';
import { SONG_GRID_CLASS } from '@/components/song/songGrid';
import type { Score } from '@/types';
import { ComboState } from '@/types';

const sortOptions = ['timestamp', 'dxAcc', 'classicAcc', 'dxScore', 'comboState'] as const;
type SortOption = (typeof sortOptions)[number];

// 24 能被 1/2/3/4 列整除，每页最后一行不会缺卡
const ITEMS_PER_PAGE = 24;

// ---- ComboState 筛选相关 ----

type ComboStateFilter = 'apPlus' | 'ap' | 'fcPlus' | 'fc' | 'notFc';

const COMBO_FILTER_STORAGE_KEY = 'majdata_scores_combo_filter';

const ALL_COMBO_FILTERS: ComboStateFilter[] = ['apPlus', 'ap', 'fcPlus', 'fc', 'notFc'];

const COMBO_FILTER_LABELS: Record<ComboStateFilter, string> = {
  apPlus: 'AP+',
  ap: 'AP',
  fcPlus: 'FC+',
  fc: 'FC',
  notFc: 'Not FC',
};

/** 筛选芯片激活态颜色，参照 ScoreCard 的 comboBadgeClass */
const COMBO_FILTER_COLORS: Record<ComboStateFilter, string> = {
  apPlus: 'bg-gradient-to-r from-amber-400 to-yellow-300 text-black shadow-[0_0_10px_rgb(251_191_36/0.35)]',
  ap: 'bg-gradient-to-r from-amber-400/80 to-yellow-300/80 text-black shadow-[0_0_8px_rgb(251_191_36/0.25)]',
  fcPlus: 'bg-gradient-to-r from-blue-500 to-sky-300 text-white shadow-[0_0_10px_rgb(56_189_248/0.35)]',
  fc: 'bg-gradient-to-r from-blue-500/80 to-sky-300/80 text-white shadow-[0_0_8px_rgb(56_189_248/0.25)]',
  notFc: 'bg-slate-600 text-white shadow-lg',
};

const loadComboFilter = (): ComboStateFilter[] => {
  try {
    const stored = localStorage.getItem(COMBO_FILTER_STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch { return [...ALL_COMBO_FILTERS]; }
  return [...ALL_COMBO_FILTERS];
};

const saveComboFilter = (filters: ComboStateFilter[]) => {
  localStorage.setItem(COMBO_FILTER_STORAGE_KEY, JSON.stringify(filters));
};

/** 将 comboState 数值映射到筛选分组 */
const toFilterKey = (comboState: number): ComboStateFilter | null => {
  if (comboState === ComboState.APPlus) return 'apPlus';
  if (comboState === ComboState.AP) return 'ap';
  if (comboState === ComboState.FCPlus) return 'fcPlus';
  if (comboState === ComboState.FC) return 'fc';
  if (comboState === ComboState.None) return 'notFc';
  return null;
};

/**
 * 个人成绩页面组件
 */
export default function UserScoresPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  // 路由切换完成前仍可翻页。连续操作沿用最近一次选择，避免旧渲染覆盖新排序。
  const latestParams = useRef(params);
  useLayoutEffect(() => { latestParams.current = params; }, [params]);
  const sortBy = sortOptions.find(option => option === params.get('sort')) ?? 'timestamp';
  const requestedPage = Number(params.get('page'));
  const [comboFilter, setComboFilter] = useState<ComboStateFilter[]>(loadComboFilter);

  const { data, error, isLoading } = useSWR<Score[]>(
    endpoints.account.scores,
    apiFetcher
  );

  // 按 Combo 状态筛选后的数据
  const filteredData = useMemo(() => {
    if (!data) return [];
    return data.filter((score) => {
      const state = typeof score.comboState === 'number' ? score.comboState : Number(score.comboState);
      const key = toFilterKey(state);
      return key !== null && comboFilter.includes(key);
    });
  }, [data, comboFilter]);

  // 排序后的数据
  const sortedData = useMemo(() => {
    if (!filteredData.length) return [];

    const sorted = [...filteredData];

    switch (sortBy) {
      case 'timestamp':
        return sorted.sort((a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      case 'dxAcc':
        return sorted.sort((a, b) => b.acc.dx - a.acc.dx);
      case 'classicAcc':
        return sorted.sort((a, b) => b.acc.classic - a.acc.classic);
      case 'dxScore':
        return sorted.sort((a, b) => b.dxScore - a.dxScore);
      case 'comboState':
        return sorted.sort((a, b) => {
          const stateA = typeof a.comboState === 'number' ? a.comboState : 0;
          const stateB = typeof b.comboState === 'number' ? b.comboState : 0;
          return stateB - stateA;
        });
      default:
        return sorted;
    }
  }, [filteredData, sortBy]);

  // 统计：筛选后数据的各项合计
  const totalDxAcc = useMemo(() => {
    if (!filteredData.length) return 0;
    return filteredData.reduce((sum, score) => sum + score.acc.dx, 0);
  }, [filteredData]);

  const totalClassicAcc = useMemo(() => {
    if (!filteredData.length) return 0;
    return filteredData.reduce((sum, score) => sum + score.acc.classic, 0);
  }, [filteredData]);

  const totalDxScoreSum = useMemo(() => {
    if (!filteredData.length) return 0;
    return filteredData.reduce((sum, score) => sum + score.dxScore, 0);
  }, [filteredData]);

  // 分页数据
  const totalPages = Math.ceil(sortedData.length / ITEMS_PER_PAGE);
  const currentPage = Number.isInteger(requestedPage) && requestedPage > 0
    ? Math.min(requestedPage, totalPages || 1) : 1;

  // 翻页时滚动到顶部
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    return sortedData.slice(startIndex, endIndex);
  }, [sortedData, currentPage]);

  // 进入历史后返回仍停留在原来的排序和页码，不为每次翻页新增浏览器历史。
  function select(page: number, sort?: SortOption) {
    const next = new URLSearchParams(latestParams.current);
    if (sort === 'timestamp') next.delete('sort');
    else if (sort) next.set('sort', sort);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    latestParams.current = next;
    setParams(next, { replace: true });
  }

  // 切换筛选条件时重置到第一页，并持久化到 localStorage
  const handleFilterToggle = (filter: ComboStateFilter) => {
    setComboFilter((prev) => {
      const next = prev.includes(filter)
        ? prev.filter((f) => f !== filter)
        : [...prev, filter];
      saveComboFilter(next);
      return next;
    });
    select(1);
  };

  const sortLabels: Record<SortOption, string> = {
    timestamp: t("user/scores/ScoresPage.SortByTime"),
    dxAcc: t("user/scores/ScoresPage.SortByDxAcc"),
    classicAcc: t("user/scores/ScoresPage.SortByClassicAcc"),
    dxScore: t("user/scores/ScoresPage.SortByDxScore"),
    comboState: t("user/scores/ScoresPage.SortByCombo"),
  };

  const header = (
    <header className="mb-5 sm:mb-6">
      <h1 className="m-0 font-semibold text-white! text-2xl! sm:text-3xl! text-left! tracking-tight">
        {t("user/scores/ScoresPage.PersonalScores")}
      </h1>
      {data && data.length > 0 && (
        <p className="m-0 mt-1.5 text-white/55! text-sm">{t("user/scores/ScoresPage.TotalCount", { count: data.length })}</p>
      )}
    </header>
  );

  if (error || isLoading || !data || data.length === 0) {
    return (
      <PageLayout>
        <div className="mx-auto py-5 sm:py-8 w-full max-w-320 min-w-0">
          {header}
          {isLoading ? (
            <SectionLoading className="py-24" />
          ) : (
            <p className="m-0 py-24 text-white/45! text-base text-center">
              {error ? t("user/scores/ScoresPage.ServerError") : t("user/scores/ScoresPage.NoScores")}
            </p>
          )}
        </div>
      </PageLayout>
    );
  }

  const stats = [
    { label: t("user/scores/ScoresPage.TotalDxAcc"), value: totalDxAcc.toFixed(4), color: 'text-purple-300' },
    { label: t("user/scores/ScoresPage.TotalClassicAcc"), value: totalClassicAcc.toFixed(4), color: 'text-emerald-300' },
    { label: t("user/scores/ScoresPage.TotalDxScore"), value: totalDxScoreSum.toFixed(0), color: 'text-amber-300' },
    { label: t("user/scores/ScoresPage.FilteredCount"), value: String(filteredData.length), color: 'text-white' },
  ];

  return (
    <PageLayout>
      <div className="mx-auto py-5 sm:py-8 w-full max-w-320 min-w-0">
        {header}

        {/* 统计：基于筛选后的成绩 */}
        <div className="gap-3 grid grid-cols-2 lg:grid-cols-4 mb-5">
          {stats.map(({ label, value, color }) => (
            <div key={label} className="bg-white/[0.03] px-4 py-3 border border-white/10 rounded-2xl min-w-0">
              <div className="text-white/50 text-xs">{label}</div>
              <div className={`mt-1 font-semibold text-xl sm:text-2xl tabular-nums truncate ${color}`}>{value}</div>
            </div>
          ))}
        </div>

        {/* 工具栏：左边 Combo 筛选（可多选），右边排序 */}
        <div className="z-30 relative flex flex-wrap justify-between items-center gap-3 mb-5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("user/scores/ScoresPage.FilterByCombo")}>
            <span className="mr-1 text-white/50 text-sm">{t("user/scores/ScoresPage.FilterByCombo")}</span>
            {ALL_COMBO_FILTERS.map((filter) => {
              const isActive = comboFilter.includes(filter);
              return (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => handleFilterToggle(filter)}
                  className={`px-3 rounded-full h-8 text-xs font-semibold border transition-colors cursor-pointer ${isActive
                    ? COMBO_FILTER_COLORS[filter] + ' border-transparent bg-origin-border'
                    : 'bg-white/[0.03] border-white/10 text-white/45 hover:text-white/75 hover:border-white/20'
                    }`}
                >
                  {filter === 'notFc' ? t("user/scores/ScoresPage.NotFc") : COMBO_FILTER_LABELS[filter]}
                </button>
              );
            })}
          </div>
          <SortMenu
            label={t("user/scores/ScoresPage.SortBy")}
            options={sortOptions.map((option) => sortLabels[option])}
            value={sortOptions.indexOf(sortBy)}
            onChange={(index) => select(1, sortOptions[index])}
          />
        </div>

        {/* 成绩卡片列表 / 无筛选结果提示 */}
        {filteredData.length === 0 ? (
          <div className="py-16 text-center">
            <p className="m-0 text-white/50! text-base">{t("user/scores/ScoresPage.NoFilterResults")}</p>
            <p className="m-0 mt-2 text-white/35! text-sm">{t("user/scores/ScoresPage.NoFilterResultsHint")}</p>
          </div>
        ) : (
          <>
            <div className={SONG_GRID_CLASS}>
              {paginatedData.map((score) => (
                <ScoreCard
                  key={score.id || score.levelHash || `${score.hash}-${score.timestamp}`}
                  score={score}
                  showComboEffects={true}
                  showRank={true}
                />
              ))}
            </div>

            <ScorePager page={currentPage - 1} totalPages={totalPages} onPageChange={(next) => select(next + 1)} />
          </>
        )}
      </div>
    </PageLayout>
  );
}
