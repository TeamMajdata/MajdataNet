import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UserMenu from '@/components/header/UserMenu';

vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'u1', username: 'alice', avatarId: 'default' }, username: 'alice', isLoading: false, error: null, refetch: () => {} }),
}));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

/** 渲染用户菜单并点开；会话的用户组由 account/session 返回。 */
async function openMenu(groups: string[]) {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ id: 's1', permissions: 131071, groups })));
  // jsdom 没有 matchMedia；当作不能悬停的设备，菜单靠点击展开。
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <MemoryRouter><UserMenu username="alice" /></MemoryRouter>
    </SWRConfig>,
  ));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  await act(async () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click());
}
const links = () => Object.fromEntries([...container.querySelectorAll('a[role="menuitem"]')].map((link) => [link.textContent, link.getAttribute('href')]));

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('UserMenu', () => {
  it('offers neither the administration pages nor event applications to an ordinary account', async () => {
    await openMenu([]);

    expect(links()).toMatchObject({ 个人主页: '/space?id=alice', 谱面管理: '/user/charts' });
    expect(Object.keys(links())).not.toContain('管理后台');
    expect(Object.keys(links())).not.toContain('活动申请');
  });

  it('leads an organizer to the event applications only', async () => {
    await openMenu(['eventOrganizer']);

    expect(links()).toMatchObject({ 活动申请: '/user/event-applications' });
    expect(Object.keys(links())).not.toContain('管理后台');
  });

  it('leads an administrator to the administration pages, who can edit events without applying', async () => {
    await openMenu(['administrator']);

    expect(links()).toMatchObject({ 管理后台: '/admin' });
    expect(Object.keys(links())).not.toContain('活动申请');
  });

  it('shows both entries to an administrator who is also an organizer', async () => {
    await openMenu(['eventOrganizer', 'administrator']);

    expect(links()).toMatchObject({ 活动申请: '/user/event-applications', 管理后台: '/admin' });
  });
});
