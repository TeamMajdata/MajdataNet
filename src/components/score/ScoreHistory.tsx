import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowUp, LuChevronRight, LuPlay, LuRotateCw } from 'react-icons/lu';
import { Link } from 'react-router-dom';
import EmptyState from '@/components/ui/EmptyState';
import { ReplayFilter, ScorePager } from './ScoreListControls';
import { useScoreList } from '@/hooks/useScoreList';
import { CARD_SURFACE_CLASS } from '@/components/ui/surface';
import { useScoreDetails } from '@/hooks/useScoreDetails';
import { getLocale } from '@/i18n';
import { ScoreModificationType, type BestScoreDetails, type ScoreModification } from '@/types/score';
import { getComboState } from '@/utils/comboUtils';

const ROW = 'items-center gap-3 px-3.5 sm:px-5 md:grid-cols-[10.25rem_minmax(0,1fr)_7.5rem]';
const METRICS = 'grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-[1.25fr_1.3fr_1fr_0.85fr] sm:text-center';
const COLUMNS = [
  { flag: ScoreModificationType.DXAccuracy, label: 'score/ScorePage.DxAccuracy' },
  { flag: ScoreModificationType.ClassicAccuracy, label: 'score/ScorePage.ClassicAccuracy' },
  { flag: ScoreModificationType.DXScore, label: 'score/ScorePage.DxScore' },
  { flag: ScoreModificationType.ComboState, label: 'score/ScorePage.Combo' },
] as const;

function HistoryRow({ score, change }: { score: BestScoreDetails; change: ScoreModification }) {
  const { t } = useTranslation();
  const { data, isLoading, isValidating, mutate } = useScoreDetails(change.play_record_id);

  if (isLoading && !data) {
    return (
      <li aria-busy="true" className={`grid grid-cols-[1fr_auto] py-3.5 ${ROW}`}>
        <span className="bg-white/10 rounded-md w-24 h-9 animate-pulse" />
        <span className="col-span-2 md:col-span-1 order-last md:order-none bg-white/[0.06] rounded-md h-24 sm:h-10 md:h-6 animate-pulse" />
        <span className="justify-self-end bg-white/10 rounded-lg w-20 h-9 animate-pulse" />
      </li>
    );
  }

  // 同一难度可能来自另一张谱面，应匹配玩家和难度哈希，不用 chartId 判断。
  if (!data || data.modifications || data.playerId !== score.playerId || data.levelHash !== score.levelHash) {
    return (
      <li className="flex items-center justify-between gap-3 px-3.5 sm:px-5 py-3.5">
        <span role="status" className="text-sm text-white/60">{t('score/ScorePage.PlayUnavailable')}</span>
        <button type="button" disabled={isValidating} onClick={() => void mutate()}
          className="flex items-center gap-1.5 shrink-0 rounded-lg h-9 px-3 bg-white/5 hover:bg-white/10 text-sm text-white/85 cursor-pointer">
          <LuRotateCw aria-hidden="true" className="size-3.5" />{t('score/ScorePage.Retry')}
        </button>
      </li>
    );
  }

  const initial = (change.type & ScoreModificationType.Initial) !== 0;
  const replay = change.hasRecord && data.hasRecord;
  const date = new Date(data.timestamp);
  const values = {
    [ScoreModificationType.DXAccuracy]: `${data.acc.dx.toFixed(4)}%`,
    [ScoreModificationType.ClassicAccuracy]: `${data.acc.classic.toFixed(4)}%`,
    [ScoreModificationType.DXScore]: data.dxScore,
    [ScoreModificationType.ComboState]: getComboState(data.comboState) || t('score/ScorePage.NoCombo'),
  };
  const action = replay ? t('score/ScorePage.Replay') : t('score/ScorePage.Details');

  return (
    <li className={`grid grid-cols-[minmax(0,1fr)_auto] py-3.5 hover:bg-white/[0.035] transition-colors tabular-nums ${ROW}`}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <time id={`play-time-${data.id}`} dateTime={data.timestamp} className="flex flex-wrap md:flex-col gap-x-2 text-sm text-white/85">
          <span>{date.toLocaleDateString(getLocale(), { year: 'numeric', month: '2-digit', day: '2-digit' })}</span>
          <span className="text-white/55 text-xs leading-5">{date.toLocaleTimeString(getLocale(), { hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
        </time>
        {initial && (
          <span className="rounded-md bg-amber-400/10 text-amber-200 px-1.5 py-0.5 text-xs">{t('score/ScorePage.Initial')}</span>
        )}
      </div>
      <dl className={`col-span-2 md:col-span-1 order-last md:order-none ${METRICS}`}>
        {COLUMNS.map(({ flag, label }) => {
          const changed = (change.type & flag) !== 0;
          return (
            <div key={flag}>
              <dt className="md:sr-only mb-0.5 sm:pr-4 text-xs text-white/55">{t(label)}</dt>
              <dd className={`relative inline-flex items-center pr-4 text-sm [overflow-wrap:anywhere] ${changed ? 'text-sky-300 font-semibold' : 'text-white/75'}`}>
                {values[flag]}
                {changed && !initial && (
                  <LuArrowUp role="img" aria-label={t('score/ScorePage.Improved')} className="size-3.5 absolute right-0" strokeWidth={2.5} />
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <Link to={`/score?id=${change.play_record_id}`} state={{ fromHistory: score.id }}
        aria-label={action} aria-describedby={`play-time-${data.id}`} title={action}
        className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 md:px-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${replay
          ? 'bg-blue-400/10 border-blue-400/25 text-blue-200 hover:bg-blue-400/20'
          : 'bg-white/[0.025] border-white/10 text-white/70 hover:bg-white/10 hover:text-white'}`}>
        {replay && <LuPlay aria-hidden="true" className="size-3 fill-current" />}
        <span className="md:hidden">{replay ? t('score/ScorePage.ReplayShort') : t('score/ScorePage.DetailsShort')}</span>
        <span className="hidden md:inline">{action}</span>
        {!replay && <LuChevronRight aria-hidden="true" className="size-3.5" />}
      </Link>
    </li>
  );
}

export default function ScoreHistory({ score }: { score: BestScoreDetails }) {
  const { t } = useTranslation();
  const section = useRef<HTMLElement>(null);
  const { visible, count, replaysOnly, toggleReplays, pagination } = useScoreList('history', score.modifications, section);

  return (
    <section ref={section} aria-labelledby="score-history-title" className="score-history scroll-mt-20">
      <div className="score-history-heading mb-3 flex items-center flex-wrap gap-x-2 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 id="score-history-title" className="m-0 font-semibold text-base! text-left!">{t('score/ScorePage.HistoryRecords')}</h2>
          <span className="rounded-md bg-white/[0.08] px-1.5 text-white/70 text-xs leading-5 tabular-nums">
            {count}{replaysOnly && ` / ${score.modifications.length}`}
          </span>
        </div>
        {score.modifications.length > 0 && (
          <div className="flex flex-1 min-w-max items-center gap-3 whitespace-nowrap">
            {count > 0 && (
              <span className="inline-flex items-center text-sky-300 text-xs gap-0.5 sm:ml-2">
                <LuArrowUp aria-hidden="true" className="size-3.5" strokeWidth={2.5} />{t('score/ScorePage.Improved')}
              </span>
            )}
            <ReplayFilter checked={replaysOnly} onChange={toggleReplays} />
          </div>
        )}
      </div>
      {visible.length ? (
        <div className={`${CARD_SURFACE_CLASS} border border-white/10 bg-slate-900/65 overflow-hidden`}>
          <div aria-hidden="true" className={`score-history-columns hidden md:grid py-3 bg-white/[0.035] border-b border-white/[0.07] text-xs text-white/60 ${ROW}`}>
            <span>{t('score/ScorePage.PlayedAt')}</span>
            <div className={METRICS}>
              {COLUMNS.map(({ label }) => <span key={label} className="-translate-x-2">{t(label)}</span>)}
            </div>
          </div>
          <ol className="list-none divide-y divide-white/[0.08]">
            {visible.map(change => <HistoryRow key={change.play_record_id} score={score} change={change} />)}
          </ol>
        </div>
      ) : (
        <EmptyState>{score.modifications.length ? t('score/ScorePage.NoReplays') : t('score/ScorePage.HistoryEmpty')}</EmptyState>
      )}
      <ScorePager {...pagination} />
    </section>
  );
}
