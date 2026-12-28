import { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuArrowUpRight, LuCircleCheck, LuClock3, LuInfo, LuLink, LuMusic2, LuRotateCw, LuSmartphone } from 'react-icons/lu';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useSWR from 'swr';
import type { ReplayResult } from '@majdata/majview';
import { defaultCover } from '@majdata/majview/skin';
import PageLayout from '@/components/layout/PageLayout';
import ScoreHistory from '@/components/score/ScoreHistory';
import ScoreReplay from '@/components/score/ScoreReplay';
import { LEVEL_BG_CLASS } from '@/components/score/levelColors';
import SectionLoading from '@/components/ui/SectionLoading';
import UserAvatar from '@/components/user/UserAvatar';
import { endpoints } from '@/config/api';
import { useChartMediaUrl } from '@/hooks/useChartMediaUrl';
import { useScoreDetails } from '@/hooks/useScoreDetails';
import { getLocale } from '@/i18n';
import type { OnlineChartInfo, ScoreData, ScoreDetails } from '@/types';
import { ApiError, apiFetcher } from '@/utils/apiClient';
import { getComboState } from '@/utils/comboUtils';
import { getLevelName } from '@/utils/levelUtils';
import { resolveScoreChart } from '@/utils/scoreChart';
import { isScoreId } from '@/utils/scoreLookup';
import { getMobileScorePlatform } from '@/utils/scorePlatform';
import '@/styles/components/score-detail.css';

const lookupOptions = { revalidateOnFocus: false, shouldRetryOnError: false };

/** 成绩详情只带玩家 ID。分享链接也能独立显示公开头像和昵称。 */
function Player({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, isLoading } = useSWR<ScoreData>(endpoints.maiscore.userScoreSum(id), apiFetcher, lookupOptions);
  const username = data?.player?.username || data?.username;
  if (isLoading) return <span aria-busy="true" className="block w-24 h-6 bg-white/10 rounded-lg animate-pulse" />;
  if (!username) return <span className="text-white/60 text-sm">{t('score/ScorePage.UnknownPlayer')}</span>;

  return (
    <Link to={'/space?id=' + encodeURIComponent(username)} className="inline-flex items-center gap-2 min-w-0 max-w-full hover:underline underline-offset-4">
      <UserAvatar username={username} avatarId={data?.player?.avatarId} alt="" className="rounded-full size-7 shrink-0 object-cover ring-1 ring-white/20" />
      <span className="truncate font-medium">{data?.player?.nickname || username}</span>
    </Link>
  );
}

function ScoreMetrics({ score }: { score: ScoreDetails }) {
  const { t } = useTranslation();
  const combo = getComboState(score.comboState);
  return (
    <dl className="score-metrics">
      <div>
        <dt>{t('score/ScorePage.DxAccuracy')}</dt>
        <dd className="text-sky-200">{score.acc.dx.toFixed(4)}<span>%</span></dd>
      </div>
      <div>
        <dt>{t('score/ScorePage.ClassicAccuracy')}</dt>
        <dd>{score.acc.classic.toFixed(4)}<span>%</span></dd>
      </div>
      <div>
        <dt>{t('score/ScorePage.DxScore')}</dt>
        <dd>{score.dxScore}</dd>
      </div>
      <div>
        <dt>{t('score/ScorePage.Combo')}</dt>
        <dd className={combo.startsWith('AP') ? 'text-amber-300' : combo ? 'text-sky-300' : 'text-white/65'}>
          {combo || t('score/ScorePage.NoCombo')}
        </dd>
      </div>
    </dl>
  );
}

/** 按上传的完整精度比较。若四位小数会掩盖差异，同时展开两个原值。 */
function accuracyDifference(label: string, original: number, computed: number) {
  if (original === computed) return null;
  const showFull = original.toFixed(4) === computed.toFixed(4);
  const percent = (value: number) => (showFull ? String(value) : value.toFixed(4)) + '%';
  return { label, original: percent(original), computed: percent(computed) };
}

function ReplayComparison({ score, result }: { score: ScoreDetails; result?: ReplayResult }) {
  const { t } = useTranslation();
  if (!result) return <p className="score-note"><LuInfo aria-hidden="true" />{t('score/ScorePage.ReplayHint')}</p>;
  const combo = (value: number) => getComboState(value) || t('score/ScorePage.NoCombo');
  const differences = [
    accuracyDifference('DX', score.acc.dx, result.dx),
    accuracyDifference('Classic', score.acc.classic, result.classic),
    score.dxScore === result.dxScore ? null : {
      label: t('score/ScorePage.DxScore'), original: score.dxScore, computed: result.dxScore,
    },
    score.comboState === result.comboState ? null : {
      label: t('score/ScorePage.Combo'), original: combo(score.comboState), computed: combo(result.comboState),
    },
  ].filter(row => row !== null);
  const matches = differences.length === 0;
  return (
    <div role="status">
      <div className="score-note">
        {matches ? <LuCircleCheck className="text-emerald-300" aria-hidden="true" /> : <LuInfo aria-hidden="true" />}
        <p className={matches ? 'font-medium text-emerald-200' : 'font-medium text-white/90'}>
          {matches ? t('score/ScorePage.ReplayMatched') : t('score/ScorePage.ReplayDiff')}
        </p>
      </div>
      {!matches && (
        <table className="score-replay-diff" aria-label={t('score/ScorePage.ReplayDiff')}>
          {differences.map(({ label, original, computed }) => (
            <tbody key={label}>
              <tr>
                <th scope="rowgroup" rowSpan={2}>{label}</th>
                <th scope="row">{t('score/ScorePage.ReplayOriginal')}</th>
                <td>{original}</td>
              </tr>
              <tr>
                <th scope="row">{t('score/ScorePage.ReplayComputed')}</th>
                <td>{computed}</td>
              </tr>
            </tbody>
          ))}
        </table>
      )}
    </div>
  );
}

const noteKinds = ['tap', 'hold', 'slide', 'touch', 'break'] as const;

function ReplayBreakdown({ result }: { result: ReplayResult }) {
  const { t } = useTranslation();
  const rows = noteKinds.map(kind => result.byType[kind]);
  const total = (key: keyof typeof rows[number]) => rows.reduce((sum, counts) => sum + counts[key], 0);
  return (
    <details className="score-replay-breakdown">
      <summary>{t('score/ScorePage.ReplayBreakdown')}</summary>
      <table aria-label={t('score/ScorePage.ReplayBreakdown')}>
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col" title="Critical Perfect">CP</th>
            <th scope="col" title="Perfect">P</th>
            <th scope="col" title="Great">GR</th>
            <th scope="col" title="Good">GD</th>
            <th scope="col" title="Miss">MS</th>
            <th scope="col" title={t('score/ScorePage.DxScore')}>DX</th>
          </tr>
        </thead>
        <tbody>
          {noteKinds.map(kind => {
            const row = result.byType[kind];
            return (
              <tr key={kind}>
                <th scope="row">{kind[0].toUpperCase() + kind.slice(1)}</th>
                <td>{row.critical}</td><td>{row.perfect}</td><td>{row.great}</td>
                <td>{row.good}</td><td>{row.miss}</td><td>{row.dxScore}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>{total('critical')} × 3 + {total('perfect')} × 2 + {total('great')} = <strong>{result.dxScore}</strong></p>
    </details>
  );
}

function BackButton() {
  const { t } = useTranslation();
  const { state } = useLocation();
  const navigate = useNavigate();
  if (!state?.fromScoreList && !state?.fromHistory) return null;
  const label = state.fromHistory ? t('score/ScorePage.BackToHistory') : t('score/ScorePage.Back');
  return (
    <button type="button" className="score-action score-back" title={label} aria-label={label} onClick={() => navigate(-1)}>
      <LuArrowLeft aria-hidden="true" />
    </button>
  );
}

function ScoreContent({ score }: { score: ScoreDetails }) {
  const { t } = useTranslation();
  const { data, isLoading, error, mutate } = useSWR<OnlineChartInfo>(
    endpoints.maichart.chartInfo(score.chartId), apiFetcher, lookupOptions,
  );
  const [result, setResult] = useState<ReplayResult>();
  const { chart, level, matched, songPath, title, cover, replay } = resolveScoreChart(score, data);
  const { src, onError } = useChartMediaUrl(cover);
  const coverSrc = src ?? defaultCover();
  const pageName = score.modifications ? t('score/ScorePage.History')
    : score.hasRecord ? t('score/ScorePage.ReplayTitle') : t('score/ScorePage.Details');
  const platform = score.modifications ? null : getMobileScorePlatform(score.userAgent);
  const deleted = error instanceof ApiError && error.status === 404;
  const chartMessage = deleted ? t('score/ScorePage.ChartUnavailable') : t('score/ScorePage.ChartLoadFailed');

  return (
    <>
      <Helmet><title>{[pageName, title, 'Majdata.Net'].filter(Boolean).join(' · ')}</title></Helmet>
      <div className="score-heading">
        <BackButton />
        <h1>{pageName}</h1>
        <button
          type="button" className="score-action"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              toast.success(t('song/SongPage.ClipboardSuccess'));
            } catch {
              toast.error(t('song/SongPage.CopyFailed'));
            }
          }}
        >
          <LuLink aria-hidden="true" />{t('song/SongPage.Share')}
        </button>
      </div>

      <div className={replay ? 'score-playback' : undefined}>
        <div className="score-summary">
          {chart && <img className="score-art" src={coverSrc} crossOrigin="anonymous" alt="" />}
          <div className="score-identity">
            {chart ? (
              <Link to={songPath} title={title} className="score-song group">
                <img src={coverSrc} alt="" crossOrigin="anonymous" onError={onError} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="score-title truncate font-bold text-lg sm:text-2xl tracking-tight group-hover:underline underline-offset-4">{title}</span>
                    <LuArrowUpRight aria-hidden="true" className="shrink-0 size-4 text-white/60 group-hover:text-white" />
                  </div>
                  <div className="truncate text-white/65 text-sm">{chart.metadata.artist}</div>
                  {matched && (
                    <span className={`inline-flex mt-1.5 rounded-md px-2 py-0.5 text-xs font-bold ${LEVEL_BG_CLASS[level]}`}>
                      {getLevelName(level)} {chart.metadata.levels?.[level]}
                    </span>
                  )}
                </div>
              </Link>
            ) : isLoading ? (
              <div aria-busy="true" className="h-20 rounded-xl bg-white/5 animate-pulse" />
            ) : (
              <div className="flex flex-wrap items-center gap-3 text-sm text-white/75" role="status">
                <LuMusic2 aria-hidden="true" />{chartMessage}
                {!deleted && <button type="button" className="score-action" onClick={() => void mutate()}>
                  <LuRotateCw aria-hidden="true" />{t('score/ScorePage.Retry')}
                </button>}
              </div>
            )}
            <div className="score-player">
              <Player id={score.playerId} />
              <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-white/65 tabular-nums">
                <LuClock3 aria-hidden="true" className="size-3.5" />
                {score.modifications && t('score/ScorePage.LastPlayed')}
                <time dateTime={score.timestamp}>{new Date(score.timestamp).toLocaleString(getLocale(), {
                  year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23',
                  hour: '2-digit', minute: '2-digit', second: '2-digit',
                })}</time>
                {platform && <span className="inline-flex items-center gap-1"><LuSmartphone aria-hidden="true" />{platform}</span>}
              </div>
            </div>
          </div>
          {!replay && <ScoreMetrics score={score} />}
        </div>
        {replay && (
          <>
            <ScoreReplay {...replay} cover={coverSrc} onCoverError={onError} result={result} onResult={setResult} />
            <div className="score-play-stats">
              <ScoreMetrics score={score} />
              <ReplayComparison score={score} result={result} />
              {result && <ReplayBreakdown result={result} />}
            </div>
          </>
        )}
      </div>

      {score.modifications ? (
        <>
          <p className="score-note mt-3 mb-6">
            <LuInfo aria-hidden="true" />{t('score/ScorePage.BestHint')}
          </p>
          <ScoreHistory score={score} />
        </>
      ) : !replay && (!score.hasRecord || chart) ? (
        <p className="score-note mt-4" role="status">
          <LuInfo aria-hidden="true" />
          {!score.hasRecord ? t('score/ScorePage.NoRecord')
            : matched ? t('score/ScorePage.MissingMedia') : t('score/ScorePage.LevelMismatch')}
        </p>
      ) : null}
    </>
  );
}

export default function ScorePage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const id = params.get('id');
  const { data, isLoading, error, mutate } = useScoreDetails(id);
  const invalid = !isScoreId(id) || (error instanceof ApiError && error.status === 400);
  const missing = error instanceof ApiError && error.status === 404;

  // 历史与单次详情共用 pathname，站点的 ScrollToTopListener 不会处理这种切换。
  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  return (
    <PageLayout>
      <div
        className="score-page"
        onKeyDown={event => {
          // 保留聚焦按钮的原生空格操作，避免同时触发 MajView 的全局播放快捷键。
          if (event.code === 'Space' && event.target instanceof Element && event.target.closest('button')) {
            event.stopPropagation();
          }
        }}
      >
        {data ? <ScoreContent key={data.id} score={data} /> : isLoading ? <SectionLoading /> : (
          <div className="flex flex-col items-center gap-5 py-24">
            <BackButton />
            <h1 role="alert" className="text-xl!">
              {invalid ? t('score/ScorePage.InvalidId') : missing ? t('score/ScorePage.NoScore') : t('score/ScorePage.ScoreLoadFailed')}
            </h1>
            {!invalid && !missing && (
              <button type="button" className="score-action" onClick={() => void mutate()}>
                <LuRotateCw aria-hidden="true" />{t('score/ScorePage.Retry')}
              </button>
            )}
            <Link to="/" className="text-sm text-sky-300 hover:underline">{t('song/SongPage.BackToHome')}</Link>
          </div>
        )}
      </div>
    </PageLayout>
  );
}
