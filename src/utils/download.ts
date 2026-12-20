/**
 * 谱面下载：并行抓音频、背景、谱面和视频，打包成 zip/adx 交给浏览器保存。
 *
 * 任务的生命周期（开始、进度、取消、重试）都在 downloadManager；
 * 这里只负责真正的请求和打包，模块加载时把执行器注册进去。
 */
import { endpoints } from '@/config/api';
import { stripTmpTags } from './richTextUtils';
import { enqueueDownload, registerDownloadTaskRunner, type DownloadTaskContext } from './downloadManager';
import type {
  DownloadFileKey,
  DownloadFileState,
  DownloadRequest,
  DownloadTask,
} from '@/types';

interface DownloadFile {
  key: DownloadFileKey;
  path: string;
  zipName: string;
  /** 缺少必需文件时整个下载失败；视频是可选的 */
  required: boolean;
}

const FILES: DownloadFile[] = [
  { key: 'track', path: '/track', zipName: 'track.mp3', required: true },
  { key: 'bg', path: '/image?fullImage=true', zipName: 'bg.jpg', required: true },
  // intent=download 让后端把这次请求记为主动下载（预览加载不带此参数）
  { key: 'chart', path: '/chart?intent=download', zipName: 'maidata.txt', required: true },
  { key: 'video', path: '/video', zipName: 'pv.mp4', required: false },
];

/** 造一个隐藏的 a 标签点一下，把 blob URL 交给浏览器的下载流程 */
function saveBlobFile(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.style.display = 'none';
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

/** 必需文件失败时取消剩下的请求；外部取消走 context.signal，两者合并成一个内部 signal */
async function runDownloadTask(task: DownloadTask, context: DownloadTaskContext): Promise<void> {
  // 打包和下载用的库只在真正下载时才加载，不占首屏体积
  const [{ default: JSZip }, { default: axios }] = await Promise.all([import('jszip'), import('axios')]);
  const zip = new JSZip();
  const prefix = endpoints.maichart.prefix(task.songId);

  const states: Record<DownloadFileKey, DownloadFileState> = { track: 'loading', bg: 'loading', chart: 'loading', video: 'loading' };
  const sizes: Record<DownloadFileKey, { loaded: number; total: number }> = {
    track: { loaded: 0, total: 0 },
    bg: { loaded: 0, total: 0 },
    chart: { loaded: 0, total: 0 },
    video: { loaded: 0, total: 0 },
  };

  const overallProgress = () => {
    let loaded = 0;
    let total = 0;
    for (const file of FILES) {
      if (states[file.key] === 'missing' || !sizes[file.key].total) continue;
      loaded += sizes[file.key].loaded;
      total += sizes[file.key].total;
    }
    return total ? loaded / total : undefined;
  };

  // 进度事件很密集，合并到下一帧再上报，避免每来一个 chunk 就重渲染一次管理器
  let scheduled: number | undefined;
  const report = () => {
    if (scheduled !== undefined) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = undefined;
      context.report({ ...states }, overallProgress());
    });
  };
  // 全部请求有结果后先把挂起的那一帧结算掉：否则它会在任务结束后才执行，
  // 把已经标记为完成的状态又覆盖回下载中
  const flushReport = () => {
    if (scheduled !== undefined) cancelAnimationFrame(scheduled);
    scheduled = undefined;
    context.report({ ...states }, overallProgress());
  };
  context.report({ ...states }, undefined);

  const abortAll = new AbortController();
  const forwardAbort = () => abortAll.abort();
  if (context.signal.aborted) abortAll.abort();
  else context.signal.addEventListener('abort', forwardAbort, { once: true });

  try {
    const fetchOne = async (file: DownloadFile): Promise<Blob | undefined> => {
      try {
        const response = await axios.get<Blob>(prefix + file.path, {
          responseType: 'blob',
          signal: abortAll.signal,
          onDownloadProgress: (event) => {
            if (event.total) sizes[file.key] = { loaded: event.loaded, total: event.total };
            report();
          },
        });
        states[file.key] = 'done';
        report();
        return response.data;
      } catch (error) {
        if (axios.isCancel(error)) {
          states[file.key] = 'missing';
        } else if (file.required) {
          states[file.key] = 'failed';
          // 必需文件失败后其他请求没有意义，直接取消
          abortAll.abort();
        } else {
          states[file.key] = 'missing';
        }
        report();
        return undefined;
      }
    };

    const results = await Promise.all(FILES.map(fetchOne));
    // 先把最后一帧进度结算掉，再决定成功还是失败
    flushReport();
    if (FILES.some((file, index) => file.required && results[index] === undefined)) {
      throw new Error('required file missing');
    }

    FILES.forEach((file, index) => {
      const blob = results[index];
      if (blob !== undefined) zip.file(file.zipName, blob);
    });

    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(new Blob([blob], { type: `application/${task.format}` }));
    saveBlobFile(url, `${task.title}.${task.format}`);
    // 交给浏览器之后过一会儿再释放，避免部分浏览器还没读完 blob 就被回收
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } finally {
    context.signal.removeEventListener('abort', forwardAbort);
  }
}

registerDownloadTaskRunner(runDownloadTask);

/**
 * 点下载按钮的入口：把任务交给下载管理器，并带上按钮位置用于飞入动画。
 * 立即返回，下载过程完全由管理器接管。
 */
export function requestDownload(request: DownloadRequest): string | undefined {
  return enqueueDownload({ ...request, title: stripTmpTags(request.title) || request.title });
}
