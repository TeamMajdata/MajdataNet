import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCircleDot, LuGrid2X2, LuRotateCw } from 'react-icons/lu';
import { ReplayRequestError } from '@majdata/majview/replay';
import SectionLoading from '@/components/ui/SectionLoading';
import type { MajViewProps, ReplayResult } from '@majdata/majview';
import { getLocale, type TranslationKey } from '@/i18n';

// 历史和无回放的成绩不需要加载 PixiJS。
const MajView = lazy(() => import('@/components/song/MajView'));

type ScoreReplayProps = Pick<MajViewProps, 'level' | 'cover' | 'onCoverError' | 'trackUrl' | 'videoUrl' | 'artist' | 'title'> & {
  playRecordId: string;
  chartUrl: string;
  result?: Pick<ReplayResult, 'frames' | 'inputs' | 'inputTimestampJudge'>;
  onResult: (result: ReplayResult | undefined) => void;
};

export default function ScoreReplay({ result, onResult, ...props }: ScoreReplayProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<TranslationKey>();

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
              onReplayResult={onResult}
              onReplayError={replayFailed}
              onTextError={message => {
                if (!message) return;
                onResult(undefined);
                setError('song/MajView.LoadFailed');
              }}
              gestures shortcuts
            />
          </Suspense>
        )}
      </div>
      {!error && (
        <div className="score-replay-bar">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5"><LuGrid2X2 aria-hidden="true" className="size-3.5" />{t('score/ScorePage.Touch')}</span>
            <span className="flex items-center gap-1.5"><LuCircleDot aria-hidden="true" className="size-3.5 text-amber-300" />{t('score/ScorePage.Button')}</span>
          </div>
          {result && (
            <dl className="score-replay-meta">
              <div><dt>{t('score/ScorePage.ReplayFrames')}</dt><dd>{result.frames.toLocaleString(getLocale())}</dd></div>
              <div><dt>{t('score/ScorePage.ReplayInputs')}</dt><dd>{result.inputs.toLocaleString(getLocale())}</dd></div>
              <div>
                <dt>{t('score/ScorePage.Timing')}</dt>
                <dd>{result.inputTimestampJudge ? t('score/ScorePage.TimingPress') : t('score/ScorePage.TimingFrame')}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </section>
  );
}
