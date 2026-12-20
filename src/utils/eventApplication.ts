import type { Event, EventApplication, EventApplicationStatus } from '@/types';

/** 申请里可能改动的活动字段，按界面上列出的顺序。 */
export const EVENT_DIFF_FIELDS = ['title', 'category', 'type', 'asset', 'imageKey', 'alt', 'createDate', 'endDate', 'description'] as const;
export type EventDiffField = typeof EVENT_DIFF_FIELDS[number];

/** 审核备注的长度上限，与后端一致。 */
export const REVIEW_NOTE_MAX_LENGTH = 500;

/** 时间所在的那一秒；读不出来的时间为 NaN。 */
function secondOf(value: string): number {
  return Math.floor(Date.parse(value) / 1000);
}

/**
 * 修改申请相对于已上线活动改了哪些字段。
 * 时间按时刻比较，精确到秒：同一时刻的不同写法（时区）不算改动；活动表单只编辑到秒，
 * 所以原活动结束时间里的毫秒（例如 23:59:59.999）在提交申请时被去掉也不算改动。
 */
export function changedEventFields(current: Event, proposed: Event): EventDiffField[] {
  return EVENT_DIFF_FIELDS.filter((field) => {
    if (field === 'createDate' || field === 'endDate') return secondOf(current[field]) !== secondOf(proposed[field]);
    return current[field] !== proposed[field];
  });
}

/** 各状态的申请数量。 */
export function countByStatus(applications: readonly EventApplication[]): Record<EventApplicationStatus, number> {
  const counts: Record<EventApplicationStatus, number> = { pending: 0, approved: 0, rejected: 0, withdrawn: 0 };
  for (const application of applications) {
    if (application.status in counts) counts[application.status] += 1;
  }
  return counts;
}

/**
 * 某个状态的申请，按处理顺序排列：待审批的先提交的在前（先到先审），其余保持后端的顺序（新的在前）。
 * status 为 'all' 时返回全部。
 */
export function applicationsOfStatus(applications: readonly EventApplication[], status: EventApplicationStatus | 'all'): EventApplication[] {
  if (status === 'all') return [...applications];
  const matched = applications.filter((application) => application.status === status);
  return status === 'pending' ? matched.sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt)) : matched;
}

/** 申请状态的文案 key，申请卡片和筛选按钮共用。 */
export const EVENT_APPLICATION_STATUS_LABEL_KEYS = {
  pending: 'event/EventApplications.StatusPending',
  approved: 'event/EventApplications.StatusApproved',
  rejected: 'event/EventApplications.StatusRejected',
  withdrawn: 'event/EventApplications.StatusWithdrawn',
} as const satisfies Record<EventApplicationStatus, string>;
