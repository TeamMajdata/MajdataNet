import { expect, test } from '@playwright/test';
import atlas from '../packages/majview/skin/atlas.json' with { type: 'json' };
import en from '../src/locales/en.json' with { type: 'json' };
import zh from '../src/locales/zh.json' with { type: 'json' };

// Feed a real player from local fixtures. Exercise the skin URLs, WebGL, Web Audio,
// the site's speed menu and the shared chart cache without using the live API.
const id = 'c1322369-9491-453d-91e9-618634c8fbe5';
const chart = '&title=Preview\n&first=4\n&inote_1=(120){4}1,2,3,4,\n&inote_2=(120){4}5,6,';
const summary = {
  id, title: 'Preview', artist: 'Test', uploader: 'Alice', designer: 'Alice',
  levels: ['3', '6', '', '', '', '', ''], hash: 'preview', tags: [], publicTags: [],
  timestamp: '2026-10-10T00:00:00Z',
};
const comment = {
  id: 'mark', chartId: id, chartHash: summary.hash, author: 'Alice', authorId: 'a',
  parentId: null, depth: 0, body: '3 Combo', createdAt: summary.timestamp, editedAt: null,
  deleted: false, removed: false, score: 1, myVote: 0, replyCount: 0, replies: [],
};

for (const size of ['desktop', 'mobile']) {
  test(size + ': MajView shares the chart, plays audio and follows comment jumps', async ({ page }) => {
    const mobile = size === 'mobile';
    const labels = (mobile ? zh : en)['song/MajView'];
    let charts = 0;
    const sheets = new Set<string>();
    page.on('response', response => {
      const { pathname } = new URL(response.url());
      if (response.ok() && pathname.startsWith('/majview/skin/atlas-')) sheets.add(pathname);
    });
    await page.addInitScript(language => localStorage.setItem('languageChoice', language), mobile ? 'zh' : 'en');
    await page.route('**/*', route => {
      const { hostname, pathname } = new URL(route.request().url());
      if (hostname !== '127.0.0.1') return route.abort();
      if (!pathname.startsWith('/api3/')) return route.continue();
      if (pathname.endsWith('/summary')) return route.fulfill({ json: summary });
      if (pathname.endsWith('/chart')) {
        charts++;
        return route.fulfill({ contentType: 'text/plain', body: chart });
      }
      if (pathname.endsWith('/track')) return route.fulfill({ path: 'packages/majview/skin/clock.mp3' });
      if (pathname.endsWith('/image')) return route.fulfill({ path: 'public/salt.webp' });
      if (pathname.endsWith('/video') || pathname.endsWith('/radar')) return route.fulfill({ status: 404 });
      if (pathname.endsWith('/comments')) return route.fulfill({ json: { items: [comment], total: 1, page: 1, pageSize: 20, sort: 'best' } });
      if (pathname.endsWith('/interactsum')) return route.fulfill({ json: { chartId: id, plays: 0, score: 0, comments: 1, myVote: 0 } });
      if (pathname.includes('/leaderboard/')) return route.fulfill({ json: { scores: [] } });
      if (pathname.endsWith('/account/profile')) return route.fulfill({ status: 401 });
      return route.fulfill({ json: [] });
    });

    await page.goto('/song?id=' + id + '&level=0');
    const player = page.locator('.majview');
    const play = player.getByRole('button', { name: labels.Play, exact: true });
    await expect(player.locator('.majview-board canvas')).toBeVisible();
    await expect(play).toBeEnabled();
    await expect.poll(() => sheets.size).toBe(atlas.pages);
    for (let i = 0; i < atlas.pages; i++) expect(sheets.has(`/majview/skin/atlas-${i}.webp`)).toBe(true);
    await player.getByRole('button', { name: labels.Speed + ' 1×' }).click();
    await player.getByRole('menuitemradio', { name: '1.5×' }).click();
    await expect(player.getByRole('button', { name: labels.Speed + ' 1.5×' })).toBeVisible();
    await player.getByRole('button', { name: labels.Settings, exact: true }).click();
    await expect(player.getByText(labels.SettingNoteSpeed)).toBeVisible();
    await player.getByRole('button', { name: labels.CloseSettings }).click();

    await play.click();
    const pause = player.getByRole('button', { name: labels.Pause, exact: true });
    await expect(pause).toBeVisible();
    if (mobile) {
      await pause.click();
      await page.locator('#song-tab-comments').click();
    } else {
      await page.locator('#song-tab-scores').click();
      await expect(player).toBeHidden();
      await page.locator('#song-tab-preview').click();
    }
    await expect(play).toBeEnabled();
    await page.getByRole('button', { name: '3 Combo' }).click();
    await expect(player.locator('.majview-combo strong')).toHaveText('3');
    await page.locator('#lv1').click();
    await expect(player.locator('.majview-counter-top')).toContainText('0/2');
    await expect(page.getByRole('button', { name: '3 Combo' })).toHaveCount(0);
    expect(charts).toBe(1);
  });
}
