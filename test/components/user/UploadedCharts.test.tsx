import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UploadedCharts from '@/components/user/UploadedCharts';
import { API_PAGE_SIZE, API_PAGES_PER_VIEW } from '@/components/song/songGrid';
import { SORT_WORDS } from '@/components/search/chartSort';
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

const viewSize = API_PAGE_SIZE * API_PAGES_PER_VIEW;
const author = 'alice';
const profileUrl = '/space?id=' + encodeURIComponent(author) + '&tab=uploaded';
const song = (id: string): Song => ({
  id, hash: `hash-${id}`, title: id, artist: '', uploader: 'event-host', designer: '', levels: [],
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
        <MemoryRouter initialEntries={[profileUrl]}>
          <UploadedCharts username={author} onDataLoaded={() => {}} />
          <UrlProbe />
        </MemoryRouter>
      </SWRConfig>,
    ));
    await settle();
  }

  const params = () => container.querySelector('[data-params]')!.getAttribute('data-params')!;

  const listCalls = () => fetchMock.mock.calls
    .map(([input]) => String(input))
    .filter((url) => url.includes('/maichart/list'))
    .map(url => new URL(url, location.origin).searchParams);

  it('adds the picked sort to the list request and the URL, like the search page', async () => {
    await render();
    expect(listCalls().length).toBeGreaterThan(0);
    for (const query of listCalls()) expect(query.get('search')).toBe('author:' + author);

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const uploadDate = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'))
      .find((button) => button.textContent === i18n.t('home/HomePage.UploadDate'))!;
    await act(async () => uploadDate.click());
    await settle();

    expect(listCalls().some(query => query.get('search') === 'author:' + author && query.get('sort') === 'timep')).toBe(true);
    expect(new URLSearchParams(params()).get('sort')).toBe(String(SORT_WORDS.indexOf('timep')));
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

  async function render(entry = profileUrl, onDataLoaded: (hasData: boolean) => void = () => {}) {
    await act(async () => root.render(
      <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}>
        <MemoryRouter initialEntries={[entry]}>
          <UploadedCharts username={author} onDataLoaded={onDataLoaded} />
          <UrlProbe />
        </MemoryRouter>
      </SWRConfig>,
    ));
    await settle();
  }

  /** 让列表接口按 `page` 参数切片返回 `total` 个谱面 */
  function serve(total: number) {
    const all = Array.from({ length: total }, (_, index) => song(`c${index}`));
    fetchMock.mockImplementation(async (input) => {
      const page = Number(new URL(String(input), 'http://x').searchParams.get('page'));
      return Response.json(all.slice(page * API_PAGE_SIZE, (page + 1) * API_PAGE_SIZE));
    });
  }

  const params = () => container.querySelector('[data-params]')!.getAttribute('data-params')!;
  const shownIds = () => Array.from(container.querySelectorAll('[data-song]'))
    .filter(node => !node.closest('[hidden]'))
    .map(node => node.getAttribute('data-song'));
  const pagerButton = (key: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${i18n.t(key)}"]`);

  it('finds a collaboration beyond the first view using author filtering on every page', async () => {
    serve(viewSize + 1);
    const last = 'c' + viewSize;
    await render(profileUrl + '&q=' + last);
    await vi.waitFor(() => expect(shownIds()).toEqual([last]));
    for (const [input] of fetchMock.mock.calls) {
      const params = new URL(String(input), location.origin).searchParams;
      expect(params.get('search')).toBe('author:' + author);
    }
  });

  it('hides the pager when the first view is not full', async () => {
    const total = viewSize - 1;
    serve(total);
    await render();
    expect(shownIds()).toHaveLength(total);
    expect(pagerButton('shared/Pager.Next')).toBeNull();
  });

  it('pages past a full view and keeps the page in the URL', async () => {
    serve(2 * viewSize + 1);
    await render();
    expect(shownIds()).toHaveLength(viewSize);
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(false);

    await act(async () => pagerButton('shared/Pager.Next')!.click());
    await settle();
    expect(params()).toContain('page=1');
    expect(shownIds()[0]).toBe('c' + viewSize);
    expect(shownIds()).toHaveLength(viewSize);

    await act(async () => pagerButton('shared/Pager.Next')!.click());
    await settle();
    expect(params()).toContain('page=2');
    expect(shownIds()).toEqual(['c' + (2 * viewSize)]);
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(true);
  });

  it('opens the page named in the URL and goes back to the first page on a new sort', async () => {
    serve(2 * viewSize + 1);
    await render(profileUrl + '&page=1');
    expect(shownIds()[0]).toBe('c' + viewSize);

    await act(async () => container.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!.click());
    const uploadDate = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'))
      .find((button) => button.textContent === i18n.t('home/HomePage.UploadDate'))!;
    await act(async () => uploadDate.click());
    await settle();

    expect(new URLSearchParams(params()).get('sort')).toBe(String(SORT_WORDS.indexOf('timep')));
    expect(params()).not.toContain('page=');
    expect(shownIds()[0]).toBe('c0');
  });

  it('does not report "no uploads" for an empty page past the end', async () => {
    serve(viewSize + 1);
    const onDataLoaded = vi.fn();
    await render(profileUrl + '&page=2', onDataLoaded);
    expect(shownIds()).toHaveLength(0);
    expect(onDataLoaded).not.toHaveBeenCalledWith(false);
    // 翻过头的空页上还能回去，但不能再往后翻
    expect(pagerButton('shared/Pager.Next')!.disabled).toBe(true);
    expect(pagerButton('shared/Pager.Previous')!.disabled).toBe(false);
  });
});
