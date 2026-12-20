import type { Event, EventApplication } from '@/types';

export const mmfc15: Event = {
  id: 'mmfc15', type: 'space', asset: 'MMFC15', imageKey: 'EventImages/0123456789abcdef0123456789abcdef.webp', alt: 'MMFC 15', title: 'MMFC 15',
  category: 2, createDate: '2026-10-31T16:00:00Z', endDate: '2099-12-01T15:59:59.999Z', description: '',
};

export const uploadedKey = 'EventImages/fedcba9876543210fedcba9876543210.webp';

/** 一份活动申请；默认是 bob 提交的、还在待审批的新建申请。 */
export function application(id: string, overrides: Partial<EventApplication> = {}): EventApplication {
  return {
    id, kind: 'create', status: 'pending', event: { ...mmfc15, id: `event-${id}`, title: `Event ${id}` },
    applicantId: 'id-bob', applicantUsername: 'bob', submittedAt: '2026-12-10T02:00:00Z', updatedAt: '2026-12-10T02:00:00Z',
    reviewerId: null, reviewedAt: null, reviewNote: null, ...overrides,
  };
}
