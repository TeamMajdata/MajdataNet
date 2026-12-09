import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { LazyMotion } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DownloadManagerHost from '@/components/download/DownloadManagerHost';
import DownloadManagerButton from '@/components/download/DownloadManagerButton';
import { registerDownloadTaskRunner, resetDownloadManager } from '@/utils/downloadManager';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';
import '@/i18n';

const testGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
testGlobals.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

beforeEach(() => {
  resetDownloadManager();
  registerDownloadTaskRunner(() => new Promise<void>(() => {}));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = undefined;
  container = undefined;
});

describe('download manager host', () => {
  it('never renders the entry itself, so the page only shows one button', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <MemoryRouter>
          <LazyMotion features={loadMotionFeatures} strict>
            <DownloadManagerHost />
            <DownloadManagerButton />
          </LazyMotion>
        </MemoryRouter>,
      );
    });

    // 宿主只负责弹窗和飞入动画；入口由 FloatingButtons 提供，重复渲染就会出现两个下载按钮
    expect(document.querySelectorAll('[data-download-manager-anchor]')).toHaveLength(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('opens the modal through the single entry', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(
        <MemoryRouter>
          <LazyMotion features={loadMotionFeatures} strict>
            <DownloadManagerHost />
            <DownloadManagerButton />
          </LazyMotion>
        </MemoryRouter>,
      );
    });

    const button = document.querySelector<HTMLButtonElement>('[data-download-manager-anchor]')!;
    await act(async () => button.click());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });
});
