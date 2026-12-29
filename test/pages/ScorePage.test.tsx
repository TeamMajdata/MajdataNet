import { act, type ReactNode } from 'react';
import type { ReplayResult } from '@majdata/majview';
import ScoreReplay from '@/components/score/ScoreReplay';
import { Route } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ScorePage from '@/pages/ScorePage';
import { recordedJudgements } from '@/utils/scoreJudgements';
import { button, click, mountPage, unmountPage } from './pageTestKit';

vi.mock('@/components/layout/PageLayout', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('react-helmet-async', () => ({ Helmet: () => null }));
vi.mock('@/components/score/ScoreReplay', () => ({ default: vi.fn(() => null) }));

const id = 'abc123456789abc123456789';
const score = {
  id, playerId: 'b'.repeat(24), chartId: '00000000-0000-4000-8000-000000000001', levelHash: 'd'.repeat(64),
  acc: { dx: 100.2345, classic: 100.5678 }, dxScore: 1905, comboState: 2,
  timestamp: '2026-11-28T06:00:00Z', modifications: [],
};
const open = (value: string) => mountPage('/score?id=' + value, <Route path="/score" element={<ScorePage />} />);
const request = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', request);
});
afterEach(() => {
  unmountPage();
  request.mockReset();
  vi.mocked(ScoreReplay).mockClear();
  vi.unstubAllGlobals();
});

it('identifies invalid links locally and does not issue a lookup', async () => {
  const page = await open('bad-link');
  expect(page.querySelector('[role="alert"]')?.textContent).toBe('成绩链接无效');
  expect(request).not.toHaveBeenCalled();
});

it('distinguishes a missing score from a connection failure', async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 404 }));
  const page = await open(id);
  expect(page.querySelector('[role="alert"]')?.textContent).toBe('找不到这条成绩');
  expect(page.querySelector('button')).toBeNull();
  expect(request).toHaveBeenCalledOnce();
});

it('can retry a shared history link and show the aggregate even when the chart and player are gone', async () => {
  request.mockRejectedValueOnce(new TypeError('Offline'))
    .mockResolvedValueOnce(Response.json(score))
    .mockImplementation(async () => new Response(null, { status: 404 }));
  const page = await open(id);
  expect(page.querySelector('[role="alert"]')?.textContent).toBe('成绩加载失败');
  await click(button('重试', page));
  expect(page.querySelector('h1')?.textContent).toBe('最佳成绩历史');
  expect(page.textContent).toContain('谱面已不可用');
  expect(page.textContent).toContain('未知玩家');
  expect(page.textContent).toContain('这份成绩还没有可追溯的刷新记录');
  expect(page.querySelector('.score-judgements')).toBeNull();
  expect([...page.querySelectorAll('dd')].map(dd => dd.textContent)).toEqual(['100.2345%', '100.5678%', '1905', 'FC+']);
  expect(request).toHaveBeenCalledTimes(4);
});

it('shows the recorded grades on a single play without a replay or available chart', async () => {
  const detail = {
    tap: { perfect: 7, lateGreat2nd: 2, miss: 1, tooFast: 3 }, hold: { latePerfect2nd: 1 },
    slide: { fastGreat3rd: 1 }, touch: { lateGood: 1 }, break: { fastPerfect3rd: 2 },
  };
  const play = { ...score, modifications: undefined, hasRecord: false, detail, dxScore: 30 };
  request.mockResolvedValueOnce(Response.json(play)).mockImplementation(async () => new Response(null, { status: 404 }));
  const page = await open(id);
  expect(page.querySelector('h1')?.textContent).toBe('单次成绩');
  expect(ScoreReplay).not.toHaveBeenCalled();
  const panel = page.querySelector('.score-judgements')!;
  expect(panel.querySelector('[role=tab]')).toBeNull();
  expect(panel.querySelector('.grade-critical')?.getAttribute('aria-label')).toBe('Critical');
  expect([...panel.querySelectorAll('tbody tr, tfoot tr')].map(row =>
    [...row.querySelectorAll('th, td')].map(cell => cell.textContent))).toEqual([
    ['Tap', '13', '7', '0', '2', '0', '4', '23'],
    ['Hold', '1', '0', '1', '0', '0', '0', '2'],
    ['Slide', '1', '0', '0', '1', '0', '0', '1'],
    ['Touch', '1', '0', '0', '0', '1', '0', '0'],
    ['Break', '2', '0', '2', '0', '0', '0', '4'],
    ['合计', '18', '7', '3', '3', '1', '4', '30'],
  ]);
  expect(panel.textContent).toContain('7 × 3 + 3 × 2 + 3 = 30');
  await click(button('Tap', panel));
  const counts = () => Object.fromEntries([...panel.querySelectorAll('dt')].map(dt => [dt.textContent, dt.nextElementSibling?.textContent]));
  const groups = panel.querySelectorAll('.score-grade-detail dl');
  expect([...groups].map(group => group.querySelector('dt')?.textContent)).toEqual(['Fast Perfect 2nd', 'Late Perfect 2nd', 'Miss']);
  expect([...groups[2].querySelectorAll('dt')].map(dt => dt.textContent)).toEqual(['Miss', 'Too Fast']);
  expect(Object.keys(counts())).toHaveLength(14);
  expect(counts()).toMatchObject({ 'Late Great 2nd': '2', Miss: '1', 'Too Fast': '3' });
  await click(button('Break', panel));
  expect(counts()).toMatchObject({ 'Fast Perfect 3rd': '2', 'Late Great 2nd': '0' });
  await click(button('Break', panel));
  expect(panel.querySelector('dl')).toBeNull();
});

it('keeps the recorded and recalculated counts separate while switching and recovering from replay errors', async () => {
  const play = { ...score, modifications: undefined, hasRecord: true, detail: { tap: { perfect: 635 } } };
  request.mockImplementation(async input => {
    if (String(input).endsWith('/by-id/' + id)) return Response.json(play);
    if (String(input).endsWith('/info')) return Response.json({
      metadata: { id: score.chartId, title: 'Track' }, levelHashes: [score.levelHash],
      resources: { maidata: { url: '/chart' }, track: { url: '/track' } },
    });
    return new Response(null, { status: 404 });
  });
  const page = await open(id);
  const { onResult, ...props } = vi.mocked(ScoreReplay).mock.calls.at(-1)![0];
  expect(props).not.toHaveProperty('detail');
  const panel = page.querySelector('.score-judgements')!;
  expect(panel.textContent).toContain('635 × 3 + 0 × 2 + 0 = 1905');
  expect(panel.querySelector('[role=tablist]')).toBeNull();
  const result: ReplayResult = {
    ...score.acc, dxScore: 1904, comboState: 2, frames: 5, inputs: 2, inputTimestampJudge: true,
    ...recordedJudgements({ tap: { perfect: 634, fastPerfect2nd: 1 } })!,
    timing: { start: -35, end: 65, points: [
      { time: -35, deltaMs: -150, band: 'good' }, { time: 0, deltaMs: 0, band: 'great' },
      { time: 15, deltaMs: 33, band: 'perfect' }, { time: 65, deltaMs: 150, band: 'critical' },
    ] },
  };
  act(() => onResult(result));
  expect(page.querySelector('.score-play-stats details')).toBeNull();
  expect(button('记录', panel).getAttribute('aria-selected')).toBe('true');
  await click(button('Tap', panel));
  await click(button('重算', panel));
  expect(panel.textContent).toContain('634 × 3 + 1 × 2 + 0 = 1904');
  expect(panel.textContent).toContain('Fast Perfect 2nd1');
  expect(page.querySelector('.score-metrics')?.textContent).toContain('1905');
  await click(button('散点图', panel));
  expect(panel.querySelector('table')).toBeNull();
  expect(panel.querySelectorAll('[role=tablist]')).toHaveLength(1);
  const plot = panel.querySelector('svg[role=img]')!;
  expect(panel.querySelector('figcaption')?.textContent).toBe('Δ (ms)');
  expect([...panel.querySelectorAll('.score-scatter-legend button')].map(item => item.textContent))
    .toEqual(['Critical', 'Perfect', 'Great', 'Good']);
  expect([...plot.querySelectorAll('text')].map(label => label.textContent)).toEqual(['-00:30', '00:00', '00:30', '01:00']);
  expect(plot.querySelector('g.is-origin line')?.getAttribute('x1')).toBe('35%');
  const labels = [...panel.querySelectorAll('.score-scatter-grid > svg text')];
  expect(labels.map(label => label.textContent)).toEqual(['+150', '+100', '+50', '+33', '+16', '0', '-16', '-33', '-50', '-100', '-150']);
  expect(labels.map(label => label.getAttribute('y'))).toEqual([...plot.querySelectorAll(':scope > line')].map(line => line.getAttribute('y1')));
  const dots = [...plot.querySelectorAll('circle')];
  // A dropped Hold can have a zero head delta. A late EX can still be Critical.
  expect(dots.map(dot => dot.getAttribute('class'))).toEqual(['grade-good', 'grade-great', 'grade-perfect', 'grade-critical']);
  expect(dots.map(dot => dot.getAttribute('cx'))).toEqual(['0%', '35%', '50%', '100%']);
  const [bottom, zero, late, top] = dots.map(dot => Number(dot.getAttribute('cy')));
  expect(bottom).toBeGreaterThan(top);
  expect(zero).toBe((bottom + top) / 2);
  expect((zero - late) / (zero - top)).toBeCloseTo(33 / 150);
  expect((zero - Number(labels[4].getAttribute('y'))) / (zero - top)).toBeCloseTo(16 / 150, 6);
  expect((Number(labels[6].getAttribute('y')) - zero) / (zero - top)).toBeCloseTo(16 / 150, 6);
  const visible = () => [...plot.querySelectorAll('.score-scatter-points circle')].map(dot => dot.getAttribute('class'));
  const criticalToggle = button('Critical', panel);
  const perfectToggle = button('Perfect', panel);
  await click(criticalToggle);
  expect(criticalToggle.getAttribute('aria-pressed')).toBe('false');
  expect(perfectToggle.getAttribute('aria-pressed')).toBe('true');
  expect(visible()).toEqual(['grade-good', 'grade-great', 'grade-perfect']);
  await click(perfectToggle);
  expect(visible()).toEqual(['grade-good', 'grade-great']);
  await click(button('Great', panel));
  await click(button('Good', panel));
  expect(visible()).toEqual([]);
  expect(plot.querySelector('g.is-origin line')?.getAttribute('x1')).toBe('35%');
  await click(criticalToggle);
  expect(visible()).toEqual(['grade-critical']);
  await click(perfectToggle);
  expect(visible()).toEqual(['grade-perfect', 'grade-critical']);
  await click(button('Good', panel));
  expect(visible()).toEqual(['grade-good', 'grade-perfect', 'grade-critical']);
  const perfect = plot.querySelector('circle.grade-perfect');
  await click(button('Good', panel));
  expect(plot.querySelector('circle.grade-perfect')).toBe(perfect);
  await click(button('Good', panel));
  await click(button('判定详情', panel));
  expect(button('重算', panel).getAttribute('aria-selected')).toBe('true');
  expect(button('Tap', panel).getAttribute('aria-expanded')).toBe('true');
  expect(panel.textContent).toContain('Fast Perfect 2nd1');
  await click(button('记录', panel));
  expect(panel.textContent).toContain('Fast Perfect 2nd0');
  await click(button('重算', panel));
  await click(button('散点图', panel));
  expect(button('Great', panel).getAttribute('aria-pressed')).toBe('false');
  await click(button('Great', panel));
  expect(panel.querySelectorAll('.score-scatter-points circle')).toHaveLength(4);
  act(() => onResult(undefined));
  expect(panel.querySelector('[role=tablist]')).toBeNull();
  expect(panel.querySelector('.score-scatter')).toBeNull();
  expect(panel.textContent).toContain('635 × 3 + 0 × 2 + 0 = 1905');
  expect(panel.textContent).not.toContain('1904');
});

it('compares the original only after replay, exposing differences hidden by four decimal places', async () => {
  const play = { ...score, modifications: undefined, hasRecord: true };
  const info = {
    metadata: { id: score.chartId, title: 'Track', artist: 'Artist' }, levelHashes: [score.levelHash],
    resources: { maidata: { url: '/chart' }, track: { url: '/track' } },
  };
  request.mockImplementation(async input => {
    if (String(input).endsWith('/by-id/' + id)) return Response.json(play);
    if (String(input).endsWith('/info')) return Response.json(info);
    return new Response(null, { status: 404 });
  });
  const page = await open(id);
  const { onResult, ...props } = vi.mocked(ScoreReplay).mock.calls.at(-1)![0];
  expect(props).not.toHaveProperty('acc');
  expect(props).not.toHaveProperty('dxScore');
  expect(page.querySelector('.score-play-stats .score-note, .score-replay-diff')).toBeNull();
  expect(page.textContent).toContain('本次游玩没有可用的判定明细。');
  const result: ReplayResult = {
    ...score.acc, dxScore: score.dxScore, comboState: score.comboState, frames: 5, inputs: 2, inputTimestampJudge: true,
    ...recordedJudgements({ tap: { perfect: 635 } })!,
    timing: { start: 0, end: 0, points: [] },
  };
  const cells = () => [...page.querySelectorAll('.score-replay-diff tbody')]
    .map(group => [...group.querySelectorAll('th[scope=rowgroup], td')].map(cell => cell.textContent));

  act(() => onResult({ ...result, dx: 100.2345000001, classic: 100.5678000001 }));
  expect(page.querySelector('.score-play-stats [role=status]')?.textContent).toContain('重算与原成绩有差异');
  expect(cells()).toEqual([
    ['DX', '100.2345%', '100.2345000001%'],
    ['Classic', '100.5678%', '100.5678000001%'],
  ]);
  act(() => onResult({ ...result, dxScore: 1903, comboState: 1 }));
  expect(cells()).toEqual([['DX 分数', '1905', '1903'], ['连击', 'FC+', 'FC']]);
  act(() => onResult(result));
  expect(button('重算', page).getAttribute('aria-selected')).toBe('true');
  expect(page.querySelector('.score-judgements table')).not.toBeNull();
  await click(button('散点图', page));
  expect(page.textContent).toContain('本次回放没有可用的 Tap 或 Hold 头判数据。');
  expect(page.querySelector('.score-scatter, .score-scatter-legend')).toBeNull();
  await click(button('判定详情', page));
  await click(button('记录', page));
  expect(page.querySelector('.score-judgements table')).toBeNull();
  expect(page.textContent).toContain('本次游玩没有可用的判定明细。');
  expect(page.querySelector('.score-play-stats [role=status], .score-play-stats .score-note')).toBeNull();
  expect(page.querySelector('.score-replay-diff')).toBeNull();
  act(() => onResult(undefined));
  expect(page.querySelector('.score-judgements [role=tab]')).toBeNull();
});
