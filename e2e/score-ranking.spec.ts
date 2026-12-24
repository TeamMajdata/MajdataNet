import { expect, test } from '@playwright/test';

const chart = {
  id: '00000000-0000-4000-8000-000000000001', title: 'Starlight', artist: 'Aster',
  uploader: 'Test', designer: 'Test', levels: ['', '', '', '12', '14', '', ''],
  hash: 'test', tags: [], publicTags: [], timestamp: '2026-10-10T00:00:00Z',
};

const scores = [
  ['Akari', 101, 4, 'MajdataPlay/2.1 (Windows NT 10.0; Win64; x64)'],
  ['悠久の星空', 100.125, 2, 'MajdataPlay Android/2.1'],
  ['Luna', 99.985, 1, 'MajdataPlay/2.1 (OSXPlayer)'],
  ['ThisIsAnExtraLongPlayerName', 98.4, 0, 'MajdataPlay Linux/2.1'],
  ['海月', 97.1, 1, 'MajdataPlay iOS/2.1'],
  ['Echo', 95.5, 0, null],
  ['Rain', 78.5, 0, 'MajdataPlay/2.1 (Linux; Android 14)'],
] as const;

for (const size of ['desktop', 'mobile']) {
  test(`${size}: platform icons line up before combo badges across different names and results`, async ({ page }) => {
    await page.route('**/*', route => {
      const { hostname, pathname } = new URL(route.request().url());
      if (hostname !== '127.0.0.1') return route.abort();
      if (!pathname.startsWith('/api3/')) return route.continue();
      if (pathname.endsWith('/summary')) return route.fulfill({ json: chart });
      if (pathname.endsWith('/image')) return route.fulfill({ path: 'public/events/tsuki.jpg' });
      if (pathname.includes('/avatar/')) return route.fulfill({ path: 'public/salt.webp' });
      if (pathname.includes('/leaderboard/chart/by-id/')) {
        const entries = scores.map(([username, acc, comboState, userAgent]) => ({
          player: { username, avatarId: 'default' }, acc, comboState, userAgent, timestamp: chart.timestamp,
        }));
        return route.fulfill({ json: { hash: chart.hash, scores: [[], [], [], [], entries, [], [], []] } });
      }
      if (pathname.endsWith('/interactsum')) return route.fulfill({ json: { plays: 7, score: 1, comments: 0, myVote: 0 } });
      if (pathname.endsWith('/comments')) return route.fulfill({ json: { items: [], total: 0, pageSize: 10 } });
      return route.fulfill({ status: 404 });
    });
    await page.goto('/song?id=' + chart.id + '&level=4&tab=scores');
    const rows = page.locator('#song-panel-scores li');
    await expect(rows).toHaveCount(scores.length);
    const platforms = [null, 'Android', null, null, 'iOS', null, 'Android'];
    for (const [index, platform] of platforms.entries()) {
      const row = rows.nth(index);
      if (platform) await expect(row.getByRole('img', { name: platform, exact: true })).toBeVisible();
      else await expect(row.locator('svg')).toHaveCount(0);
    }
    await expect(rows.nth(1)).toContainText('FC+');
    await page.evaluate(() => document.fonts.ready);
    const positions = await rows.evaluateAll(items => items.map(row => {
      const icon = row.querySelector('svg[role="img"]')?.getBoundingClientRect();
      const result = row.querySelector('strong')!;
      const digits = document.createRange();
      digits.selectNodeContents(result);
      const badge = result.previousElementSibling!.getBoundingClientRect();
      return {
        iconRight: icon?.right,
        badgeLeft: badge.left,
        badgeRight: badge.right,
        accLeft: digits.getBoundingClientRect().left,
        accRight: digits.getBoundingClientRect().right,
        rowRight: row.getBoundingClientRect().right,
        overflow: row.scrollWidth > row.clientWidth,
      };
    }));
    const mobileIconRight = positions[1].iconRight;
    expect(mobileIconRight).toBeDefined();
    for (const p of positions) {
      if (p.iconRight !== undefined) {
        expect(p.iconRight).toBe(mobileIconRight);
        expect(p.iconRight).toBeLessThan(p.badgeLeft);
      }
      expect(p.badgeRight).toBeLessThan(p.accLeft);
      expect(p.accRight).toBe(positions[0].accRight);
      expect(p.rowRight - p.accRight).toBeLessThanOrEqual(16);
      expect(p.overflow).toBe(false);
    }
    await page.locator('#lv3').click();
    await expect(rows).toHaveCount(0);
  });
}
