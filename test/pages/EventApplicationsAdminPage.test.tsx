import { MotionGlobalConfig } from 'framer-motion';
import type { ReactNode } from 'react';
import { Route } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLayout from '@/pages/admin/AdminLayout';
import EventApplicationsAdminPage from '@/pages/admin/EventApplicationsAdminPage';
import type { Event, EventApplication } from '@/types';
import { application, mmfc15 } from './eventApplicationFixtures';
import { apiError, button, click, dialog, fill, mountPage, unmountPage, writes } from './pageTestKit';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-toastify', () => ({ toast }));
vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'u1', username: 'alice' }, username: 'alice', isLoading: false, error: null, refetch: () => {} }),
}));
vi.mock('@/components', () => ({
  PageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  LoadingSpinner: () => <span>loading</span>,
}));

/** 内存里的审核接口：批准会发布活动，已处理的申请再审返回 409。 */
function fakeBackend(groups: string[], applications: EventApplication[], events: Event[]) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api3/api/account/session') return Response.json({ id: 's1', permissions: 131071, groups });
    if (url === '/api3/api/event') return Response.json(events);
    if (url === '/api3/api/admin/event/applications') return Response.json(applications);
    const decision = /^\/api3\/api\/admin\/event\/applications\/([^/]+)\/(approve|reject)$/.exec(url);
    if (decision && method === 'POST') {
      const target = applications.find((item) => item.id === decision[1]);
      if (!target) return apiError(404, 40400, 'No such application');
      if (target.status !== 'pending') return apiError(409, 40000, 'The application is no longer pending');
      const { note } = JSON.parse(String(init?.body)) as { note?: string };
      Object.assign(target, {
        status: decision[2] === 'approve' ? 'approved' : 'rejected', reviewerId: 'u1', reviewedAt: '2026-12-20T03:00:00Z', reviewNote: note ?? null,
      });
      if (decision[2] === 'approve') {
        const index = events.findIndex((event) => event.id === target.event.id);
        if (index >= 0) events[index] = target.event;
        else events.unshift(target.event);
      }
      return Response.json(target);
    }
    throw new Error(`unexpected request ${method} ${url}`);
  });
}

let container: HTMLDivElement;
let fetchMock: ReturnType<typeof fakeBackend>;
const cards = () => [...container.querySelectorAll<HTMLElement>('section li')];
const titles = () => cards().map((card) => card.querySelector('h3')!.textContent);
const applicationsTab = () => container.querySelector<HTMLAnchorElement>('nav a[href="/admin/event-applications"]')!;
const gets = (url: string) => fetchMock.mock.calls.filter(([input, init]) => input === url && !init?.method).length;

async function render(groups: string[], applications: EventApplication[], events: Event[] = [mmfc15], entry = '/admin/event-applications') {
  fetchMock = fakeBackend(groups, applications, events);
  vi.stubGlobal('fetch', fetchMock);
  // 和 App 里一样挂在管理后台的外壳下：权限检查和页签上的待审批数量都在 AdminLayout 里。
  container = await mountPage(entry, (
    <Route path="/admin" element={<AdminLayout />}>
      <Route path="event-applications" element={<EventApplicationsAdminPage />} />
    </Route>
  ));
}

beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => {
  unmountPage();
  vi.unstubAllGlobals();
});

describe('EventApplicationsAdminPage', () => {
  it('turns away an organizer without loading any application', async () => {
    await render(['eventOrganizer'], [application('a1')]);

    expect(container.textContent).toContain('只有管理员可以使用管理后台。');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api3/api/account/session']);
  });

  it('lists the pending applications oldest first and counts them on the tab', async () => {
    await render(['administrator'], [
      application('new', { submittedAt: '2026-12-12T02:00:00Z' }),
      application('done', { status: 'approved', reviewedAt: '2026-12-11T02:00:00Z' }),
      application('old', { submittedAt: '2026-12-09T02:00:00Z', applicantUsername: 'carol' }),
    ]);

    expect(titles()).toEqual(['Event old', 'Event new']);
    expect(applicationsTab().textContent).toContain('2');
    expect(applicationsTab().getAttribute('aria-current')).toBe('page');
    expect(container.textContent).toContain('待审批 2');
    expect(container.textContent).toContain('已批准 1');
    // 申请人链接到账号管理页，提交时间按北京时间显示。
    expect(cards()[0].querySelector('a[href="/admin/users?username=carol"]')!.textContent).toBe('@carol');
    expect(cards()[0].textContent).toContain('提交于 2026/12/09 10:00');
    expect(cards()[0].textContent).toContain('新建活动');
    // 同一份列表供页签和页面共用，只请求一次。
    expect(gets('/api3/api/admin/event/applications')).toBe(1);
  });

  it('shows what a change application would change in the event that is online', async () => {
    await render(['administrator'], [application('a1', {
      kind: 'update',
      event: { ...mmfc15, title: 'MMFC 15 Final', endDate: '2099-12-31T15:59:59.999Z', imageKey: 'EventImages/ffffffffffffffffffffffffffffffff.webp', createDate: '2026-11-01T00:00:00+08:00' },
    })]);

    const changes = [...cards()[0].querySelectorAll('dl > div')].map((row) => row.textContent);
    expect(changes).toEqual([
      '标题MMFC 15 → MMFC 15 Final',
      '横幅图片已更换（见上方横幅）',
      // 开始时间只是换了写法，时刻相同，不算改动。
      '结束时间（北京时间）2099/12/01 23:59 → 2099/12/31 23:59',
    ]);
  });

  it('warns when the event a change application names is no longer online', async () => {
    await render(['administrator'], [application('a1', { kind: 'update', event: { ...mmfc15, id: 'gone' } })]);

    expect(cards()[0].textContent).toContain('找不到当前上线的这个活动');
  });

  it('approves with a note, publishes the event and moves the application out of the pending list', async () => {
    await render(['administrator'], [application('a1')], []);

    await click(button('批准', cards()[0]));
    expect(dialog()!.textContent).toContain('批准后这个活动会立刻发布到网站上。');
    fill(dialog()!, 'note', ' looks good ');
    const eventLoads = gets('/api3/api/event');
    await click(button('批准', dialog()!));

    expect(writes(fetchMock)).toEqual([{ method: 'POST', url: '/api3/api/admin/event/applications/a1/approve', body: { note: 'looks good' } }]);
    expect(toast.success).toHaveBeenCalledWith('已批准并发布');
    expect(dialog()).toBeNull();
    expect(container.textContent).toContain('没有待审批的申请');
    expect(applicationsTab().textContent).not.toMatch(/\d/);
    // 活动列表重新拉取，活动管理页和首页才能看到刚发布的活动。
    expect(gets('/api3/api/event')).toBeGreaterThan(eventLoads);

    await click(button('已批准 1', container));
    expect(cards()[0].textContent).toContain('审核于 2026/12/20 11:00');
    expect(cards()[0].textContent).toContain('审核备注：looks good');
    expect(() => button('批准', cards()[0])).toThrow();
  });

  it('rejects without a note', async () => {
    await render(['administrator'], [application('a1')]);

    await click(button('驳回', cards()[0]));
    expect(dialog()!.textContent).toContain('驳回后不会发布任何内容');
    await click(button('驳回', dialog()!));

    expect(writes(fetchMock)).toEqual([{ method: 'POST', url: '/api3/api/admin/event/applications/a1/reject', body: {} }]);
    expect(toast.success).toHaveBeenCalledWith('已驳回申请');
    await click(button('已驳回 1', container));
    expect(cards()[0].textContent).toContain('审核人没有留下备注');
  });

  it('reloads the list when someone else has already decided the application', async () => {
    const applications = [application('a1')];
    await render(['administrator'], applications);

    await click(button('批准', cards()[0]));
    // 弹窗打开期间，申请人撤回了申请。
    applications[0].status = 'withdrawn';
    await click(button('批准', dialog()!));

    expect(toast.error).toHaveBeenCalledWith('操作失败：The application is no longer pending');
    expect(dialog()).toBeNull();
    expect(container.textContent).toContain('没有待审批的申请');
    expect(container.textContent).toContain('已撤回 1');
  });

  it('opens the status named in the address', async () => {
    await render(['administrator'], [application('a1'), application('a2', { status: 'rejected', reviewNote: 'duplicate' })],
      [mmfc15], '/admin/event-applications?status=rejected');

    expect(titles()).toEqual(['Event a2']);
    expect(cards()[0].textContent).toContain('审核备注：duplicate');
  });
});
