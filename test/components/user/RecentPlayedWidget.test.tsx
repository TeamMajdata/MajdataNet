import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import RecentPlayedWidget from '@/components/user/RecentPlayedWidget';
import i18n from '@/i18n';
import type { RecentPlayedData } from '@/types';

vi.mock('@/components/ui/LazyLoad', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('@/components/ui/CoverPic', () => ({ default: () => null }));
vi.mock('@/components/score/Levels', () => ({ default: () => null }));
vi.mock('@/hooks/useUserContext', () => ({ useUsername: () => '' }));

const play = (n: number, hasRecord = false): RecentPlayedData => ({
  id: n.toString(16).padStart(24, '0'), hasRecord, chartId: `chart-${n}`, title: `Song ${n}`,
  artist: 'A', designer: 'D', uploader: 'U', acc: 99, comboState: 1, level: 4, difficulty: '14+',
  timestamp: new Date(Date.now() - n * 60000).toISOString(),
});
const recent = '/api3/api/account/recent?username=Alice';
const rankings = '/api3/api/maiscore/leaderboard/chart/by-id/';
const initial = '?id=Alice&tab=overview&page=3';
let root: Root;
let container: HTMLDivElement;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
const onDataLoaded = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  container = document.createElement('div');
  root = createRoot(container);
  fetchMock = vi.fn<typeof fetch>(async () => Response.json({ scores: [] }));
  vi.stubGlobal('fetch', fetchMock);
  onDataLoaded.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function Space() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      {pathname === '/space'
        ? <RecentPlayedWidget username="Alice" onDataLoaded={onDataLoaded} />
        : <button id="back" onClick={() => navigate(-1)} />}
      <output>{JSON.stringify({ search, state })}</output>
    </>
  );
}

async function render(data: unknown, query = '', status = 200) {
  fetchMock.mockResolvedValueOnce(Response.json(data, { status }));
  await act(async () => root.render(
    <MemoryRouter initialEntries={[{ pathname: '/space', search: initial + query, state: { origin: 'chart' } }]}>
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <Space />
      </SWRConfig>
    </MemoryRouter>,
  ));
}

const route = () => JSON.parse(container.querySelector('output')!.textContent!);
const click = (selector: string) => act(async () => container.querySelector<HTMLElement>(selector)!.click());
const requests = () => fetchMock.mock.calls.map(([url]) => url);
const links = () => Array.from(container.querySelectorAll('a[href^="/score"]'), a => a.getAttribute('href'));

it('makes the tenth play reachable without loading its leaderboard on the first page', async () => {
  const plays = Array.from({ length: 10 }, (_, i) => play(i + 1, i === 9));
  await render([...plays].reverse());
  expect(onDataLoaded).toHaveBeenCalledWith(true);
  const times = Array.from(container.querySelectorAll('time'), element => element.dateTime);
  expect(times).toEqual(plays.slice(0, 9).map(play => play.timestamp));
  expect(links()).toEqual(plays.slice(0, 9).map(p => `/score?id=${p.id}`));
  expect(requests()).toEqual([recent, ...plays.slice(0, 9).map(p => rankings + p.chartId)]);
  expect(container.querySelector('a[title="查看回放"]')).toBeNull();

  await click('nav [aria-label="下一页"]');
  expect(links()).toEqual([`/score?id=${plays[9].id}`]);
  expect(requests().at(-1)).toBe(rankings + plays[9].chartId);
  const secondPage = { search: initial + '&recentPage=2', state: { origin: 'chart' } };
  expect(route()).toEqual(secondPage);
  await click('a[title="查看回放"]');
  expect(route().search).toBe(`?id=${plays[9].id}`);
  await click('#back');
  expect(route()).toEqual(secondPage);

  await click('button[aria-pressed="false"]');
  expect(route()).toEqual({ search: initial + '&recentReplays=1', state: { origin: 'chart' } });
  expect(container.querySelector('nav')).toBeNull();
  expect(links()).toEqual([`/score?id=${plays[9].id}`]);
  expect(container.textContent).toContain(i18n.t('shared/RecentActivityChart.PlayCount', { count: 10 }));
  await click('button[aria-pressed="true"]');
  expect(route().search).toBe(initial);
  expect(links()).toHaveLength(9);
});

it('filters before slicing, clamps the page and loads only the resulting cards', async () => {
  const plays = Array.from({ length: 20 }, (_, i) => play(i + 1, i % 2 === 1));
  await render(plays, '&recentReplays=1&recentPage=999');
  expect(links()).toEqual([`/score?id=${plays[19].id}`]);
  expect(requests()).toEqual([recent, rankings + plays[19].chartId]);
});

it('lets the user clear a stale replay filter when no playable IDs remain', async () => {
  await render([play(1), { ...play(2, true), id: 'invalid' }], '&recentReplays=1');
  expect(container.textContent).toContain(i18n.t('score/ScorePage.NoReplays'));
  expect(requests()).toEqual([recent]);
  await click('button[aria-pressed]');
  expect(links()).toEqual([`/score?id=${play(1).id}`]);
  expect(container.querySelector('button[aria-pressed]')).toBeNull();
});

it.each([true, false])('hides unnecessary controls when all plays share hasRecord=%s', async hasRecord => {
  await render([play(1, hasRecord)]);
  expect(container.querySelector('nav, button[aria-pressed]')).toBeNull();
});

it.each([404, 200])('shows the error state when a status object is returned with HTTP %i', async status => {
  await render({ code: 40400 }, '', status);
  expect(container.textContent).toContain(i18n.t('user/RecentPlayedWidget.ServerError'));
  expect(onDataLoaded).not.toHaveBeenCalled();
  expect(requests()).toEqual([recent]);
});
