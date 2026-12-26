import { describe, expect, it } from 'vitest';
import { endpoints } from '@/config/api';

describe('endpoints.maiscore', () => {
  it('escapes the best score or individual play ID as one path segment', () => {
    expect(endpoints.maiscore.byId('a/b c?d')).toBe('/api3/api/maiscore/by-id/a%2Fb%20c%3Fd');
  });

  it('builds the chart leaderboard by chart id', () => {
    expect(endpoints.maiscore.chartLeaderboard('3f2504e0-4f89-11d3-9a0c-0305e82c3301'))
      .toBe('/api3/api/maiscore/leaderboard/chart/by-id/3f2504e0-4f89-11d3-9a0c-0305e82c3301');
  });

  it('builds the level leaderboard by level hash', () => {
    const levelHash = '0123456789abcdef'.repeat(4);
    expect(endpoints.maiscore.levelLeaderboard(levelHash))
      .toBe(`/api3/api/maiscore/leaderboard/chart/by-level/${levelHash}`);
  });

  it('escapes the level hash as a single path segment', () => {
    expect(endpoints.maiscore.levelLeaderboard('a/b c?d'))
      .toBe('/api3/api/maiscore/leaderboard/chart/by-level/a%2Fb%20c%3Fd');
  });
});

describe('mmfcapi routes', () => {
  it('keeps score submissions separate from leaderboard queries', () => {
    expect(endpoints.maiscore.submitLevel('a/b')).toBe('/api3/api/maiscore/level/a%2Fb');
    expect(endpoints.maichart.submitScore('a/b')).toBe('/api3/api/maichart/a%2Fb/score');
  });

  it('escapes score filters and uses the current history route', () => {
    const { maiscore } = endpoints;
    expect(maiscore.chartScoreSums('a/b', 1, 10)).toBe('/api3/api/maiscore/sum/chart/by-id/a%2Fb?page=1&pageSize=10');
    expect(maiscore.chartScoreSumsByHash('u/+x==')).toBe('/api3/api/maiscore/sum/chart/by-hash/u%2F%2Bx%3D%3D?page=0&pageSize=30');
    expect(maiscore.userScoreSum('id')).toBe('/api3/api/maiscore/sum/user/by-id/id');
    expect(maiscore.userScoreSumByUsername('a b')).toBe('/api3/api/maiscore/sum/user/by-username/a%20b');
    expect(maiscore.heatmap('a&b', 30)).toBe('/api3/api/maiscore/history/heatmap?userId=a%26b&days=30');
  });

  it('keeps timezone offsets and base64 values intact', () => {
    const from = '2026-01-01T08:00:00+08:00';
    const to = '2026-01-02T00:00:00Z';
    expect(endpoints.maichart.chartInfo('a/b')).toBe('/api3/api/maichart/a%2Fb/info');
    expect(endpoints.maichart.changes(from)).toBe('/api3/api/maichart/changes?from=2026-01-01T08%3A00%3A00%2B08%3A00');
    expect(endpoints.maichart.changes(from, to)).toBe(endpoints.maichart.changes(from) + '&to=2026-01-02T00%3A00%3A00Z');
    expect(endpoints.recommend.song('u/+x==')).toBe('/api3/api/recommend/song?hash=u%2F%2Bx%3D%3D&limit=20');
  });

  it('supports message cursors, private messages, read receipts and admin actions', () => {
    const { messages, admin } = endpoints;
    expect(messages.list()).toBe('/api3/api/messages?limit=20');
    expect(messages.list(10, 'a&b')).toBe('/api3/api/messages?limit=10&before=a%26b');
    expect(messages.private('a/b')).toBe('/api3/api/messages/private/a%2Fb');
    expect(messages.read('a/b')).toBe('/api3/api/messages/a%2Fb/read');
    expect(admin.broadcast).toBe('/api3/api/admin/messages/broadcast');
    expect(admin.notification('a/b')).toBe('/api3/api/admin/messages/notifications/a%2Fb');
    expect(admin.eventApplication('a/b')).toBe('/api3/api/admin/event/applications/a%2Fb');
    expect(admin.userGroups('a/b')).toBe('/api3/api/admin/users/a%2Fb/groups');
  });

  it('distinguishes sessions, server info and the non-deprecated ping endpoint', () => {
    expect(endpoints.account.sessions).toBe('/api3/api/account/sessions');
    expect(endpoints.info).toBe('/api3/api/info');
    expect(endpoints.ping).toBe('/api3/api/Ping');
  });
});
