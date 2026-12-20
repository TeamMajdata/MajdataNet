import { beforeEach, describe, expect, it } from 'vitest';
import {
  DOWNLOAD_FORMAT_STORAGE_KEY,
  cancelDownload,
  clearFinishedDownloads,
  dismissDownloadFlight,
  enqueueDownload,
  getDownloadManagerState,
  registerDownloadTaskRunner,
  removeDownload,
  resetDownloadManager,
  retryDownload,
  setDownloadFormat,
} from '@/utils/downloadManager';
import type { DownloadTask, DownloadTaskContext } from '@/utils/downloadManager';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 手动控制完成时机的执行器：想在中途断言任务状态时用 */
function useManualRunner() {
  const pending: { task: DownloadTask; context: DownloadTaskContext; resolve: () => void; reject: (error: unknown) => void }[] = [];
  registerDownloadTaskRunner((task, context) => new Promise<void>((resolve, reject) => {
    pending.push({ task, context, resolve, reject });
  }));
  return pending;
}

const tasks = () => getDownloadManagerState().tasks;

beforeEach(() => {
  resetDownloadManager();
  localStorage.clear();
  setDownloadFormat('zip');
  registerDownloadTaskRunner(async () => {});
});

describe('download manager', () => {
  it('shows a new task immediately and finishes it after the runner resolves', async () => {
    const pending = useManualRunner();
    const key = enqueueDownload({ songId: 'song-1', title: 'Song', origin: { x: 10, y: 20, width: 30, height: 40 } });

    expect(key).toBeTruthy();
    expect(tasks()).toHaveLength(1);
    expect(tasks()[0]).toMatchObject({ songId: 'song-1', title: 'Song', status: 'downloading', format: 'zip' });
    // 飞入动画用的起点也记下来了
    expect(getDownloadManagerState().flights).toEqual([
      { key, coverUrl: expect.stringContaining('song-1'), from: { x: 10, y: 20, width: 30, height: 40 } },
    ]);

    pending[0].context.report({ track: 'done', bg: 'done', chart: 'loading', video: 'missing' }, 0.5);
    expect(tasks()[0].files.chart).toBe('loading');
    expect(tasks()[0].progress).toBe(0.5);

    pending[0].resolve();
    await flush();
    expect(tasks()[0]).toMatchObject({ status: 'done', progress: 1 });
  });

  it('does not stack tasks when the same song is clicked twice while downloading', async () => {
    useManualRunner();
    const first = enqueueDownload({ songId: 'song-dup', title: 'Dup' });
    const second = enqueueDownload({ songId: 'song-dup', title: 'Dup' });

    expect(second).toBe(first);
    expect(tasks()).toHaveLength(1);
    // 重复点击只让图标跳一下
    expect(getDownloadManagerState().pulse).toBe(1);
  });

  it('marks a task failed and can retry it', async () => {
    let attempts = 0;
    registerDownloadTaskRunner(async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('boom');
    });

    enqueueDownload({ songId: 'song-fail', title: 'Fail' });
    await flush();
    expect(tasks()[0].status).toBe('failed');

    retryDownload(tasks()[0].key);
    await flush();
    expect(tasks()[0].status).toBe('done');
    expect(attempts).toBe(2);
  });

  it('stays canceled even if the aborted request rejects afterwards', async () => {
    const pending = useManualRunner();
    enqueueDownload({ songId: 'song-cancel', title: 'Cancel' });

    cancelDownload(tasks()[0].key);
    expect(tasks()[0].status).toBe('canceled');

    pending[0].reject(new Error('aborted'));
    await flush();
    expect(tasks()[0].status).toBe('canceled');
  });

  it('ignores the late rejection of the previous run after a retry', async () => {
    const pending = useManualRunner();
    enqueueDownload({ songId: 'song-race', title: 'Race' });
    const key = tasks()[0].key;

    cancelDownload(key);
    retryDownload(key);
    expect(tasks()[0].status).toBe('downloading');

    // 上一轮的请求这时候才失败，不能把新一轮标成已取消
    pending[0].reject(new Error('aborted'));
    await flush();
    expect(tasks()[0].status).toBe('downloading');

    pending[1].resolve();
    await flush();
    expect(tasks()[0].status).toBe('done');
  });

  it('remembers the picked format and applies it to the next tasks', () => {
    setDownloadFormat('adx');
    expect(localStorage.getItem(DOWNLOAD_FORMAT_STORAGE_KEY)).toBe('adx');

    enqueueDownload({ songId: 'song-adx', title: 'Adx' });
    expect(tasks()[0].format).toBe('adx');
  });

  it('replaces the previous record of the same song and keeps the list tidy', async () => {
    const first = enqueueDownload({ songId: 'song-same', title: 'Same' });
    await flush();

    const second = enqueueDownload({ songId: 'song-same', title: 'Same' });
    expect(second).not.toBe(first);
    expect(tasks().filter((task) => task.songId === 'song-same')).toHaveLength(1);
  });

  it('removes single tasks and clears only finished ones', async () => {
    const done = enqueueDownload({ songId: 'song-done', title: 'Done' });
    await flush();

    removeDownload(done!);
    expect(tasks()).toHaveLength(0);

    const finished = enqueueDownload({ songId: 'song-old', title: 'Old' });
    await flush();
    useManualRunner();
    const active = enqueueDownload({ songId: 'song-new', title: 'New' });

    clearFinishedDownloads();
    expect(tasks().map((task) => task.key)).toEqual([active]);
    expect(finished).not.toBe(active);
  });

  it('drops the flight once the animation reports arrival', () => {
    const key = enqueueDownload({ songId: 'song-fly', title: 'Fly', origin: { x: 0, y: 0, width: 10, height: 10 } });
    dismissDownloadFlight(key!);
    expect(getDownloadManagerState().flights).toHaveLength(0);
  });
});
