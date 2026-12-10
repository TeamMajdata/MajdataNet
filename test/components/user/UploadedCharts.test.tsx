import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UploadedCharts from '@/components/user/UploadedCharts';
import { endpoints } from '@/config/api';
import i18n from '@/i18n';
import type { Song } from '@/types';

// 只关心排序参数有没有进到列表接口；卡片和互动计数用轻量替身
vi.mock('@/components/song/SongCard', () => ({
  default: ({ song }: { song: Song }) => <span data-song={song.id}>{song.title}</span>,
}));
vi.mock('@/components/song/InteractSummaryProvider', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const song = (id: string): Song => ({
  id, hash: `hash-${id}`, title: id, artist: '', uploader: 'alice', designer: '', levels: [],
});

/** 把当前网址参数暴露给断言：MemoryRouter 不会改 window.location */
function UrlProbe() {
  const [params] = useSearchParams();
  return <span data-params={params.toString()} />;
}

describe('uploaded charts sorting', () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    fetchMock = vi.fn<typeof fetch>(async () => Response.json([song('a'), song('b')]));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function settle() {
    for (let i = 0; i < 3; i += 1) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    }
  }

  async function render() {
    await act(async () => root.render(
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={['/space?id=alice&tab=uploaded']}>
          <UploadedCharts username="alice" onDataLoaded={() => {}} />
          <UrlProbe />
        </MemoryRouter>
      </SWRConfig>,
    ));
    await settle();
  }

  const params = () => container.querySelector('[data-params]')!.getAttribute('data-params')!;

  const listCalls = () => fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes('/maichart/list'));

  it('adds the picked sort to the list request and the URL, like the search page', async () => {
    await render();
    expect(listCalls()).toContain(endpoints.maichart.listSearchAndSort('uploader:alice', '', 0));

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const uploadDate = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'))
      .find((button) => button.textContent === i18n.t('home/HomePage.UploadDate'))!;
    await act(async () => uploadDate.click());
    await settle();

    expect(listCalls()).toContain(endpoints.maichart.listSearchAndSort('uploader:alice', 'timep', 0));
    expect(params()).toContain('sort=5');
  });
});

describe('uploaded charts paging', () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    fetchMock = vi.fn<typeof fetch>(async () => Response.json([]));
    vi.stubGlobal('fetch', fetchMock);
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  async function settle() {
    for (let i = 0; i < 3; i += 1) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    }
  }

  async function render(entry = '/space?id=alice&tab=uploaded', onDataLoaded: (hasData: boolean) => void = () => {}) {
    await act(async () => root.render(
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={[entry]}>
          <UploadedCharts username="alice" onDataLoaded={onDataLoaded} />
          <UrlProbe />
        </MemoryRouter>
      </SWRConfig>,
    ));
    await settle();
  }

  /** 让列表接口按 `page` 参数切片返回 `total` 个谱面，每页 30 条 */
  function serve(total: number) {
    const all = Array.from({ length: total }, (_, index) => song(`c${index}`));
    fetchMock.mockImplementation(async (input) => {
      const page = Number(new URL(String(input), 'http://x').searchParams.get('page'));
      return Response.json(all.slice(page * 30, page * 30 + 30));
    });
  }

  const params = () => container.querySelector('[data-params]')!.getAttribute('data-params')!;
  const shownIds = () => Array.from(container.querySelectorAll('[data-song]')).map((node) => node.getAttribute('data-song'));
  const pagerButton = (key: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${i18n.t(key)}"]`);

  it('hides the pager when the first view is not full', async () => {
    serve(45);
    await render();
    expect(shownIds()).toHaveLength(45);
    expect(pagerButton('shared/Pager.Next')).toBeNull();
  });

  it('pages past the first 60 charts and keeps the page in the URL', async () => {
    serve(130);
    await render();
    expect(shownIds()).toHaveLength(60);
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(false);

    await act(async () => pagerButton('shared/Pager.Next')!.click());
    await settle();
    expect(params()).toContain('page=1');
    expect(shownIds()[0]).toBe('c60');
    expect(shownIds()).toHaveLength(60);

    await act(async () => pagerButton('shared/Pager.Next')!.click());
    await settle();
    expect(params()).toContain('page=2');
    expect(shownIds()).toEqual(['c120', 'c121', 'c122', 'c123', 'c124', 'c125', 'c126', 'c127', 'c128', 'c129']);
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(true);
  });

  it('opens the page named in the URL and goes back to the first page on a new sort', async () => {
    serve(130);
    await render('/space?id=alice&tab=uploaded&page=1');
    expect(shownIds()[0]).toBe('c60');

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const uploadDate = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'))
      .find((button) => button.textContent === i18n.t('home/HomePage.UploadDate'))!;
    await act(async () => uploadDate.click());
    await settle();

    expect(params()).toContain('sort=5');
    expect(params()).not.toContain('page=');
    expect(shownIds()[0]).toBe('c0');
  });

  it('does not report "no uploads" for an empty page past the end', async () => {
    serve(70);
    const onDataLoaded = vi.fn();
    await render('/space?id=alice&tab=uploaded&page=5', onDataLoaded);
    expect(shownIds()).toHaveLength(0);
    expect(onDataLoaded).not.toHaveBeenCalledWith(false);
    // 翻过头的空页上还能回去，但不能再往后翻
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(true);
    expect(pagerButton('shared/Pager.Previous')!.disabled).toBe(false);
  });
});
