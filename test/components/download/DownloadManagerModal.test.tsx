import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LazyMotion } from 'framer-motion';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import DownloadManagerModal from '@/components/download/DownloadManagerModal';
import {
  enqueueDownload,
  getDownloadManagerState,
  openDownloadManager,
  registerDownloadTaskRunner,
  resetDownloadManager,
  setDownloadFormat,
} from '@/utils/downloadManager';
import { loadMotionFeatures } from '@/utils/loadMotionFeatures';
import '@/i18n';

const testGlobals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean };
testGlobals.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
let container: HTMLDivElement | undefined;

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(
      <LazyMotion features={loadMotionFeatures} strict>
        <DownloadManagerModal />
      </LazyMotion>,
    );
  });
}

const text = () => document.body.textContent ?? '';

beforeEach(() => {
  resetDownloadManager();
  setDownloadFormat('zip');
  // 下载停在进行中，方便断言列表状态
  registerDownloadTaskRunner(() => new Promise<void>(() => {}));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = undefined;
  container = undefined;
});

describe('download manager modal', () => {
  it('shows the empty state before the first download', async () => {
    mount();
    await act(async () => openDownloadManager());

    expect(text()).toContain('下载管理器');
    expect(text()).toContain('还没有下载任务');
  });

  it('lists a running task and switches the format used by later downloads', async () => {
    enqueueDownload({ songId: 'song-1', title: '测试谱面' });
    mount();
    await act(async () => openDownloadManager());

    expect(text()).toContain('测试谱面');
    expect(text()).toContain('正在下载');

    const radios = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
    expect(radios().find((button) => button.textContent === 'ZIP')?.getAttribute('aria-checked')).toBe('true');

    const adx = radios().find((button) => button.textContent === 'ADX')!;
    await act(async () => adx.click());

    expect(getDownloadManagerState().format).toBe('adx');
    expect(radios().find((button) => button.textContent === 'ADX')?.getAttribute('aria-checked')).toBe('true');
  });

  it('cancels a running download from the row action', async () => {
    enqueueDownload({ songId: 'song-2', title: 'Cancel me' });
    mount();
    await act(async () => openDownloadManager());

    const cancel = document.querySelector<HTMLButtonElement>('button[aria-label="取消"]')!;
    await act(async () => cancel.click());

    expect(getDownloadManagerState().tasks[0].status).toBe('canceled');
    expect(text()).toContain('已取消');
  });
});
