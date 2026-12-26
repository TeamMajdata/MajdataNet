import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MajView from '@/components/song/MajView';
import i18n from '@/i18n';

// jsdom 没有 WebGL。保留播放器的真实加载、判定与控件，只替换判定盘。
vi.mock('../../../packages/majview/src/core/renderer.js', () => ({
  Board: { create: async () => ({ render: vi.fn(), setChart: vi.fn(), destroy: vi.fn() }) },
}));

const playRecordId = '123456789abcdef012345678';
const chart = {
  chartText: '&inote_1=(120){4}1,2,3,4,',
  level: 0,
  title: 'Preview',
  cover: 'cover.png',
  trackUrl: 'track.mp3',
  mediaSession: false,
  settingsKey: false,
} as const;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('requestIdleCallback', vi.fn());
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  await i18n.changeLanguage('zh');
  vi.unstubAllGlobals();
});

it('loads a single play through the site proxy only when replay is selected', async () => {
  const records = [{ version: 1, inputId: 128, state: 1, timestampMs: 0 }];
  const request = vi.fn().mockResolvedValue(Response.json({ play_record_id: playRecordId, records }));
  vi.stubGlobal('fetch', request);
  await act(async () => root.render(<MajView {...chart} />));
  expect(request).not.toHaveBeenCalled();
  await act(async () => root.render(<MajView {...chart} playRecordId={playRecordId} />));
  expect(request).toHaveBeenCalledOnce();
  expect(request.mock.calls[0][0]).toBe(`/api3/api/maiscore/${playRecordId}/record`);
  expect(container.querySelector('.majview-replay')?.textContent).toBe('回放');
  expect(container.querySelector('button[aria-label="播放"]:enabled')).toBeTruthy();

  await act(async () => { await i18n.changeLanguage('en'); });
  expect(container.querySelector('.majview-replay')?.textContent).toBe('Replay');
  expect(request).toHaveBeenCalledOnce();
});

it('reports a missing replay and disables playback instead of playing auto-perfect', async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
  vi.stubGlobal('fetch', request);
  const onReplayError = vi.fn();
  await act(async () => root.render(
    <MajView {...chart} playRecordId={playRecordId} replayApiBase="/custom" onReplayError={onReplayError} />,
  ));
  expect(request.mock.calls[0][0]).toBe(`/custom/maiscore/${playRecordId}/record`);
  expect(onReplayError).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }));
  expect(container.querySelector('[role="status"]')?.textContent).toContain('回放加载失败');
  expect(container.querySelector('button[aria-label="播放"]:disabled')).toBeTruthy();
});
