import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ReplayRequestError } from '@majdata/majview/replay';
import ScoreReplay from '@/components/score/ScoreReplay';
import MajView from '@/components/song/MajView';
import { SUPPORTED_LANGUAGES } from '@/config/i18n';
import i18n from '@/i18n';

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

it.each(SUPPORTED_LANGUAGES)('shows only the sensor and button legend below the player in %s', async language => {
  await i18n.changeLanguage(language);
  await act(async () => root.render(<ScoreReplay {...props} onResult={onResult} />));
  expect(container.querySelector('[data-player]')).toBeTruthy();
  expect(container.querySelector('.score-replay-bar')?.textContent).toBe(
    i18n.t('score/ScorePage.Touch') + i18n.t('score/ScorePage.Button'),
  );
  expect(container.querySelector('dl, input, button, [role=radio]')).toBeNull();
  expect(player()).toMatchObject({ ...props, gestures: true, shortcuts: true, onReplayResult: onResult });
  expect(player()).not.toHaveProperty('result');
});

it('clears stale results and hides the input legend until retrying the same play', async () => {
  await act(async () => root.render(<ScoreReplay {...props} onResult={onResult} />));
  act(() => player().onReplayError!(new ReplayRequestError(404)));
  expect(onResult).toHaveBeenCalledWith(undefined);
  expect(container.querySelector('.score-replay-bar')).toBeNull();
  expect(container.querySelector('[role=alert]')?.textContent).toContain(i18n.t('score/ScorePage.ReplayMissing'));
  act(() => container.querySelector('button')!.click());
  expect(player().playRecordId).toBe(props.playRecordId);
  expect(container.querySelector('.score-replay-bar')).not.toBeNull();
  act(() => player().onTextError!('Invalid chart'));
  expect(onResult).toHaveBeenCalledTimes(2);
  expect(container.querySelector('[role=alert]')?.textContent).toContain(i18n.t('song/MajView.LoadFailed'));
});
