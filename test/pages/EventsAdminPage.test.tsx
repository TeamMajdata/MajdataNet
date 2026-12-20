import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LazyMotion, MotionGlobalConfig } from 'framer-motion';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminLayout from '@/pages/admin/AdminLayout';
import EventsAdminPage from '@/pages/admin/EventsAdminPage';
import type { Event } from '@/types/event';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('react-toastify', () => ({ toast }));
vi.mock('@/hooks/useUserContext', () => ({
  useUserContext: () => ({ user: { id: 'u1', username: 'alice' }, username: 'alice', isLoading: false, error: null, refetch: () => {} }),
}));
vi.mock('@/components', () => ({
  PageLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  LoadingSpinner: () => <span>loading</span>,
}));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mmfc15: Event = {
  id: 'mmfc15', type: 'space', asset: 'MMFC15', imageKey: 'EventImages/0123456789abcdef0123456789abcdef.webp', alt: 'MMFC 15', title: 'MMFC 15',
  category: 2, createDate: '2026-10-31T16:00:00Z', endDate: '2099-12-01T15:59:59.999Z', description: '',
};

const uploadedKey = 'EventImages/fedcba9876543210fedcba9876543210.webp';

/** 内存里的 api/event、api/eventimage 和 account/session，按请求修改活动列表；管理后台页签上的待审批数量读到的是空列表。 */
function fakeBackend(groups: string[], events: Event[]) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (url === '/api3/api/account/session') return Response.json({ id: 's1', permissions: 131071, groups });
    if (url === '/api3/api/admin/event/applications' && method === 'GET') return Response.json([]);
    if (url === '/api3/api/event' && method === 'GET') return Response.json(events);
    if (url === '/api3/api/eventimage' && method === 'POST') {
      const image = (init?.body as FormData).get('image') as File;
      if (image.name.endsWith('.txt')) return Response.json({ code: 41500, message: 'not a picture' }, { status: 415 });
      return Response.json({ imageKey: uploadedKey });
    }
    if (url === '/api3/api/event' && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as Event;
      if (events.some((event) => event.id === body.id)) return Response.json({ code: 40900, message: 'exists' }, { status: 409 });
      const saved = { ...body, createDate: new Date(body.createDate).toISOString(), endDate: new Date(body.endDate).toISOString() };
      events.unshift(saved);
      return Response.json(saved, { status: 201 });
    }
    const id = decodeURIComponent(url.slice('/api3/api/event/'.length));
    if (method === 'DELETE') {
      if (id === 'locked') return Response.json({ code: -114514, message: 'locked' }, { status: 500 });
      events.splice(events.findIndex((event) => event.id === id), 1);
      return Response.json({ code: 114514, message: 'Ok' });
    }
    throw new Error(`unexpected request ${method} ${url}`);
  });
}

let root: Root;
let container: HTMLDivElement;
let fetchMock: ReturnType<typeof fakeBackend>;
// 这里测的是管理流程而不是弹窗动画：跳过动画，弹窗关闭后立刻从页面上移除。
beforeAll(() => { MotionGlobalConfig.skipAnimations = true; });
afterAll(() => { MotionGlobalConfig.skipAnimations = false; });
beforeEach(() => {
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(groups: string[], events: Event[]) {
  fetchMock = fakeBackend(groups, events);
  vi.stubGlobal('fetch', fetchMock);
  await act(async () => root.render(
    <LazyMotion features={loadMotionFeatures} strict>
      <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
        {/* 和 App 里一样挂在管理后台的外壳下：权限由 AdminLayout 检查 */}
        <MemoryRouter initialEntries={['/admin/events']}>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route path="events" element={<EventsAdminPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SWRConfig>
    </LazyMotion>,
  ));
  await settle();
}
async function settle() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}
// 编辑弹窗和删除确认框通过 portal 挂在 document.body 下，不在 container 里。
function button(text: string, scope: ParentNode = document.body) {
  return [...scope.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;
}
const editor = () => document.body.querySelector<HTMLElement>('[role="dialog"]');
const confirmation = () => document.body.querySelector<HTMLElement>('[role="alertdialog"]');
function fill(name: string, value: string) {
  const element = editor()!.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)!;
  const prototype = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  });
}
/** 在编辑弹窗里选中一个文件，等上传结束。 */
async function chooseImage(file: File) {
  const input = editor()!.querySelector<HTMLInputElement>('[name="image"]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await settle();
}
const banner = (name = 'banner.png', size = 4) => new File([new Uint8Array(size)], name);
const uploads = () => fetchMock.mock.calls.filter(([url]) => url === '/api3/api/eventimage');
function requests(method: string) {
  return fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);
}

describe('EventsAdminPage', () => {
  it('turns away a session outside the administrator group without loading events', async () => {
    // 活动主办方只能通过活动申请提出修改，不能直接管理活动。
    await render(['eventOrganizer'], [mmfc15]);

    expect(container.textContent).toContain('只有管理员可以使用管理后台。');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api3/api/account/session']);
  });

  it('lists the events for an administrator', async () => {
    await render(['administrator'], [mmfc15]);

    expect(container.textContent).toContain('MMFC 15');
    expect(container.textContent).toContain('进行中 1');
    expect(container.querySelector('a[href="/space?id=MMFC15"]')).not.toBeNull();
    // 横幅按 key 从 api/eventimage 读取，由后端重定向到对象存储。
    expect(container.querySelector('li img')!.getAttribute('src')).toBe(`/api3/api/eventimage/${mmfc15.imageKey}`);
  });

  it('creates an event from the form with times in Beijing time', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('新建活动').click());
    expect(editor()!.getAttribute('aria-modal')).toBe('true');

    await act(async () => button('保存').click());
    expect(editor()!.textContent).toContain('必填');
    expect(editor()!.textContent).toContain('请上传横幅图片');
    expect(requests('POST')).toHaveLength(0);

    fill('id', 'mmfc16');
    fill('title', 'MMFC 16');
    fill('type', 'eventTag');
    fill('asset', 'MMFC16');
    await chooseImage(banner());
    expect((uploads()[0][1]!.body as FormData).get('image')).toBeInstanceOf(File);
    expect(editor()!.textContent).not.toContain('请上传横幅图片');
    expect(editor()!.querySelector('img')!.getAttribute('src')).toBe(`/api3/api/eventimage/${uploadedKey}`);
    fill('alt', 'MMFC 16');
    fill('start', '2026-12-01T00:00');
    fill('end', '2026-12-31T23:59:59');
    await act(async () => button('保存').click());
    await settle();

    expect(JSON.parse(String(requests('POST').at(-1)![1]!.body))).toEqual({
      id: 'mmfc16', type: 'eventTag', asset: 'MMFC16', imageKey: uploadedKey, alt: 'MMFC 16', title: 'MMFC 16',
      category: 2, createDate: '2026-12-01T00:00:00+08:00', endDate: expect.stringMatching(/^2026-12-31T23:59:59(\.000)?\+08:00$/), description: '',
    });
    expect(toast.success).toHaveBeenCalledWith('已创建活动');
    expect(editor()).toBeNull();
    expect(container.textContent).toContain('MMFC 16');
  });

  it('keeps the stored banner of an edited event until another one is uploaded', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('编辑').click());
    expect(editor()!.querySelector('img')!.getAttribute('src')).toBe(`/api3/api/eventimage/${mmfc15.imageKey}`);

    await chooseImage(banner());

    expect(editor()!.querySelector('img')!.getAttribute('src')).toBe(`/api3/api/eventimage/${uploadedKey}`);
  });

  it('refuses a banner over 10 MB without uploading it', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('新建活动').click());

    await chooseImage(banner('huge.png', 10 * 1024 * 1024 + 1));

    expect(editor()!.textContent).toContain('图片不能超过 10 MB');
    expect(uploads()).toHaveLength(0);
  });

  it('reports a file the backend cannot read as a picture', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('新建活动').click());

    await chooseImage(banner('notes.txt'));

    expect(editor()!.textContent).toContain('只支持 PNG、JPEG、WebP、GIF 和 BMP 图片');
    expect(editor()!.querySelector('img')!.hasAttribute('src')).toBe(false);

    // 换一张能读的图片后提示消失。
    await chooseImage(banner());
    expect(editor()!.textContent).not.toContain('只支持 PNG、JPEG、WebP、GIF 和 BMP 图片');
  });

  it('refuses an ID that is already taken before sending', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('新建活动').click());
    fill('id', 'mmfc15');
    await act(async () => button('保存').click());

    expect(editor()!.textContent).toContain('这个 ID 已被使用');
    expect(requests('POST')).toHaveLength(0);
  });

  it('closes the editor without saving when cancelled', async () => {
    await render(['administrator'], [mmfc15]);
    await act(async () => button('编辑').click());
    expect(editor()!.querySelector<HTMLInputElement>('[name="title"]')!.value).toBe('MMFC 15');

    await act(async () => button('取消', editor()!).click());
    await settle();

    expect(editor()).toBeNull();
    expect(fetchMock.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true);
  });

  it('deletes an event after confirmation', async () => {
    await render(['administrator'], [mmfc15]);

    await act(async () => button('删除', container).click());
    expect(confirmation()!.textContent).toContain('确定删除活动「MMFC 15」吗？此操作不能撤销。');
    expect(requests('DELETE')).toHaveLength(0);

    await act(async () => button('删除', confirmation()!).click());
    await settle();

    expect(requests('DELETE')[0][0]).toBe('/api3/api/event/mmfc15');
    expect(toast.success).toHaveBeenCalledWith('已删除活动');
    expect(confirmation()).toBeNull();
    expect(container.textContent).toContain('没有符合条件的活动');
  });

  it('keeps the event when the confirmation is cancelled', async () => {
    await render(['administrator'], [mmfc15]);

    await act(async () => button('删除', container).click());
    await act(async () => button('取消', confirmation()!).click());
    await settle();

    expect(confirmation()).toBeNull();
    expect(requests('DELETE')).toHaveLength(0);
    expect(container.textContent).toContain('MMFC 15');
  });

  it('keeps the confirmation open when deleting fails', async () => {
    await render(['administrator'], [{ ...mmfc15, id: 'locked' }]);

    await act(async () => button('删除', container).click());
    await act(async () => button('删除', confirmation()!).click());
    await settle();

    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('删除失败'));
    expect(confirmation()).not.toBeNull();
    expect(container.textContent).toContain('MMFC 15');
  });
});
