/**
 * 成绩相关类型定义
 */

import type { JudgeDetail, JudgeInfo, PlaybackRecord } from '@majdata/majview/replay';
import type { ComboState } from './enums';
import type { OnlineMaiChart } from './song';
import type { UserBrief, UserInfo } from './user';

interface Accuracy {
  dx: number;
  classic: number;
}

/** 可随成绩提交本局录制，userAgent 来自 HTTP 请求头。 */
interface ScoreSubmission {
  acc?: Partial<Accuracy>;
  dxScore?: number;
  comboState?: ComboState;
  playback_record?: PlaybackRecord | null;
}

export interface LevelScoreRequest extends ScoreSubmission {
  chartId: string;
}

/** POST maiscore/level/{levelHash} 返回最佳成绩和本次游玩的 ID。 */
export interface LevelScoreResponse {
  id: string;
  play_record_id: string;
}

export interface ChartScoreRequest extends ScoreSubmission {
  hash: string;
  chartLevel: number;
}

/** 可按位组合。首次建立最佳成绩通常为 31，迁移后的记录不一定包含 Initial。 */
export const ScoreModificationType = {
  DXAccuracy: 1,
  ClassicAccuracy: 2,
  DXScore: 4,
  ComboState: 8,
  Initial: 16,
} as const;

export interface ScoreModification {
  /** 这一次游玩的成绩 ID，同时用于查询单次成绩和回放。 */
  play_record_id: string;
  type: number;
  hasRecord: boolean;
}

interface BestScoreHistory {
  /** 最佳成绩 ID，不能直接用于回放。旧版列表可能不提供历史字段。 */
  id?: string;
  /** 按更新顺序排列。早期成绩可能没有可追溯的游玩，返回空数组。 */
  modifications?: ScoreModification[];
}

interface ScoreDetailsBase {
  id: string;
  playerId: string;
  levelHash: string;
  chartId: string;
  acc: Accuracy;
  dxScore: number;
  comboState: number;
  timestamp: string;
  userAgent?: string | null;
}

export interface BestScoreDetails extends ScoreDetailsBase {
  modifications: ScoreModification[];
  hasRecord?: never;
}

export interface PlayScoreDetails extends ScoreDetailsBase {
  hasRecord: boolean;
  /** 单次成绩才有各类音符的判定分布。旧记录可能没有上传。 */
  detail?: Partial<Record<keyof JudgeDetail, Partial<JudgeInfo>>> | null;
  judge_style?: number | null;
  modifications?: never;
}

/** GET maiscore/by-id/{scoreId}。只有单次成绩的 id 才能标识回放。 */
export type ScoreDetails = BestScoreDetails | PlayScoreDetails;

/** 单曲榜与难度榜共用的 ScoreSummary。 */
export interface ChartScore extends BestScoreHistory {
  player: UserInfo;
  acc: number;
  comboState: ComboState | number;
  timestamp: string;
  /** 最近一次刷新任意最佳值的客户端，旧版响应可能没有该字段。 */
  userAgent?: string | null;
}

/** GET maiscore/leaderboard/chart/by-id/{chartId} 的响应 */
export interface ChartLeaderboardResponse {
  hash: string;
  /** 固定 7 项，下标为难度序号；没有 inote 的难度为 null */
  levelHashes: (string | null)[];
  /** 共 8 项，scores[level] 为该难度（按其 level hash 查询）的榜单；最后一项恒为空数组 */
  scores: ChartScore[][];
}

/** GET maiscore/leaderboard/chart/by-level/{levelHash} 的响应；没有成绩时 scores 为空数组 */
export interface LevelLeaderboardResponse {
  levelHash: string;
  scores: ChartScore[];
}

// 成绩数据接口
export interface ScoreData {
  username: string;
  userId: string;
  acc: Accuracy;
  /** 玩家资料；账号已删除时为 null，旧版后端不返回。 */
  player?: UserBrief | null;
}

// 最近游玩数据接口
export interface RecentPlayedData {
  /** 单次成绩 ID，旧版最近游玩列表可能不提供。 */
  id?: string;
  hasRecord?: boolean;
  chartId: string;
  title: string;
  artist: string;
  uploader: string;
  designer: string;
  level: number;
  difficulty: string;
  acc: number;
  comboState: ComboState | number;
  timestamp?: string; // 最后游玩时间（可选）
  /** 本次游玩的客户端，不一定是刷新最佳成绩的客户端。 */
  userAgent?: string | null;
}

/** 个人成绩与 B50 的 OnlineMaiScore。 */
export interface Score extends BestScoreHistory {
  acc: Accuracy;
  dxScore: number;
  comboState: ComboState | number;
  chartLevel: number;
  hash: string;
  /**
   * 该难度的 level hash（64 位小写 hex），成绩按它唯一。
   * 迁移期间查不到谱面 metadata 的旧成绩没有这个字段（缺失或为 null），旧版后端也不返回。
   */
  levelHash?: string | null;
  chartInfo: OnlineMaiChart;
  timestamp: string; // 最后游玩时间
  /** 最近一次刷新任意最佳值的客户端，可能早于 timestamp。 */
  userAgent?: string | null;
}

export interface ScoreSumResponse {
  geneTime: string;
  players: ScoreData[];
}

export interface PlayHistoryHeatmap {
  /** 全部历史游玩次数，daily 仅含查询窗口内有游玩的 UTC 日期。 */
  total: number;
  daily: { date: string; count: number }[];
}
