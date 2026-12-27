import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuRotateCw } from 'react-icons/lu';
import { ReplayRequestError } from '@majdata/majview/replay';
import SectionLoading from '@/components/ui/SectionLoading';
import SortMenu from '@/components/ui/SortMenu';
import type { MajViewProps, ReplayResult } from '@majdata/majview';
import type { TranslationKey } from '@/i18n';

// 历史和无回放的成绩不需要加载 PixiJS。
const MajView = lazy(() => import('@/components/song/MajView'));
const SAMPLING = ['input', 59.94, 60, 90, 120, 144, 165, 240] as const;
type Sampling = 'auto' | typeof SAMPLING[number];

type ScoreReplayProps = Pick<MajViewProps, 'level' | 'cover' | 'onCoverError' | 'trackUrl' | 'videoUrl' | 'artist' | 'title'> & {
  playRecordId: string;
  chartUrl: string;
  replayTapCounts?: MajViewProps['replayTapCounts'];
  onResult: (result: ReplayResult | undefined) => void;
};

export default function ScoreReplay({ replayTapCounts, onResult, ...props }: ScoreReplayProps) {
  const { t } = useTranslation();
  const [sampling, setSampling] = useState<Sampling>('auto');
  const [error, setError] = useState<TranslationKey>();
  const options: readonly Sampling[] = replayTapCounts ? ['auto', ...SAMPLING] : SAMPLING;
  const selected = sampling === 'auto' && !replayTapCounts ? 'input' : sampling;
  const labels = options.map(mode => mode === 'auto' ? t('score/ScorePage.AutoCalibrate')
    : mode === 'input' ? t('score/ScorePage.ByEvent') : mode + ' Hz');

  function replayFailed(cause: Error) {
    onResult(undefined);
    if (cause instanceof ReplayRequestError && cause.status === 404) setError('score/ScorePage.ReplayMissing');
    else if (cause instanceof TypeError) setError('song/MajView.ReplayFailed');
    else setError('score/ScorePage.ReplayInvalid');
  }

  return (
    <section aria-label={t('score/ScorePage.Replay')} className="min-w-0">
      <div className="score-stage">
        {error ? (
          <div className="flex flex-col gap-4 items-center" role="alert">
            {t(error)}
            <button type="button" className="score-action" onClick={() => setError(undefined)}>
              <LuRotateCw aria-hidden="true" />{t('score/ScorePage.Retry')}
            </button>
          </div>
        ) : (
          <Suspense fallback={<SectionLoading />}>
            <MajView
              {...props}
              replayFrameRate={typeof selected === 'number' ? selected : undefined}
              replayTapCounts={selected === 'auto' ? replayTapCounts : undefined}
              onReplayResult={onResult}
              onReplayError={replayFailed}
              onTextError={message => { if (message) setError('song/MajView.LoadFailed'); }}
              gestures shortcuts
            />
          </Suspense>
        )}
      </div>
      {!error && (
        <div className="flex items-center justify-between flex-wrap gap-x-3 gap-y-1 mt-2 text-xs text-white/65">
          <div className="inline-flex items-center gap-2.5">
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-sky-400" />{t('score/ScorePage.Touch')}</span>
            <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-300" />{t('score/ScorePage.Button')}</span>
          </div>
          <div className="inline-flex items-center gap-1">
            {t('score/ScorePage.Sampling')}
            <SortMenu
              compact icon={null} placement="up" label={t('score/ScorePage.Sampling')}
              options={labels}
              value={options.indexOf(selected)} onChange={index => setSampling(options[index])}
            />
          </div>
        </div>
      )}
    </section>
  );
}
