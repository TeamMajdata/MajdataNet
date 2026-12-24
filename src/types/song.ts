/**
 * 歌曲相关类型定义
 */

import type { UserBrief } from './user';

/** 列表、推荐及成绩详情中的 OnlineMaiChart。 */
export interface OnlineMaiChart {
  id: string;
  title: string;
  artist: string;
  uploader: string;
  designer: string;
  description: string;
  levels: (string | null)[];
  tags: string[];
  publicTags: string[];
  hash: string;
  timestamp: string;
}

/** 单曲详情和 info 的 metadata 包含上传者 ID 与已接受的合作署名。 */
export interface SongSummary extends OnlineMaiChart {
  uploaderID: string;
  coauthors?: UserBrief[];
}

export interface OnlineChartResource {
  url: string;
  md5: string;
  sha256: string;
  length: number;
}

export type OnlineChartResources = Record<'maidata' | 'track' | 'video' | 'coverArt' | 'thumbnail', OnlineChartResource | null>;

/** GET maichart/{chartId}/info 的响应，也是 POST maichart/info 的数组元素。 */
export interface OnlineChartInfo {
  metadata: SongSummary;
  resources: OnlineChartResources;
  levelHashes: (string | null)[];
}

export interface ChartChangesResponse {
  to: string;
  /** false 时 changes 为空，需要全量刷新。 */
  isComplete: boolean;
  changes: {
    chartId: string;
    /** 0 新增，1 修改，2 删除。 */
    kind: 0 | 1 | 2;
    changedAt: string;
    /** 未变化的键省略，已删除的资源值为 null。 */
    resources: Partial<OnlineChartResources> | null;
    metadata: Partial<Pick<SongSummary, 'tags' | 'publicTags' | 'uploader'>> | null;
  }[];
}

// 歌曲接口
export interface Song {
  id: string;
  title: string;
  artist: string;
  uploader: string;
  designer: string;
  levels: string[];
  hash: string;
  /** 上传时间（ISO 字符串）；列表接口会返回 */
  timestamp?: string;
}
