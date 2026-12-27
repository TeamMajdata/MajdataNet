import { lazy, Suspense, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuRotateCw } from 'react-icons/lu';
import { ReplayRequestError } from '@majdata/majview/replay';
import SectionLoading from '@/components/ui/SectionLoading';
import SortMenu from '@/components/ui/SortMenu';
import type { MajViewProps, ReplayResult } from '@majdata/majview';
import type { TranslationKey } from '@/i18n';

// 历史和无回放的成绩不需要加载 PixiJS。
const MajView = lazy(() => import('@/components/song/MajView'));
const FRAME_RATES = [undefined, 59.94, 60, 90, 120, 144, 165, 240];

type ScoreReplayProps = Pick<MajViewProps, 'level' | 'cover' | 'onCoverError' | 'trackUrl' | 'videoUrl' | 'artist' | 'title'> & {
  playRecordId: string;
  chartUrl: string;
  onResult: (result: ReplayResult | undefined) => void;
};

export default function ScoreReplay({ onResult, ...props }: ScoreReplayProps) {
  const { t } = useTranslation();
  const [sampling, setSampling] = useState(0);
  const [judgeOnPress, setJudgeOnPress] = useState(true);
  const [error, setError] = useState<TranslationKey>();
  const timingId = useId();
  const frameRate = FRAME_RATES[sampling];
  const labels = FRAME_RATES.map(rate => rate ? rate + ' Hz' : t('score/ScorePage.ByEvent'));

  function selectSampling(index: number) {
    setSampling(index);
    // 原局不记录此选项。仅按输入时使用默认值，下次手动选择帧率也从按下时刻开始。
    if (FRAME_RATES[index] === undefined) setJudgeOnPress(true);
  }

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
              replayFrameRate={frameRate}
              replayInputTimestampJudge={judgeOnPress}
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
              value={sampling} onChange={selectSampling}
            />
          </div>
          {frameRate !== undefined && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 w-full">
              <div className="flex flex-wrap items-center gap-2">
                <span id={timingId}>{t('score/ScorePage.Timing')}</span>
                <div
                  role="radiogroup" aria-labelledby={timingId} aria-describedby={timingId + '-hint'}
                  className="inline-flex rounded-lg bg-white/5 p-0.5"
                  onKeyUp={event => {
                    // 用方向键切换选项时，松开按键不应触发播放器的全局快进和快退。
                    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.stopPropagation();
                  }}
                >
                  {[true, false].map(onPress => (
                    <label key={String(onPress)} className="cursor-pointer">
                      <input type="radio" name={timingId} className="peer sr-only"
                        checked={judgeOnPress === onPress} onChange={() => setJudgeOnPress(onPress)} />
                      <span className="inline-flex h-8 items-center rounded-md px-2.5 hover:text-white peer-checked:bg-sky-400/15 peer-checked:text-sky-200 peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300">
                        {onPress ? t('score/ScorePage.TimingPress') : t('score/ScorePage.TimingFrame')}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <span id={timingId + '-hint'} className="flex-1 basis-56 leading-relaxed">{t('score/ScorePage.TimingHint')}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
