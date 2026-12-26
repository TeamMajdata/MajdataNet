import type { ReactNode } from 'react';
import { Route } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ScorePage from '@/pages/ScorePage';
import { button, click, mountPage, unmountPage } from './pageTestKit';

vi.mock('@/components/layout/PageLayout', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('react-helmet-async', () => ({ Helmet: () => null }));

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
  expect([...page.querySelectorAll('dd')].map(dd => dd.textContent)).toEqual(['100.2345%', '100.5678%', '1905', 'FC+']);
  expect(request).toHaveBeenCalledTimes(4);
});
