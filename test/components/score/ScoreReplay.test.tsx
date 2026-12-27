import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import ScoreReplay from '@/components/score/ScoreReplay';
import MajView from '@/components/song/MajView';
import i18n from '@/i18n';

vi.mock('@/components/song/MajView', () => ({ default: vi.fn(() => <div data-player="" />) }));

afterEach(() => { vi.unstubAllGlobals(); });

it('only offers timing for fixed rates, keeps the choice across rates and resets it on inputs only', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const container = document.createElement('div');
  const parent = document.createElement('div');
  const seek = vi.fn();
  parent.append(container);
  parent.addEventListener('keyup', seek);
  const root = createRoot(container);
  const props = () => vi.mocked(MajView).mock.calls.at(-1)?.[0];
  const options = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type=radio]'));

  function selectRate(label: string) {
    act(() => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const items = Array.from(container.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'));
    act(() => items.find(item => item.textContent === label)!.click());
  }

  try {
    await act(async () => {
      root.render(<ScoreReplay playRecordId={'1'.repeat(24)} level={0} chartUrl="chart" trackUrl="track"
        cover="cover" title="Replay" onResult={vi.fn()} />);
    });
    const player = container.querySelector('[data-player]');
    expect(player).toBeTruthy();
    expect(options()).toHaveLength(0);
    expect(props()).toMatchObject({ replayFrameRate: undefined, replayInputTimestampJudge: true });

    selectRate('59.94 Hz');
    expect(options().map(input => input.checked)).toEqual([true, false]);
    expect(props()).toMatchObject({ replayFrameRate: 59.94, replayInputTimestampJudge: true });
    act(() => options()[1].click());
    options()[1].dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
    expect(seek).not.toHaveBeenCalled();
    expect(props()).toMatchObject({ replayFrameRate: 59.94, replayInputTimestampJudge: false });
    selectRate('120 Hz');
    expect(props()).toMatchObject({ replayFrameRate: 120, replayInputTimestampJudge: false });

    selectRate(i18n.t('score/ScorePage.ByEvent'));
    expect(options()).toHaveLength(0);
    expect(props()).toMatchObject({ replayFrameRate: undefined, replayInputTimestampJudge: true });
    selectRate('60 Hz');
    expect(options().map(input => input.checked)).toEqual([true, false]);
    expect(props()).toMatchObject({ replayFrameRate: 60, replayInputTimestampJudge: true });
    expect(container.querySelector('[data-player]')).toBe(player);
  } finally {
    act(() => root.unmount());
  }
});
