import { describe, expect, it } from 'vitest';
import type { Event, EventApplication, EventApplicationStatus } from '@/types';
import { applicationsOfStatus, changedEventFields, countByStatus } from '@/utils/eventApplication';

const event: Event = {
  id: 'mmfc15', type: 'space', asset: 'MMFC15', imageKey: 'EventImages/0123456789abcdef0123456789abcdef.webp', alt: 'MMFC 15', title: 'MMFC 15',
  category: 2, createDate: '2026-10-31T16:00:00Z', endDate: '2026-12-01T15:59:59.999Z', description: '',
};

function application(id: string, status: EventApplicationStatus, submittedAt: string): EventApplication {
  return {
    id, kind: 'create', status, event, applicantId: 'u1', applicantUsername: 'bob', submittedAt, updatedAt: submittedAt,
    reviewerId: null, reviewedAt: null, reviewNote: null,
  };
}

describe('changedEventFields', () => {
  it('finds nothing in an identical event', () => {
    expect(changedEventFields(event, { ...event })).toEqual([]);
  });

  it('lists the changed fields in the order of the form', () => {
    expect(changedEventFields(event, { ...event, description: 'new', category: 3, title: 'Final', type: 'eventTag', asset: 'tag' }))
      .toEqual(['title', 'category', 'type', 'asset', 'description']);
  });

  it('compares times as instants, not as text', () => {
    expect(changedEventFields(event, { ...event, createDate: '2026-11-01T00:00:00+08:00', endDate: '2026-12-01T23:59:59.999+08:00' })).toEqual([]);
    expect(changedEventFields(event, { ...event, endDate: '2026-12-02T15:59:59.999Z' })).toEqual(['endDate']);
  });

  it('ignores the milliseconds the event form drops', () => {
    // 表单把 23:59:59.999 读成 23:59:59 再提交。
    expect(changedEventFields(event, { ...event, endDate: '2026-12-01T23:59:59+08:00' })).toEqual([]);
    expect(changedEventFields(event, { ...event, endDate: '2026-12-01T23:59:58+08:00' })).toEqual(['endDate']);
  });

  it('notices a replaced banner', () => {
    expect(changedEventFields(event, { ...event, imageKey: 'EventImages/ffffffffffffffffffffffffffffffff.webp' })).toEqual(['imageKey']);
  });
});

describe('countByStatus', () => {
  it('counts every status and starts each at zero', () => {
    expect(countByStatus([])).toEqual({ pending: 0, approved: 0, rejected: 0, withdrawn: 0 });
    expect(countByStatus([
      application('a', 'pending', '2026-12-01T00:00:00Z'), application('b', 'pending', '2026-12-02T00:00:00Z'),
      application('c', 'withdrawn', '2026-12-03T00:00:00Z'),
    ])).toEqual({ pending: 2, approved: 0, rejected: 0, withdrawn: 1 });
  });

  it('ignores a status this version does not know', () => {
    expect(countByStatus([application('a', 'archived' as EventApplicationStatus, '2026-12-01T00:00:00Z')]))
      .toEqual({ pending: 0, approved: 0, rejected: 0, withdrawn: 0 });
  });
});

describe('applicationsOfStatus', () => {
  // 后端按提交时间倒序返回。
  const list = [
    application('newest', 'pending', '2026-12-03T00:00:00Z'), application('middle', 'approved', '2026-12-02T00:00:00Z'),
    application('older', 'approved', '2026-12-01T12:00:00Z'), application('oldest', 'pending', '2026-12-01T00:00:00Z'),
  ];
  const ids = (status: EventApplicationStatus | 'all') => applicationsOfStatus(list, status).map((item) => item.id);

  it('puts the pending applications that have waited longest first', () => {
    expect(ids('pending')).toEqual(['oldest', 'newest']);
  });

  it('keeps the order of the backend for the other statuses and for all', () => {
    expect(ids('approved')).toEqual(['middle', 'older']);
    expect(ids('all')).toEqual(['newest', 'middle', 'older', 'oldest']);
    expect(ids('rejected')).toEqual([]);
  });

  it('leaves the list it was given untouched', () => {
    applicationsOfStatus(list, 'pending');
    expect(list.map((item) => item.id)).toEqual(['newest', 'middle', 'older', 'oldest']);
  });
});
