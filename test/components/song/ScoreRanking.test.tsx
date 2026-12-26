import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { expect, it, vi } from 'vitest';
import { ScoreRanking } from '@/components/song/ScoreRanking';

vi.mock('@/components/user/UserAvatar', () => ({ default: () => null }));

it('only lists scores for the difficulty selected in the page header', async () => {
  const player = { username: 'chart fan', nickname: 'Chart Fan' };
  const id = 'a'.repeat(24);
  const scores = [[], [
    { id, player, acc: 101, comboState: 4, modifications: [], userAgent: 'MajdataPlay Android/2.1' },
    { player: { username: 'legacy' }, acc: 95, comboState: 0 },
  ], [
    { player, acc: 100, comboState: 2, userAgent: 'MajdataPlay Android/2.1' },
    { player: { username: 'mobile' }, acc: 98, comboState: 1, userAgent: 'MajdataPlay iOS/2.1' },
  ], [
    { player, acc: 99.125, comboState: 0, userAgent: 'MajdataPlay/2.1 (Linux)' },
    { player: { username: 'legacy' }, acc: 97, comboState: 0 },
    { player: { username: 'other' }, acc: 96, comboState: 1, userAgent: 'MajdataPlay/2.0.5' },
  ], []];
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ scores })));
  const container = document.createElement('div');
  const root = createRoot(container);
  const cache = new Map();
  const render = (level: number) => act(async () => root.render(
    <SWRConfig value={{ provider: () => cache }}><MemoryRouter>
      <ScoreRanking songid="chart" chartLevel={level} />
    </MemoryRouter></SWRConfig>,
  ));
  try {
    await render(3);
    expect(container.querySelector('ol')?.textContent).toContain('99.1250%');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('/space?id=chart%20fan');
    expect(container.querySelector('svg')).toBeNull();
    expect(container.innerHTML).not.toContain('MajdataPlay/');
    await render(2);
    const icons = Array.from(container.querySelectorAll('svg'));
    expect(icons.map(icon => icon.getAttribute('aria-label'))).toEqual(['Android', 'iOS']);
    expect(icons.map(icon => icon.querySelector('title')?.textContent)).toEqual(['Android', 'iOS']);
    const shapes = icons.map(icon => Array.from(icon.querySelectorAll('rect, path'), node => node.outerHTML));
    expect(shapes[0].length).toBeGreaterThan(0);
    expect(shapes[0]).toEqual(shapes[1]);
    await render(1);
    expect(container.querySelectorAll('a[href^="/score"]')).toHaveLength(1);
    expect(container.querySelector('a[title="最佳成绩历史"]')?.getAttribute('href')).toBe(`/score?id=${id}`);
    expect(container.querySelector('a[href="/space?id=chart%20fan"]')).not.toBeNull();
    expect(container.querySelector('svg[aria-label="Android"]')).not.toBeNull();
    await render(4);
    expect(container.querySelector('li')).toBeNull();
    expect(container.textContent).toContain('暂无成绩记录');
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
