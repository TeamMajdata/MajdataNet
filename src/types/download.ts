/**
 * 下载相关的类型定义
 *
 * 下载任务由 downloadManager 统一管理：点击下载只是把任务放进管理器，
 * 真正的抓取由 download.ts 里注册的执行器完成。
 */

/** 打包格式：ZIP 通用包 / ADX AstroDX 谱面包（内容相同，只差扩展名和 MIME） */
export type DownloadFormat = 'zip' | 'adx';

export type DownloadFileKey = 'track' | 'bg' | 'chart' | 'video';

/** loading=请求中，done=已拿到，failed=必需文件失败，missing=可选文件缺失 */
export type DownloadFileState = 'loading' | 'done' | 'failed' | 'missing';

export type DownloadTaskStatus = 'downloading' | 'done' | 'failed' | 'canceled';

export interface DownloadTask {
  /** 任务唯一标识；同一首歌重复下载会产生新的任务并顶掉旧记录 */
  key: string;
  songId: string;
  title: string;
  /** 封面地址，飞向下载管理器图标的那张小图用它 */
  coverUrl: string;
  format: DownloadFormat;
  status: DownloadTaskStatus;
  files: Record<DownloadFileKey, DownloadFileState>;
  /** 0–1；服务器没给总大小时为 undefined */
  progress?: number;
  createdAt: number;
  finishedAt?: number;
  /** 只有下载中的任务有；取消时调用 */
  abort?: AbortController;
}

/** 触发下载的按钮在视口里的位置，飞入动画从这里起飞 */
export interface DownloadOrigin {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DownloadFlight {
  key: string;
  coverUrl: string;
  from: DownloadOrigin;
}

export interface DownloadRequest {
  songId: string;
  title: string;
  origin?: DownloadOrigin;
}
