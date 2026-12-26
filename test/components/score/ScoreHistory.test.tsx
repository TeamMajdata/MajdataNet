import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ScoreHistory from '@/components/score/ScoreHistory';
import i18n from '@/i18n';
import type { BestScoreDetails, PlayScoreDetails, ScoreModification } from '@/types/score';

const base = {
  id: 'b'.repeat(24), playerId: 'a'.repeat(24), levelHash: 'e'.repeat(64),
  chartId: '3f2504e0-4f89-11d3-9a0c-0305e82c3301', timestamp: '2026-10-11T13:14:15Z',
  acc: { dx: 100.5, classic: 101.2 }, dxScore: 2100, comboState: 3,
};
const change = (n: number, type: number, hasRecord = true): ScoreModification => ({
  play_record_id: n.toString(16).padStart(24, '0'), type, hasRecord,
});
const play = (id: string): PlayScoreDetails => ({
  ...base, id, hasRecord: true, chartId: '3f2504e0-4f89-11d3-9a0c-0305e82c3302',
  timestamp: '2026-09-02T12:34:56Z', acc: { dx: 97.25, classic: 98.75 }, dxScore: 1800, comboState: 2,
});

let root: Root;
let container: HTMLDivElement;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
  fetchMock = vi.fn<typeof fetch>(async url => Response.json(play(String(url).split('/').at(-1)!)));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

function History({ score }: { score: BestScoreDetails }) {
  const { search, state } = useLocation();
  return (
    <>
      <ScoreHistory score={score} />
      <output>{JSON.stringify({ search, state })}</output>
    </>
  );
}

async function render(modifications: ScoreModification[], query = '') {
  const initial = { pathname: '/score', search: `?id=${base.id}${query}`, state: { fromScoreList: true } };
  await act(async () => root.render(
    <MemoryRouter initialEntries={[initial]}>
      <SWRConfig value={{ provider: () => new Map() }}>
        <History score={{ ...base, modifications }} />
      </SWRConfig>
    </MemoryRouter>,
  ));
}

const rows = () => Array.from(container.querySelectorAll('li'));
const hrefs = () => Array.from(container.querySelectorAll('li a'), a => a.getAttribute('href'));
const location = () => JSON.parse(container.querySelector('output')!.textContent!);
const click = (selector: string) => act(async () => container.querySelector<HTMLElement>(selector)!.click());

it('shows the actual plays in reverse update order, highlighting only the flagged metrics', async () => {
  const changes = [change(1, 10), change(2, 31), change(3, 5, false)];
  await render(changes);
  expect(hrefs()).toEqual([3, 2, 1].map(n => `/score?id=${change(n, 0).play_record_id}`));
  expect(changes[0].type).toBe(10);
  const [last, initial, first] = rows();
  expect(last.querySelector('time')?.dateTime).toBe(play('1').timestamp);
  expect(Array.from(last.querySelectorAll('dd'), dd => dd.textContent)).toEqual(['97.2500%', '98.7500%', '1800', 'FC+']);
  const flags = (row: HTMLElement) => Array.from(row.querySelectorAll('dd'), dd => !!dd.querySelector('[role="img"]'));
  expect(flags(last)).toEqual([true, false, true, false]);
  expect(flags(first)).toEqual([false, true, false, true]);
  expect(initial.textContent).toContain(i18n.t('score/ScorePage.Initial'));
  expect(first.textContent).not.toContain(i18n.t('score/ScorePage.Initial'));
  expect(last.querySelector('a')?.getAttribute('aria-label')).toBe(i18n.t('score/ScorePage.Details'));
  expect(initial.querySelector('a')?.getAttribute('aria-label')).toBe(i18n.t('score/ScorePage.Replay'));
  await click('li:nth-child(2) a');
  expect(location()).toEqual({ search: `?id=${changes[1].play_record_id}`, state: { fromHistory: base.id } });
});

it('fetches only the visible page, resets pagination on filtering and keeps navigation state', async () => {
  const changes = Array.from({ length: 14 }, (_, n) => change(n, 1, n % 3 === 0));
  await render(changes);
  expect(fetchMock).toHaveBeenCalledTimes(6);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(changes.slice(-6).reverse().map(c => `/api3/api/maiscore/by-id/${c.play_record_id}`));
  await click('nav [aria-label="下一页"]');
  expect(location().search).toContain('&page=2');
  expect(hrefs()[0]).toBe(`/score?id=${changes[7].play_record_id}`);
  await click('button[aria-pressed]');
  expect(location()).toEqual({ search: `?id=${base.id}&replays=1`, state: { fromScoreList: true } });
  expect(hrefs()).toEqual(changes.filter(c => c.hasRecord).reverse().map(c => `/score?id=${c.play_record_id}`));
  expect(container.querySelector('nav')).toBeNull();
});

it('shows a legacy score with an empty history without loading any plays', async () => {
  await render([]);
  expect(container.textContent).toContain(i18n.t('score/ScorePage.HistoryEmpty'));
  expect(fetchMock).not.toHaveBeenCalled();
});

it('does not prefetch plays excluded by the replay filter', async () => {
  await render([change(1, 2, false)], '&replays=1&page=999');
  expect(container.textContent).toContain(i18n.t('score/ScorePage.NoReplays'));
  expect(fetchMock).not.toHaveBeenCalled();
  await click('button[aria-pressed]');
  expect(rows()).toHaveLength(1);
  expect(location().search).toBe(`?id=${base.id}`);
});

it('keeps completed plays usable while another is loading, and ignores its late response after filtering', async () => {
  const pending = change(2, 1, false);
  const ready = change(1, 2);
  let resolve!: (response: Response) => void;
  fetchMock.mockReturnValueOnce(new Promise<Response>(done => { resolve = done; }));
  await render([ready, pending]);
  expect(rows()[0].getAttribute('aria-busy')).toBe('true');
  expect(hrefs()).toEqual([`/score?id=${ready.play_record_id}`]);
  await click('button[aria-pressed]');
  await act(async () => resolve(Response.json(play(pending.play_record_id))));
  expect(rows()).toHaveLength(1);
  expect(hrefs()).toEqual([`/score?id=${ready.play_record_id}`]);
});

it('isolates missing, mismatched and non-play scores, retrying only the selected row', async () => {
  const changes = [1, 2, 3, 4, 5].map(n => change(n, 5));
  fetchMock
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ ...play(changes[3].play_record_id), playerId: 'f'.repeat(24) }))
    .mockResolvedValueOnce(Response.json({ ...play(changes[2].play_record_id), levelHash: '0'.repeat(64) }))
    .mockResolvedValueOnce(Response.json({ ...base, id: changes[1].play_record_id, modifications: [] }))
    .mockResolvedValueOnce(Response.json({ ...play(changes[0].play_record_id), hasRecord: false }));
  await render(changes);
  expect(container.querySelectorAll('li button')).toHaveLength(4);
  expect(hrefs()).toEqual([`/score?id=${changes[0].play_record_id}`]);
  expect(container.querySelector('li a')?.getAttribute('aria-label')).toBe(i18n.t('score/ScorePage.Details'));
  await click('li button');
  expect(fetchMock).toHaveBeenCalledTimes(6);
  expect(hrefs()[0]).toBe(`/score?id=${changes[4].play_record_id}`);
  expect(container.querySelectorAll('li button')).toHaveLength(3);
});
