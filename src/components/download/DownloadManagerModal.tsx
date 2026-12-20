import { useTranslation } from 'react-i18next';
import { LuCheck, LuDownload, LuLoaderCircle, LuMinus, LuRefreshCw, LuTrash2, LuX } from 'react-icons/lu';
import Modal from '@/components/ui/Modal';
import {
  cancelDownload,
  clearFinishedDownloads,
  closeDownloadManager,
  removeDownload,
  retryDownload,
  setDownloadFormat,
  useDownloadManager,
} from '@/utils/downloadManager';
import type { DownloadFileKey, DownloadTask } from '@/types';

const FORMATS = ['zip', 'adx'] as const;

const FILE_KEYS: DownloadFileKey[] = ['track', 'bg', 'chart', 'video'];

const FILE_LABEL_KEYS = {
  track: 'shared/Download.FileTrack',
  bg: 'shared/Download.FileBg',
  chart: 'shared/Download.FileChart',
  video: 'shared/Download.FileVideo',
} as const;

const STATUS_LABEL_KEYS = {
  downloading: 'shared/Download.Downloading',
  done: 'shared/Download.Done',
  failed: 'shared/Download.Failed',
  canceled: 'shared/DownloadManager.Canceled',
} as const;

const ACTION_BUTTON_CLASS = 'grid place-items-center bg-white/[0.03] hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-lg w-8 h-8 text-white/50 hover:text-white transition-colors cursor-pointer shrink-0';

/** 一条下载任务：封面、状态、进度、四个文件的状态和操作按钮 */
function DownloadTaskRow({ task }: { task: DownloadTask }) {
  const { t } = useTranslation();
  const downloading = task.status === 'downloading';
  const percent = task.progress === undefined ? undefined : Math.round(task.progress * 100);
  const statusTone = downloading
    ? 'text-blue-300'
    : task.status === 'done'
      ? 'text-emerald-300'
      : task.status === 'failed'
        ? 'text-red-300'
        : 'text-white/45';

  return (
    <li className="flex gap-3 px-4 sm:px-5 py-3.5 border-white/[0.06] border-t first:border-t-0">
      <img
        src={task.coverUrl}
        alt=""
        className="bg-white/5 rounded-lg w-12 h-12 object-cover shrink-0"
        loading="lazy"
        draggable={false}
      />

      <div className="flex flex-col flex-1 gap-1.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <p className="flex-1 m-0 min-w-0 font-medium text-white text-sm truncate">{task.title}</p>
          <span className="bg-white/[0.06] px-1.5 rounded text-[0.65rem] text-white/50 font-semibold uppercase shrink-0">
            {task.format}
          </span>
          {downloading && percent !== undefined && (
            <span className="text-white/50 text-xs tabular-nums shrink-0">{percent}%</span>
          )}
        </div>

        <span className={`text-xs ${statusTone}`}>{t(STATUS_LABEL_KEYS[task.status])}</span>

        {downloading && (
          <div
            role="progressbar"
            aria-label={task.title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="bg-white/10 rounded-full h-1 overflow-hidden"
          >
            {percent === undefined ? (
              <div className="download-progress-indeterminate bg-blue-400 rounded-full w-1/3 h-full" />
            ) : (
              <div
                className="bg-blue-400 rounded-full h-full transition-[width] duration-200"
                style={{ width: `${percent}%` }}
              />
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {FILE_KEYS.map((key) => {
            const state = task.files[key];
            const tone = state === 'done'
              ? 'text-emerald-300 bg-emerald-400/10'
              : state === 'failed'
                ? 'text-red-300 bg-red-400/10'
                : 'text-white/45 bg-white/[0.05]';
            return (
              <span key={key} className={`inline-flex items-center gap-1 px-1.5 rounded-md h-5 text-[0.7rem] ${tone}`}>
                {state === 'loading' && <LuLoaderCircle aria-hidden="true" className="w-3 h-3 animate-spin" />}
                {state === 'done' && <LuCheck aria-hidden="true" className="w-3 h-3" />}
                {state === 'failed' && <LuX aria-hidden="true" className="w-3 h-3" />}
                {state === 'missing' && <LuMinus aria-hidden="true" className="w-3 h-3" />}
                {t(FILE_LABEL_KEYS[key])}
              </span>
            );
          })}
        </div>
      </div>

      <div className="flex items-start gap-1 shrink-0">
        {downloading ? (
          <button
            type="button"
            onClick={() => cancelDownload(task.key)}
            aria-label={t('shared/DownloadManager.Cancel')}
            className={ACTION_BUTTON_CLASS}
          >
            <LuX aria-hidden="true" className="w-4 h-4" />
          </button>
        ) : (
          <>
            {(task.status === 'failed' || task.status === 'canceled') && (
              <button
                type="button"
                onClick={() => retryDownload(task.key)}
                aria-label={t('shared/DownloadManager.Retry')}
                className={ACTION_BUTTON_CLASS}
              >
                <LuRefreshCw aria-hidden="true" className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => removeDownload(task.key)}
              aria-label={t('shared/DownloadManager.Remove')}
              className={ACTION_BUTTON_CLASS}
            >
              <LuTrash2 aria-hidden="true" className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * 全局下载管理器：任务列表 + 下载格式。
 * 由 App 根部的 DownloadManagerHost 渲染，路由切换时不会卸载，状态也不会丢。
 */
export default function DownloadManagerModal() {
  const { t } = useTranslation();
  const { open, tasks, format } = useDownloadManager();
  const active = tasks.filter((task) => task.status === 'downloading').length;
  const finished = tasks.length - active;

  return (
    <Modal
      open={open}
      onClose={closeDownloadManager}
      labelledBy="download-manager-title"
      zIndexClass="z-[10000]"
      className="p-0 max-w-lg"
    >
      <div className="flex flex-col max-h-[min(82dvh,44rem)]">
        <header className="flex items-center gap-3 px-4 sm:px-5 py-4 border-white/10 border-b">
          <span className="place-items-center grid bg-blue-400/15 rounded-xl w-9 h-9 text-blue-300 shrink-0">
            <LuDownload aria-hidden="true" className="w-[18px] h-[18px]" />
          </span>
          <div className="flex-1 min-w-0">
            <h2 id="download-manager-title" className="m-0 font-semibold text-white! text-base! text-left!">
              {t('shared/DownloadManager.Title')}
            </h2>
            {active > 0 && (
              <p className="m-0 mt-0.5 text-white/45 text-xs truncate">
                {t('shared/DownloadManager.Active', { count: active })}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={closeDownloadManager}
            aria-label={t('shared/DownloadManager.Close')}
            className={ACTION_BUTTON_CLASS}
          >
            <LuX aria-hidden="true" className="w-4 h-4" />
          </button>
        </header>

        <section aria-label={t('shared/DownloadManager.Format')} className="px-4 sm:px-5 py-3 border-white/10 border-b">
          <div className="flex items-center justify-between gap-3">
            <span className="text-white/55 text-xs">{t('shared/DownloadManager.Format')}</span>
            <div
              role="radiogroup"
              aria-label={t('shared/DownloadManager.Format')}
              className="inline-flex bg-white/[0.04] p-0.5 border border-white/10 rounded-lg"
            >
              {FORMATS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={format === option}
                  onClick={() => setDownloadFormat(option)}
                  className={`px-3 rounded-md h-7 font-semibold text-xs transition-colors cursor-pointer ${
                    format === option ? 'bg-blue-400/20 text-blue-100' : 'text-white/50 hover:text-white'
                  }`}
                >
                  {option.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </section>

        {tasks.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-6 py-12 text-center">
            <LuDownload aria-hidden="true" className="mb-1 w-7 h-7 text-white/25" />
            <p className="m-0 font-medium text-white/70 text-sm">{t('shared/DownloadManager.Empty')}</p>
          </div>
        ) : (
          <ul className="flex-1 m-0 p-0 overflow-y-auto overscroll-contain list-none">
            {tasks.map((task) => <DownloadTaskRow key={task.key} task={task} />)}
          </ul>
        )}

        {finished > 0 && (
          <footer className="px-4 sm:px-5 py-2.5 border-white/10 border-t">
            <button
              type="button"
              onClick={clearFinishedDownloads}
              className="text-white/45 hover:text-white text-xs transition-colors cursor-pointer"
            >
              {t('shared/DownloadManager.ClearFinished')}
            </button>
          </footer>
        )}
      </div>
    </Modal>
  );
}
