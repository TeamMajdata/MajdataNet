import { useMemo, type RefObject } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import type { RecentPlayedData, ScoreModification } from '@/types/score';
import { isScoreId } from '@/utils/scoreLookup';

const LISTS = {
  history: { size: 6, pageKey: 'page', filterKey: 'replays' },
  recent: { size: 9, pageKey: 'recentPage', filterKey: 'recentReplays' },
};

/** 先筛选再分页，返回时从网址恢复。个人空间的参数不与其他页签共用。 */
export function useScoreList<T extends ScoreModification | RecentPlayedData>(
  kind: keyof typeof LISTS,
  records: readonly T[],
  container: RefObject<HTMLElement | null>,
) {
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const { size, pageKey, filterKey } = LISTS[kind];
  const replaysOnly = params.get(filterKey) === '1';
  const replays = useMemo(() => records.filter(item =>
    item.hasRecord === true && isScoreId('play_record_id' in item ? item.play_record_id : item.id)
  ), [records]);
  const filtered = replaysOnly ? replays : records;
  const totalPages = Math.ceil(filtered.length / size);
  const requestedPage = Number(params.get(pageKey));
  const page = Number.isInteger(requestedPage) ? Math.max(0, Math.min(totalPages, requestedPage) - 1) : 0;

  // 最佳成绩按更新顺序追加，最近游玩已按时间倒序。只反转当前页，不更改 SWR 缓存。
  const start = page * size;
  const end = filtered.length - start;
  const visible = kind === 'history'
    ? filtered.slice(Math.max(0, end - size), end).reverse()
    : filtered.slice(start, start + size);

  function select(nextPage: number, onlyReplays = replaysOnly) {
    const next = new URLSearchParams(params);
    if (onlyReplays) next.set(filterKey, '1');
    else next.delete(filterKey);
    if (nextPage > 0) next.set(pageKey, String(nextPage + 1));
    else next.delete(pageKey);
    setParams(next, { replace: true, state, preventScrollReset: true });
    if (page !== nextPage) container.current?.scrollIntoView?.({ block: 'start' });
  }

  return {
    visible,
    count: filtered.length,
    mixed: replays.length > 0 && replays.length < records.length,
    replaysOnly,
    toggleReplays: () => select(0, !replaysOnly),
    pagination: { page, totalPages, onPageChange: select },
  };
}
