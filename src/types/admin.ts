/**
 * 管理后台与活动申请的类型，对应后端 api/admin/* 和 api/event/applications。
 */

import type { Event } from './event';
import type { UserGroup } from './user';

/** 后端返回的全部用户组，按界面上的排列顺序；administrator 权限最大，放在最前。 */
export const USER_GROUPS: readonly UserGroup[] = ['administrator', 'eventOrganizer'];

/** 账号所属的用户组（OnlineUserGroups）；管理员包含全部组。 */
export interface UserGroupsInfo {
  id: string;
  username: string;
  groups: UserGroup[];
}

export type AdminUserState = 'ok' | 'pendingVerification' | 'banned';

/** 封禁记录；expiresAt 为 null 表示永久。 */
export interface UserBan {
  reason: string | null;
  bannedAt: string;
  expiresAt: string | null;
  bannedBy: string;
}

/** 管理员看到的账号（OnlineAdminUser），不含密码。 */
export interface AdminUser {
  id: string;
  username: string;
  nickname: string;
  email: string | null;
  introduction: string | null;
  state: AdminUserState;
  joinDate: string;
  groups: UserGroup[];
  /** 封禁记录功能上线前封禁的账号为 null。 */
  ban: UserBan | null;
}

export type EventApplicationKind = 'create' | 'update';
export type EventApplicationStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export const EVENT_APPLICATION_STATUSES: readonly EventApplicationStatus[] = ['pending', 'approved', 'rejected', 'withdrawn'];

/** 主办方提交的活动申请（OnlineEventApplication）；批准后 event 才会发布。 */
export interface EventApplication {
  id: string;
  kind: EventApplicationKind;
  status: EventApplicationStatus;
  /** 拟发布的活动。 */
  event: Event;
  applicantId: string;
  applicantUsername: string;
  submittedAt: string;
  updatedAt: string;
  reviewerId: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}
