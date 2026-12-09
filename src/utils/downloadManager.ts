/**
 * 下载管理器：全局的下载任务状态、弹窗开关和飞入动画。
 *
 * 状态放在模块级而不是某个页面里：路由切换时页面组件会卸载重建，
 * 但下载任务、进度和管理器弹窗都不受影响，相当于一个小型的全局 store。
 *
 * 真正的抓取/打包逻辑由 download.ts 在模块加载时注册进来（registerDownloadTaskRunner），
 * 这样这里只关心任务的生命周期：开始 → 上报进度 → 完成/失败/取消。
 */
import { useSyncExternalStore } from 'react';
import { endpoints } from '@/config/api';
import type {
  DownloadFileKey,
  DownloadFileState,
  DownloadFormat,
  DownloadFlight,
  DownloadOrigin,
  DownloadRequest,
  DownloadTask,
  DownloadTaskStatus,
} from '@/types';

/** 记住上次选的格式，下次默认用它；key 沿用旧版下载弹窗的存储键 */
export const DOWNLOAD_FORMAT_STORAGE_KEY = 'DownloadType';

/** 已结束的任务最多保留这么多条，再多就从最旧的开始丢 */
const MAX_FINISHED_TASKS = 20;

export interface DownloadManagerState {
  /** 新的在前 */
  tasks: DownloadTask[];
  open: boolean;
  /** 下一次下载使用的格式，同时是弹窗里选中的那一项 */
  format: DownloadFormat;
  /** 每加一，浮动图标弹一下，告诉用户“收到了” */
  pulse: number;
  /** 正在从按钮飞向浮动图标的小封面 */
  flights: DownloadFlight[];
}

export interface DownloadTaskContext {
  /** 外部点“取消”时触发；被抓取逻辑直接当作 axios 的 signal 用 */
  signal: AbortSignal;
  /** 上报四个文件的状态与整体进度（0–1，未知时传 undefined） */
  report(files: Record<DownloadFileKey, DownloadFileState>, progress?: number): void;
}

export type DownloadTaskRunner = (task: DownloadTask, context: DownloadTaskContext) => Promise<void>;

function emptyFiles(): Record<DownloadFileKey, DownloadFileState> {
  return { track: 'loading', bg: 'loading', chart: 'loading', video: 'loading' };
}

function readSavedFormat(): DownloadFormat {
  try {
    return localStorage.getItem(DOWNLOAD_FORMAT_STORAGE_KEY) === 'adx' ? 'adx' : 'zip';
  } catch {
    return 'zip';
  }
}

let state: DownloadManagerState = {
  tasks: [],
  open: false,
  format: readSavedFormat(),
  pulse: 0,
  flights: [],
};

const listeners = new Set<() => void>();

function publish(patch: Partial<DownloadManagerState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeDownloadManager(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDownloadManagerState(): DownloadManagerState {
  return state;
}

/** 组件里读下载状态；状态对象整体替换，任何进度更新都会触发重渲染 */
export function useDownloadManager(): DownloadManagerState {
  return useSyncExternalStore(subscribeDownloadManager, getDownloadManagerState, getDownloadManagerState);
}

function findTask(key: string): DownloadTask | undefined {
  return state.tasks.find((task) => task.key === key);
}

function patchTask(key: string, patch: Partial<DownloadTask>): void {
  if (!state.tasks.some((task) => task.key === key)) return;
  publish({ tasks: state.tasks.map((task) => (task.key === key ? { ...task, ...patch } : task)) });
}

// ---- 执行器注册 ----

let runner: DownloadTaskRunner | undefined;
/** 执行器还没注册就点了下载时先攒着，注册后立刻补跑 */
let waitingToStart: string[] = [];
/** 任务 key 里的自增部分，同一毫秒点两次也不会撞 */
let sequence = 0;
/**
 * 每个任务当前这一轮下载的 controller。
 * 取消后马上重试时，上一轮请求的 rejection 会晚到；靠它区分“这是哪一轮”，
 * 免得旧请求把新一轮的状态改掉。
 */
const activeRuns = new Map<string, AbortController>();

export function registerDownloadTaskRunner(next: DownloadTaskRunner): void {
  runner = next;
  const waiting = waitingToStart;
  waitingToStart = [];
  for (const key of waiting) void startTask(key);
}

async function startTask(key: string): Promise<void> {
  const task = findTask(key);
  // 排队期间可能已经被取消或删掉了
  if (!task || task.status !== 'downloading') return;
  if (!runner) {
    waitingToStart.push(key);
    return;
  }

  const controller = new AbortController();
  activeRuns.set(key, controller);
  const snapshot: DownloadTask = { ...task, abort: controller };
  patchTask(key, { files: emptyFiles(), progress: undefined, abort: controller });

  try {
    await runner(snapshot, {
      signal: controller.signal,
      report: (files, progress) => patchTask(key, { files, progress }),
    });
    finishTask(key, 'done', controller);
  } catch {
    // 被用户取消的请求失败不是“下载失败”
    finishTask(key, controller.signal.aborted ? 'canceled' : 'failed', controller);
  }
}

/** 只接受当前这一轮的结果；上一轮的晚到回调直接丢掉 */
function finishTask(key: string, status: DownloadTaskStatus, controller: AbortController): void {
  if (activeRuns.get(key) !== controller) return;
  activeRuns.delete(key);
  const task = findTask(key);
  if (!task) return;
  // 取消时已经标成 canceled，别让随后 rejected 的请求把它改回 failed
  if (task.status === 'canceled' && status !== 'canceled') return;
  patchTask(key, {
    status,
    finishedAt: Date.now(),
    progress: status === 'done' ? 1 : task.progress,
    abort: undefined,
  });
}

// ---- 对外操作 ----

function trimFinished(tasks: DownloadTask[]): DownloadTask[] {
  let finished = 0;
  return tasks.filter((task) => {
    if (task.status === 'downloading') return true;
    finished += 1;
    return finished <= MAX_FINISHED_TASKS;
  });
}

/** 点下载：建任务、放飞入动画并立刻开始；同一首歌正在下载时只让图标跳一下 */
export function enqueueDownload(request: DownloadRequest): string | undefined {
  const active = state.tasks.find(
    (task) => task.songId === request.songId && task.status === 'downloading',
  );
  if (active) {
    pulseDownloadManager();
    return active.key;
  }

  sequence += 1;
  const key = `${request.songId}:${Date.now()}:${sequence}`;
  const coverUrl = endpoints.maichart.image(request.songId);
  const task: DownloadTask = {
    key,
    songId: request.songId,
    title: request.title,
    coverUrl,
    format: state.format,
    status: 'downloading',
    files: emptyFiles(),
    createdAt: Date.now(),
  };

  // 同一首歌的旧记录直接换掉，列表里不会堆一串同名条目
  const others = state.tasks.filter((task) => task.songId !== request.songId);
  const flights = request.origin
    ? [...state.flights, { key, coverUrl, from: request.origin }]
    : state.flights;

  publish({ tasks: trimFinished([task, ...others]), flights });
  void startTask(key);
  return key;
}

export function cancelDownload(key: string): void {
  const task = findTask(key);
  if (!task || task.status !== 'downloading') return;
  task.abort?.abort();
  // 这一轮到此为止，后面 rejected 的请求不需要再回写状态
  activeRuns.delete(key);
  patchTask(key, { status: 'canceled', finishedAt: Date.now(), abort: undefined });
}

export function retryDownload(key: string): void {
  const task = findTask(key);
  if (!task || task.status === 'downloading') return;
  patchTask(key, { status: 'downloading', files: emptyFiles(), progress: undefined, finishedAt: undefined });
  void startTask(key);
}

export function removeDownload(key: string): void {
  const task = findTask(key);
  if (!task) return;
  task.abort?.abort();
  activeRuns.delete(key);
  publish({ tasks: state.tasks.filter((item) => item.key !== key) });
}

export function clearFinishedDownloads(): void {
  publish({ tasks: state.tasks.filter((task) => task.status === 'downloading') });
}

export function setDownloadFormat(format: DownloadFormat): void {
  if (format === state.format) return;
  try {
    localStorage.setItem(DOWNLOAD_FORMAT_STORAGE_KEY, format);
  } catch {
    // 存不了也不影响这次会话里的选择
  }
  publish({ format });
}

// ---- 弹窗与动画 ----

export function openDownloadManager(): void {
  if (!state.open) publish({ open: true });
}

export function closeDownloadManager(): void {
  if (state.open) publish({ open: false });
}

export function toggleDownloadManager(): void {
  publish({ open: !state.open });
}

export function dismissDownloadFlight(key: string): void {
  if (!state.flights.some((flight) => flight.key === key)) return;
  publish({ flights: state.flights.filter((flight) => flight.key !== key) });
}

export function pulseDownloadManager(): void {
  publish({ pulse: state.pulse + 1 });
}

export function downloadOriginFrom(element: Element | null | undefined): DownloadOrigin | undefined {
  const rect = element?.getBoundingClientRect();
  if (!rect || rect.width === 0 || rect.height === 0) return undefined;
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}

/** 单元测试用：清空任务、弹窗和动画，保留格式偏好 */
export function resetDownloadManager(): void {
  waitingToStart = [];
  activeRuns.clear();
  state = { tasks: [], open: false, format: state.format, pulse: 0, flights: [] };
  for (const listener of listeners) listener();
}
