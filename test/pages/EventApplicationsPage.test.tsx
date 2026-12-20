import { act, type ReactNode } from 'react';
import { MotionGlobalConfig } from 'framer-motion';
import { Route } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import EventApplicationsPage from '@/pages/user/EventApplicationsPage';
import type { Event, EventApplication } from '@/types';
import { application, mmfc15, uploadedKey } from './eventApplicationFixtures';
import { apiError, button, click, confirmation, dialog, fill, mountPage, settle, unmountPage, writes } from './pageTestKit';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-toastify', () => ({ toast }));
vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'id-bob', username: 'bob' }, username: 'bob', isLoading: false, error: null, refetch: () => {} }),
}));
vi.mock('@/components', () => ({
  PageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  LoadingSpinner: () => <span>loading</span>,
}));

/** 内存里的主办方接口：提交、修改、撤回自己的申请，规则照后端文档。 */
function fakeBackend(groups: string[], applications: EventApplication[], events: Event[]) {
  let nextId = 1;
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api3/api/account/session') return Response.json({ id: 's1', permissions: 131071, groups });
    if (url === '/api3/api/event') return Response.json(events);
    if (url === '/api3/api/eventimage' && method === 'POST') return Response.json({ imageKey: uploadedKey });
    if (url === '/api3/api/event/applications' && method === 'GET') return Response.json(applications);
    if (url === '/api3/api/event/applications' && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as Pick<EventApplication, 'kind' | 'event'>;
      if (body.kind === 'create' && events.some((event) => event.id === body.event.id)) return apiError(409, 40900, 'An event with the same ID already exists');
      if (applications.some((item) => item.status === 'pending' && item.event.id === body.event.id)) {
        return apiError(409, 40900, 'The event already has a pending application');
      }
      const created = application(`new${nextId++}`, body);
      applications.unshift(created);
      return Response.json(created, { status: 201 });
    }
    const target = applications.find((item) => url === `/api3/api/event/applications/${item.id}`);
    if (!target) throw new Error(`unexpected request ${method} ${url}`);
    if (target.status !== 'pending') return apiError(409, 40000, 'The application is no longer pending');
    if (method === 'PUT') target.event = JSON.parse(String(init?.body)) as Event;
    if (method === 'DELETE') target.status = 'withdrawn';
    return Response.json(target);
  });
}

let container: HTMLDivElement;
let fetchMock: ReturnType<typeof fakeBackend>;
const cards = () => [...container.querySelectorAll<HTMLElement>('section li')];
const field = (name: string) => dialog()!.querySelector<HTMLInputElement>(`[name="${name}"]`)!;

async function render(groups: string[], applications: EventApplication[] = [], events: Event[] = [mmfc15]) {
  fetchMock = fakeBackend(groups, applications, events);
  vi.stubGlobal('fetch', fetchMock);
  container = await mountPage('/user/event-applications', <Route path="/user/event-applications" element={<EventApplicationsPage />} />);
}

/** 在编辑弹窗里选中一张横幅，等上传结束。 */
async function chooseImage() {
  const input = field('image');
  Object.defineProperty(input, 'files', { configurable: true, value: [new File([new Uint8Array(4)], 'banner.png')] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await settle();
}

beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => {
  unmountPage();
  vi.unstubAllGlobals();
});

describe('EventApplicationsPage', () => {
  it('turns away an account outside the organizer group without loading anything else', async () => {
    await render([]);

    expect(container.textContent).toContain('只有活动主办方可以提交活动申请。');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api3/api/account/session']);
  });

  it('lists the own applications of every status with the outcome of the review', async () => {
    await render(['eventOrganizer'], [
      application('a1'),
      application('a2', { status: 'rejected', reviewedAt: '2026-12-11T02:00:00Z', reviewNote: 'duplicate' }),
    ]);

    expect(container.textContent).toContain('全部 2');
    expect(cards().map((card) => card.querySelector('h3')!.textContent)).toEqual(['Event a1', 'Event a2']);
    expect(cards()[1].textContent).toContain('审核备注：duplicate');
    // 只有待审批的申请还能修改或撤回；自己的申请不显示申请人。
    expect(() => button('撤回', cards()[1])).toThrow();
    expect(cards()[0].textContent).not.toContain('@bob');

    await click(button('已驳回 1', container));
    expect(cards()).toHaveLength(1);
  });

  it('lets an administrator in too, as the backend does', async () => {
    await render(['administrator'], [application('a1')]);

    expect(cards()).toHaveLength(1);
  });

  it('applies for a new event instead of publishing it', async () => {
    await render(['eventOrganizer']);

    await click(button('申请新建活动', container));
    expect(dialog()!.querySelector('h2')!.textContent).toBe('申请新建活动');
    fill(dialog()!, 'id', 'mmfc16');
    fill(dialog()!, 'title', 'MMFC 16');
    fill(dialog()!, 'type', 'eventTag');
    fill(dialog()!, 'asset', 'MMFC16');
    await chooseImage();
    fill(dialog()!, 'alt', 'MMFC 16');
    fill(dialog()!, 'start', '2026-12-01T00:00');
    fill(dialog()!, 'end', '2026-12-31T23:59:59');
    await click(button('提交申请', dialog()!));

    const [submitted] = writes(fetchMock).filter((request) => request.url !== '/api3/api/eventimage');
    expect(submitted).toMatchObject({
      method: 'POST', url: '/api3/api/event/applications',
      body: { kind: 'create', event: { id: 'mmfc16', title: 'MMFC 16', imageKey: uploadedKey, createDate: '2026-12-01T00:00:00+08:00' } },
    });
    expect(toast.success).toHaveBeenCalledWith('已提交申请，等待管理员审核');
    expect(dialog()).toBeNull();
    expect(cards()[0].textContent).toContain('MMFC 16');
    expect(cards()[0].textContent).toContain('待审批');
  });

  it('refuses the ID of an event that is already online before sending', async () => {
    await render(['eventOrganizer']);

    await click(button('申请新建活动', container));
    fill(dialog()!, 'id', 'mmfc15');
    await click(button('提交申请', dialog()!));

    expect(dialog()!.textContent).toContain('这个 ID 已被使用');
    expect(writes(fetchMock)).toHaveLength(0);
  });

  it('applies to change an event picked from the ones that are online', async () => {
    await render(['eventOrganizer']);

    await click(button('申请修改活动', container));
    expect(dialog()!.querySelector('h2')!.textContent).toBe('选择要修改的活动');
    await click(dialog()!.querySelector<HTMLButtonElement>('li button')!);

    expect(dialog()!.querySelector('h2')!.textContent).toBe('申请修改活动');
    // 修改申请不能换 ID。
    expect(field('id').value).toBe('mmfc15');
    expect(field('id').disabled).toBe(true);
    fill(dialog()!, 'title', 'MMFC 15 Final');
    await click(button('提交申请', dialog()!));

    expect(writes(fetchMock)).toMatchObject([{
      method: 'POST', url: '/api3/api/event/applications', body: { kind: 'update', event: { id: 'mmfc15', title: 'MMFC 15 Final', imageKey: mmfc15.imageKey } },
    }]);
    expect(cards()[0].textContent).toContain('修改活动');
    expect(cards()[0].querySelector('dl')!.textContent).toBe('标题MMFC 15 → MMFC 15 Final');
  });

  it('shows why the backend refused an application and keeps the form open', async () => {
    await render(['eventOrganizer'], [application('a1', { kind: 'update', event: mmfc15 })]);

    await click(button('申请修改活动', container));
    await click(dialog()!.querySelector<HTMLButtonElement>('li button')!);
    await click(button('提交申请', dialog()!));

    expect(toast.error).toHaveBeenCalledWith('保存失败：The event already has a pending application');
    expect(dialog()!.querySelector('h2')!.textContent).toBe('申请修改活动');
    expect(cards()).toHaveLength(1);
  });

  it('edits a pending application in place', async () => {
    await render(['eventOrganizer'], [application('a1')]);

    await click(button('修改申请', cards()[0]));
    expect(field('id').disabled).toBe(true);
    fill(dialog()!, 'title', 'Renamed');
    await click(button('提交申请', dialog()!));

    expect(writes(fetchMock)).toMatchObject([{ method: 'PUT', url: '/api3/api/event/applications/a1', body: { id: 'event-a1', title: 'Renamed' } }]);
    expect(cards()).toHaveLength(1);
    expect(cards()[0].querySelector('h3')!.textContent).toBe('Renamed');
  });

  it('withdraws a pending application after confirmation', async () => {
    await render(['eventOrganizer'], [application('a1')]);

    await click(button('撤回', cards()[0]));
    expect(confirmation()!.textContent).toContain('确定撤回「Event a1」的申请吗？');
    expect(writes(fetchMock)).toHaveLength(0);
    await click(button('撤回', confirmation()!));

    expect(writes(fetchMock)).toEqual([{ method: 'DELETE', url: '/api3/api/event/applications/a1', body: undefined }]);
    expect(toast.success).toHaveBeenCalledWith('已撤回申请');
    expect(confirmation()).toBeNull();
    expect(cards()[0].textContent).toContain('已撤回');
    expect(() => button('撤回', cards()[0])).toThrow();
  });

  it('reloads the list when the application was reviewed before the withdrawal arrived', async () => {
    const applications = [application('a1')];
    await render(['eventOrganizer'], applications);

    await click(button('撤回', cards()[0]));
    applications[0].status = 'approved';
    await click(button('撤回', confirmation()!));

    expect(toast.error).toHaveBeenCalledWith('操作失败：The application is no longer pending');
    expect(confirmation()).toBeNull();
    expect(cards()[0].textContent).toContain('已批准');
  });
});
