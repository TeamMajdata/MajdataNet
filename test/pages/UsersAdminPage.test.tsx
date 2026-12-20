import { MotionGlobalConfig } from 'framer-motion';
import { md5 } from 'js-md5';
import type { ReactNode } from 'react';
import { Route } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import UsersAdminPage from '@/pages/admin/UsersAdminPage';
import type { AdminUser, UserGroup } from '@/types';
import { apiError, button, click, confirmation, dialog, fill, mountPage, submit, unmountPage, writes } from './pageTestKit';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-toastify', () => ({ toast }));
vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'u1', username: 'alice' }, username: 'alice', isLoading: false, error: null, refetch: () => {} }),
}));
// 头像会按用户名另外请求资料，和这里测的账号管理无关。
vi.mock('@/components/user/UserAvatar', () => ({ default: (): ReactNode => null }));

function account(username: string, overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: `id-${username}`, username, nickname: username.toUpperCase(), email: `${username}@example.com`, introduction: null,
    state: 'ok', joinDate: '2024-05-01T04:00:00Z', groups: [], ban: null, ...overrides,
  };
}

const ALL_GROUPS: UserGroup[] = ['eventOrganizer', 'administrator'];

/**
 * 内存里的 api/admin/users：查询、创建、修改、封禁、解封和调整用户组，规则照后端文档。
 * 管理员属于所有组：加入管理员即拥有全部组，移出管理员即移出全部组，管理员不能单独移出其他组（409）。
 */
function fakeBackend(users: AdminUser[]) {
  const find = (username: string) => users.find((user) => user.username === username);
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, string | undefined> : {};
    if (url === '/api3/api/admin/users' && method === 'POST') {
      if (find(body.username!)) return apiError(409, 60103, 'Username already exists');
      if (users.some((user) => user.email === body.email)) return apiError(409, 60104, 'Email already in use');
      const created = account(body.username!, { email: body.email!, nickname: body.nickname ?? body.username! });
      users.push(created);
      return Response.json(created, { status: 201 });
    }
    const match = /^\/api3\/api\/admin\/users\/([^/]+)(?:\/(ban|groups\/(\w+)))?$/.exec(url);
    if (!match) throw new Error(`unexpected request ${method} ${url}`);
    const user = find(decodeURIComponent(match[1]));
    if (!user) return apiError(404, 40400, 'No such user');
    if (match[3]) {
      const group = match[3] as UserGroup;
      const administrator = user.groups.includes('administrator');
      if (group === 'administrator') user.groups = method === 'PUT' ? [...ALL_GROUPS] : [];
      else if (method === 'DELETE' && administrator) return apiError(409, 40000, 'Administrators belong to every group');
      else user.groups = method === 'PUT' ? [...new Set([...user.groups, group])] : user.groups.filter((item) => item !== group);
      return Response.json({ id: user.id, username: user.username, groups: user.groups });
    }
    if (match[2] === 'ban') {
      if (method === 'PUT') {
        user.state = 'banned';
        user.ban = { reason: body.reason ?? null, bannedAt: '2026-12-20T00:00:00Z', expiresAt: body.expiresAt ?? null, bannedBy: 'u1' };
      } else {
        user.state = 'ok';
        user.ban = null;
      }
      return Response.json(user);
    }
    if (method === 'PATCH') {
      if (body.email && users.some((other) => other !== user && other.email === body.email)) return apiError(409, 60104, 'Email already in use');
      if (body.nickname !== undefined) user.nickname = body.nickname;
      if (body.email !== undefined) user.email = body.email;
      if (body.introduction !== undefined) user.introduction = body.introduction || null;
    }
    return Response.json(user);
  });
}

let container: HTMLDivElement;
let fetchMock: ReturnType<typeof fakeBackend>;
const groupBox = (group: UserGroup) => [...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]
  .find((box) => box.closest('label')!.textContent!.includes(group))!;

async function render(users: AdminUser[], entry = '/admin/users') {
  fetchMock = fakeBackend(users);
  vi.stubGlobal('fetch', fetchMock);
  container = await mountPage(entry, <Route path="/admin/users" element={<UsersAdminPage />} />);
}

beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => {
  unmountPage();
  vi.unstubAllGlobals();
});

describe('UsersAdminPage', () => {
  it('requests nothing until a username is searched, then shows the account', async () => {
    await render([account('bob', { groups: ['eventOrganizer'], introduction: 'hello' })]);
    expect(fetchMock).not.toHaveBeenCalled();

    fill(container, 'username', ' bob ');
    await submit(container);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api3/api/admin/users/bob']);
    expect(container.querySelector('h2')!.textContent).toBe('BOB');
    expect(container.textContent).toContain('@bob');
    expect(container.textContent).toContain('bob@example.com');
    expect(container.textContent).toContain('正常');
    // 时间按北京时间显示。
    expect(container.textContent).toContain('2024/05/01 12:00');
    expect(container.textContent).toContain('hello');
    expect(groupBox('eventOrganizer').checked).toBe(true);
    expect(groupBox('administrator').checked).toBe(false);
  });

  it('opens the account named in the address and says so when there is none', async () => {
    await render([account('bob')], '/admin/users?username=ghost');

    expect(container.querySelector<HTMLInputElement>('[name="username"]')!.value).toBe('ghost');
    expect(container.textContent).toContain('没有用户名为 ghost 的账号');
    expect(container.querySelector('h2')).toBeNull();
  });

  it('changes an ordinary group at once but asks before granting administrator', async () => {
    await render([account('bob')], '/admin/users?username=bob');

    await click(groupBox('eventOrganizer'));
    expect(writes(fetchMock)).toEqual([{ method: 'PUT', url: '/api3/api/admin/users/bob/groups/eventOrganizer', body: undefined }]);
    expect(toast.success).toHaveBeenCalledWith('已加入活动主办方');
    expect(groupBox('eventOrganizer').checked).toBe(true);

    await click(groupBox('administrator'));
    expect(confirmation()!.textContent).toContain('确定把 bob 设为管理员吗？');
    expect(writes(fetchMock)).toHaveLength(1);
    expect(groupBox('administrator').checked).toBe(false);
    await click(button('设为管理员', confirmation()!));

    expect(writes(fetchMock)[1]).toEqual({ method: 'PUT', url: '/api3/api/admin/users/bob/groups/administrator', body: undefined });
    expect(confirmation()).toBeNull();
    expect(groupBox('administrator').checked).toBe(true);
  });

  it('shows an administrator in every group and removes them from all at once', async () => {
    await render([account('carol', { groups: ['eventOrganizer', 'administrator'] })], '/admin/users?username=carol');

    // 管理员属于所有组：其他组勾着但不能单独取消，账号上只显示“管理员”标签。
    expect(groupBox('eventOrganizer').checked).toBe(true);
    expect(groupBox('eventOrganizer').disabled).toBe(true);
    expect(container.textContent).toContain('管理员属于所有身份组；要移出，请先取消管理员身份。');
    expect(container.querySelector('h2')!.parentElement!.textContent).not.toContain('活动主办方');

    await click(groupBox('administrator'));
    expect(confirmation()!.textContent).toContain('确定取消 carol 的管理员身份吗？这会同时把账号移出其他所有身份组。');
    await click(button('取消管理员', confirmation()!));

    expect(writes(fetchMock)).toEqual([{ method: 'DELETE', url: '/api3/api/admin/users/carol/groups/administrator', body: undefined }]);
    expect(groupBox('administrator').checked).toBe(false);
    expect(groupBox('eventOrganizer').checked).toBe(false);
    expect(groupBox('eventOrganizer').disabled).toBe(false);

    await click(groupBox('eventOrganizer'));
    await click(groupBox('eventOrganizer'));
    expect(writes(fetchMock)[2]).toEqual({ method: 'DELETE', url: '/api3/api/admin/users/carol/groups/eventOrganizer', body: undefined });
    expect(toast.success).toHaveBeenCalledWith('已移出活动主办方');
  });

  it('does not let the administrator demote or ban their own account', async () => {
    await render([account('alice', { groups: ['eventOrganizer', 'administrator'] })], '/admin/users?username=alice');

    expect(groupBox('administrator').disabled).toBe(true);
    expect(container.textContent).toContain('不能把自己移出管理员组');
    expect(button('封禁', container).disabled).toBe(true);
    expect(container.textContent).toContain('不能封禁自己的账号。');
  });

  it('bans with a reason and a duration, then lifts the ban after confirmation', async () => {
    await render([account('bob')], '/admin/users?username=bob');

    await click(button('封禁', container));
    fill(dialog()!, 'reason', ' spam ');
    fill(dialog()!, 'duration', '7');
    const before = Date.now();
    await click(button('封禁', dialog()!));

    const [ban] = writes(fetchMock);
    expect(ban).toMatchObject({ method: 'PUT', url: '/api3/api/admin/users/bob/ban', body: { reason: 'spam' } });
    const expiresAt = Date.parse((ban.body as { expiresAt: string }).expiresAt);
    expect(expiresAt - before).toBeGreaterThanOrEqual(7 * 86400000);
    expect(expiresAt - before).toBeLessThan(7 * 86400000 + 5000);
    expect(toast.success).toHaveBeenCalledWith('已封禁账号');
    expect(dialog()).toBeNull();
    expect(container.textContent).toContain('已封禁');
    expect(container.textContent).toContain('spam');

    await click(button('解除封禁', container));
    expect(confirmation()!.textContent).toContain('确定解除 bob 的封禁吗？');
    await click(button('解除封禁', confirmation()!));

    expect(writes(fetchMock)[1]).toEqual({ method: 'DELETE', url: '/api3/api/admin/users/bob/ban', body: undefined });
    expect(toast.success).toHaveBeenCalledWith('已解除封禁');
    expect(container.textContent).toContain('这个账号没有被封禁。');
  });

  it('bans permanently without a body field for the end and refuses a custom end in the past', async () => {
    await render([account('bob')], '/admin/users?username=bob');

    await click(button('封禁', container));
    fill(dialog()!, 'duration', 'custom');
    fill(dialog()!, 'expiresAt', '2020-01-01T00:00:00');
    await click(button('封禁', dialog()!));
    expect(dialog()!.textContent).toContain('请填写晚于现在的结束时间');
    expect(writes(fetchMock)).toHaveLength(0);

    fill(dialog()!, 'expiresAt', '2099-01-01T08:00:00');
    await click(button('封禁', dialog()!));
    expect(writes(fetchMock)[0].body).toEqual({ expiresAt: '2099-01-01T08:00:00+08:00' });
    expect(container.textContent).toContain('2099/01/01 08:00');

    await click(button('修改封禁', container));
    await click(button('封禁', dialog()!));
    // 永久封禁：请求里不带结束时间。
    expect(writes(fetchMock)[1].body).toEqual({});
    expect(container.textContent).toContain('永久');
  });

  it('describes a ban made before ban records existed', async () => {
    await render([account('bob', { state: 'banned' })], '/admin/users?username=bob');

    expect(container.textContent).toContain('没有原因和时间的记录');
  });

  it('creates an account with the credential the sign-in form would send and opens it', async () => {
    await render([account('bob')]);

    await click(button('创建账号', container));
    await click(button('创建账号', dialog()!));
    expect(dialog()!.textContent).toContain('必填');
    expect(writes(fetchMock)).toHaveLength(0);

    fill(dialog()!, 'username', 'new user');
    fill(dialog()!, 'email', 'nobody');
    fill(dialog()!, 'password', 'secret');
    fill(dialog()!, 'password2', 'secrey');
    await click(button('创建账号', dialog()!));
    expect(dialog()!.textContent).toContain('只能用 1–24 个字母、数字、连字符或下划线');
    expect(dialog()!.textContent).toContain('邮箱格式不正确');
    expect(dialog()!.textContent).toContain('两次输入的密码不一致');
    expect(writes(fetchMock)).toHaveLength(0);

    fill(dialog()!, 'username', 'bob');
    fill(dialog()!, 'email', 'carol@example.com');
    fill(dialog()!, 'password2', 'secret');
    await click(button('创建账号', dialog()!));
    expect(dialog()!.textContent).toContain('这个用户名已被使用');

    fill(dialog()!, 'username', 'carol');
    await click(button('创建账号', dialog()!));

    expect(writes(fetchMock).at(-1)).toEqual({
      method: 'POST', url: '/api3/api/admin/users', body: { username: 'carol', password: md5('secret'), email: 'carol@example.com' },
    });
    expect(toast.success).toHaveBeenCalledWith('已创建账号 carol');
    expect(dialog()).toBeNull();
    expect(container.querySelector('h2')!.textContent).toBe('carol');
  });

  it('sends only the changed profile fields and marks an email another account uses', async () => {
    await render([account('bob'), account('carol')], '/admin/users?username=bob');

    await click(button('编辑资料', container));
    fill(dialog()!, 'email', 'carol@example.com');
    await click(button('保存', dialog()!));
    expect(writes(fetchMock)[0]).toEqual({ method: 'PATCH', url: '/api3/api/admin/users/bob', body: { email: 'carol@example.com' } });
    expect(dialog()!.textContent).toContain('这个邮箱已被其他账号使用');

    fill(dialog()!, 'email', 'bob@example.com');
    fill(dialog()!, 'nickname', 'Bobby');
    fill(dialog()!, 'introduction', 'hi');
    await click(button('保存', dialog()!));

    expect(writes(fetchMock)[1].body).toEqual({ nickname: 'Bobby', introduction: 'hi' });
    expect(toast.success).toHaveBeenCalledWith('已保存修改');
    expect(dialog()).toBeNull();
    expect(container.querySelector('h2')!.textContent).toBe('Bobby');
  });

  it('resets the password only when both entries match', async () => {
    await render([account('bob')], '/admin/users?username=bob');

    await click(button('重置密码', container));
    expect(dialog()!.textContent).toContain('所有登录会话和机台扫码授权都会失效');
    fill(dialog()!, 'password', 'next');
    fill(dialog()!, 'password2', 'nexT');
    await click(button('重置密码', dialog()!));
    expect(dialog()!.textContent).toContain('两次输入的密码不一致');
    expect(writes(fetchMock)).toHaveLength(0);

    fill(dialog()!, 'password2', 'next');
    await click(button('重置密码', dialog()!));

    expect(writes(fetchMock)).toEqual([{ method: 'PATCH', url: '/api3/api/admin/users/bob', body: { password: md5('next') } }]);
    expect(toast.success).toHaveBeenCalledWith('已重置密码');
  });
});
