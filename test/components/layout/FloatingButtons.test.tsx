import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { LazyMotion } from 'framer-motion';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FloatingButtons from '@/components/layout/FloatingButtons';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';
import '@/i18n';

const testGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
testGlobals.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function mount(path: string) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <LazyMotion features={loadMotionFeatures} strict>
          <FloatingButtons />
        </LazyMotion>
      </MemoryRouter>,
    );
  });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  vi.unstubAllGlobals();
  container?.remove();
  document.body.innerHTML = '';
  root = undefined;
  container = undefined;
});

describe('floating buttons', () => {
  it.each(['/score?id=1', '/song?id=song-1'])('keeps the download entry in place and hides back-to-top at the top of %s', path => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    vi.stubGlobal('scrollY', 0);
    mount(path);
    const download = document.querySelector('[data-download-manager-anchor]');
    const back = () => document.querySelector<HTMLButtonElement>('button[aria-label="返回顶部"]');
    const scroll = (y: number) => {
      vi.stubGlobal('scrollY', y);
      act(() => { window.dispatchEvent(new Event('scroll')); });
    };
    expect(download?.parentElement?.classList.contains('fixed')).toBe(true);
    expect(back()).toBeNull();
    scroll(1);
    expect(back()).not.toBeNull();
    scroll(120);
    act(() => back()!.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    scroll(0);
    expect(back()).toBeNull();
    scroll(-1);
    expect(back()).toBeNull();
    expect(document.querySelector('[data-download-manager-anchor]')).toBe(download);
  });

  it('reads the initial scroll position and respects reduced motion', () => {
    const scrollTo = vi.fn();
    vi.stubGlobal('scrollTo', scrollTo);
    vi.stubGlobal('scrollY', 50);
    vi.stubGlobal('matchMedia', () => ({ matches: true, addListener: vi.fn(), removeListener: vi.fn() }));
    mount('/score');
    act(() => document.querySelector<HTMLButtonElement>('button[aria-label="返回顶部"]')!.click());
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
  });

  it('renders nothing on the editor route', () => {
    vi.stubGlobal('scrollY', 100);
    mount('/editor');
    expect(document.querySelectorAll('button')).toHaveLength(0);
    expect(document.querySelector('[data-download-manager-anchor]')).toBeNull();
  });
});
