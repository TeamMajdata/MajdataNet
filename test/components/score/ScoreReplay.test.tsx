import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ReplayRequestError } from '@majdata/majview/replay';
import ScoreReplay from '@/components/score/ScoreReplay';
import MajView from '@/components/song/MajView';
import { SUPPORTED_LANGUAGES } from '@/config/i18n';
import i18n, { getLocale } from '@/i18n';

vi.mock('@/components/song/MajView', () => ({ default: vi.fn(() => <div data-player="" />) }));

const props = { playRecordId: '1'.repeat(24), level: 0, chartUrl: 'chart', trackUrl: 'track', cover: 'cover', title: 'Replay' };
const onResult = vi.fn();
const player = () => vi.mocked(MajView).mock.calls.at(-1)![0];
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  act(() => root.unmount());
  await i18n.changeLanguage('zh');
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it.each(SUPPORTED_LANGUAGES)('shows the recorded clock and hit timing as read-only metadata in %s', async language => {
  await i18n.changeLanguage(language);
  await act(async () => root.render(<ScoreReplay {...props} onResult={onResult} />));
  const board = container.querySelector('[data-player]');
  expect(board).toBeTruthy();
  expect(container.querySelector('dl')).toBeNull();
  expect(player()).toMatchObject({ ...props, gestures: true, shortcuts: true, onReplayResult: onResult });

  for (const inputTimestampJudge of [true, false]) {
    const result = { frames: 12_345, inputs: 0, inputTimestampJudge };
    act(() => root.render(<ScoreReplay {...props} result={result} onResult={onResult} />));
    const timing = inputTimestampJudge ? i18n.t('score/ScorePage.TimingPress') : i18n.t('score/ScorePage.TimingFrame');
    expect([...container.querySelectorAll('dt')].map(node => node.textContent)).toEqual([
      i18n.t('score/ScorePage.ReplayFrames'), i18n.t('score/ScorePage.ReplayInputs'), i18n.t('score/ScorePage.Timing'),
    ]);
    expect([...container.querySelectorAll('dd')].map(node => node.textContent)).toEqual([
      result.frames.toLocaleString(getLocale()), '0', timing,
    ]);
    expect(container.querySelector('input, button, [role=radio]')).toBeNull();
    expect(container.querySelector('[data-player]')).toBe(board);
    expect(player()).not.toHaveProperty('result');
  }
});

it('removes stale timing and score data after a failed recording and retries the same play', async () => {
  const result = { frames: 3, inputs: 2, inputTimestampJudge: true };
  await act(async () => root.render(<ScoreReplay {...props} result={result} onResult={onResult} />));
  act(() => player().onReplayError!(new ReplayRequestError(404)));
  expect(onResult).toHaveBeenCalledWith(undefined);
  expect(container.querySelector('dl')).toBeNull();
  expect(container.querySelector('[role=alert]')?.textContent).toContain(i18n.t('score/ScorePage.ReplayMissing'));
  act(() => container.querySelector('button')!.click());
  expect(player().playRecordId).toBe(props.playRecordId);
  act(() => player().onTextError!('Invalid chart'));
  expect(onResult).toHaveBeenCalledTimes(2);
  expect(container.querySelector('[role=alert]')?.textContent).toContain(i18n.t('song/MajView.LoadFailed'));
});
