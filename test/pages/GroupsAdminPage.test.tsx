import { MotionGlobalConfig } from 'framer-motion';
import { Route } from 'react-router-dom';
import type { ReactNode } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import GroupsAdminPage from '@/pages/admin/GroupsAdminPage';
import type { UserGroup, UserGroupsInfo } from '@/types';
import { apiError, button, click, confirmation, fill, mountPage, submit, unmountPage, writes } from './pageTestKit';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-toastify', () => ({ toast }));
vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'u1', username: 'alice' }, username: 'alice', isLoading: false, error: null, refetch: () => {} }),
}));
// 头像会按用户名另外请求资料，和这里测的身份组无关。
vi.mock('@/components/user/UserAvatar', () => ({ default: (): ReactNode => null }));

type Accounts = Record<string, UserGroup[]>;

/** 内存里的 api/admin/groups 和 api/admin/users/{username}/groups/{group}，按请求修改账号的组。 */
function fakeBackend(accounts: Accounts) {
  const info = (username: string): UserGroupsInfo => ({ id: `id-${username}`, username, groups: accounts[username] });
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api3/api/admin/groups') return Response.json(['eventOrganizer', 'administrator']);
    const members = /^\/api3\/api\/admin\/groups\/(\w+)\/members$/.exec(url);
    if (members) {
      return Response.json(Object.keys(accounts).filter((name) => accounts[name].includes(members[1] as UserGroup)).sort().map(info));
    }
    const membership = /^\/api3\/api\/admin\/users\/([^/]+)\/groups\/(\w+)$/.exec(url);
    if (membership) {
      const [, username, group] = membership as unknown as [string, string, UserGroup];
      if (!(username in accounts)) return apiError(404, 40400, 'No such user');
      if (method === 'PUT' && !accounts[username].includes(group)) accounts[username].push(group);
      if (method === 'DELETE') accounts[username] = accounts[username].filter((item) => item !== group);
      return Response.json(info(username));
    }
    throw new Error(`unexpected request ${method} ${url}`);
  });
}

let container: HTMLDivElement;
let fetchMock: ReturnType<typeof fakeBackend>;
const panel = (group: UserGroup) => container.querySelector<HTMLElement>(`section[aria-labelledby="admin-group-${group}"]`)!;

async function render(accounts: Accounts) {
  fetchMock = fakeBackend(accounts);
  vi.stubGlobal('fetch', fetchMock);
  container = await mountPage('/admin/groups', <Route path="/admin/groups" element={<GroupsAdminPage />} />);
}

beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => {
  unmountPage();
  vi.unstubAllGlobals();
});

describe('GroupsAdminPage', () => {
  it('lists every group with its description and members, administrators first', async () => {
    await render({ alice: ['administrator'], bob: ['eventOrganizer'], carol: ['eventOrganizer', 'administrator'], dave: [] });

    expect([...container.querySelectorAll('h2')].map((heading) => heading.textContent)).toEqual(['管理员', '活动主办方']);
    expect(panel('administrator').textContent).toContain('管理所有账号和身份组');
    expect(panel('administrator').textContent).toContain('2 人');
    expect([...panel('eventOrganizer').querySelectorAll('li a')].map((link) => link.textContent)).toEqual(['@bob', '@carol']);
    // 成员链接到账号管理页，并带着其他组的标签。
    expect(panel('eventOrganizer').querySelector('a[href="/admin/users?username=carol"]')).not.toBeNull();
    expect(panel('eventOrganizer').querySelectorAll('li')[1].textContent).toContain('管理员');
  });

  it('adds an account to a group by username', async () => {
    await render({ alice: ['administrator'], dave: [] });
    expect(panel('eventOrganizer').textContent).toContain('这个组还没有成员');

    fill(panel('eventOrganizer'), 'username', ' dave ');
    await submit(panel('eventOrganizer'));

    expect(writes(fetchMock)).toEqual([{ method: 'PUT', url: '/api3/api/admin/users/dave/groups/eventOrganizer', body: undefined }]);
    expect(toast.success).toHaveBeenCalledWith('已把 dave 加入活动主办方');
    expect(panel('eventOrganizer').textContent).toContain('@dave');
    expect(panel('eventOrganizer').querySelector<HTMLInputElement>('[name="username"]')!.value).toBe('');
  });

  it('says so when no account has the username', async () => {
    await render({ alice: ['administrator'] });

    fill(panel('eventOrganizer'), 'username', 'ghost');
    await submit(panel('eventOrganizer'));

    expect(toast.error).toHaveBeenCalledWith('没有用户名为 ghost 的账号');
    // 输入留着，方便改正后重试。
    expect(panel('eventOrganizer').querySelector<HTMLInputElement>('[name="username"]')!.value).toBe('ghost');
  });

  it('removes a member after confirmation', async () => {
    await render({ alice: ['administrator'], bob: ['eventOrganizer'] });

    await click(button('移出', panel('eventOrganizer')));
    expect(confirmation()!.textContent).toContain('确定把 bob 移出活动主办方吗？');
    expect(writes(fetchMock)).toHaveLength(0);
    await click(button('移出', confirmation()!));

    expect(writes(fetchMock)).toEqual([{ method: 'DELETE', url: '/api3/api/admin/users/bob/groups/eventOrganizer', body: undefined }]);
    expect(toast.success).toHaveBeenCalledWith('已把 bob 移出活动主办方');
    expect(confirmation()).toBeNull();
    expect(panel('eventOrganizer').textContent).not.toContain('@bob');
  });

  it('keeps the member when the confirmation is cancelled', async () => {
    await render({ alice: ['administrator'], bob: ['eventOrganizer'] });

    await click(button('移出', panel('eventOrganizer')));
    await click(button('取消', confirmation()!));

    expect(writes(fetchMock)).toHaveLength(0);
    expect(panel('eventOrganizer').textContent).toContain('@bob');
  });

  it('does not offer to remove the current administrator from the administrators', async () => {
    await render({ alice: ['administrator'], carol: ['administrator'] });

    const [own, other] = [...panel('administrator').querySelectorAll('li')].map((row) => button('移出', row));
    expect(own.disabled).toBe(true);
    expect(own.title).toBe('不能把自己移出管理员组');
    expect(other.disabled).toBe(false);
  });

  it('offers a retry when the groups cannot be loaded', async () => {
    fetchMock = vi.fn<typeof fetch>(async () => apiError(500, -114514, 'boom'));
    vi.stubGlobal('fetch', fetchMock);
    container = await mountPage('/admin/groups', <Route path="/admin/groups" element={<GroupsAdminPage />} />);

    expect(container.textContent).toContain('身份组加载失败');
    await click(button('重试', container));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
