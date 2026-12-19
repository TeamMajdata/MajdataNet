import { expect, test, type Page } from '@playwright/test';

const chartId = '11111111-1111-4111-8111-111111111111';
const eventId = '22222222-2222-4222-8222-222222222222';
const base = '/api3/api/maichart/' + chartId + '/coauthors';
const url = '/coauthor?chartId=' + chartId + '&eventId=' + eventId;
const owner = { username: 'Alice', nickname: 'Alice', avatarId: 'alice', id: '111111111111111111111111' };
const recipient = { username: 'Bob', nickname: '白夜', avatarId: 'bob', id: '222222222222222222222222',
  introduction: '喜欢编写有趣的双押与滑条组合。', joinDate: '2023-02-10T00:00:00Z' };
const chart = { id: chartId, title: 'Starlight Resonance', artist: 'Aster', uploader: owner.username, designer: 'Alice × Bob',
  levels: ['3', '6', '9', '12', '13+', '', ''], hash: 'test', tags: [], publicTags: [], timestamp: '2026-10-10T00:00:00Z' };

/** Serve fictional accounts and local images. No request reaches a live API or mail server. */
async function fixture(page: Page, current: typeof owner, initial: 'Pending' | 'Accepted' | null, loggedIn = true) {
  let status: 'Pending' | 'Accepted' | 'Cancelled' | null = initial;
  const writes: string[] = [];
  await page.addInitScript(() => localStorage.setItem('languageChoice', 'zh'));
  await page.route('**/*', async route => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname !== '127.0.0.1') return route.abort();
    const path = u.pathname;
    if (!path.startsWith('/api3/')) return route.continue();
    expect(req.url()).not.toContain('secret-proof');
    if (path.endsWith('/summary')) return route.fulfill({ json: { ...chart, coauthors: status === 'Accepted' ? [recipient] : [] } });
    if (path.endsWith('/comments')) return route.fulfill({ json: { items: [], total: 0, pageSize: 20 } });
    if (path.endsWith('/radar')) return route.fulfill({ status: 404 });
    if (path.endsWith('/interactsum') && req.method() === 'GET') {
      return route.fulfill({ json: { chartId, plays: 123, score: 40, comments: 0, myVote: 0 } });
    }
    if (path.includes('/leaderboard/')) return route.fulfill({ json: { scores: [] } });
    if (path.includes('/rating/')) return route.fulfill({ json: { chartCount: 0, best: [] } });
    if (path.includes('/sum/chart/')) return route.fulfill({ json: { players: [] } });
    if (path.endsWith('/image')) return route.fulfill({ path: 'public/events/tsuki.jpg' });
    if (path.includes('/avatar/')) return route.fulfill({ path: path.endsWith('bob') ? 'public/salt.webp' : 'public/icon-192x192.png' });
    if (path.endsWith('/account/Login')) {
      loggedIn = true;
      return route.fulfill({ status: 204 });
    }
    if (!loggedIn && path.endsWith('/account/profile') && !u.searchParams.has('username')) {
      return route.fulfill({ status: 401 });
    }
    if (path.endsWith('/account/profile')) return route.fulfill({ json: u.searchParams.get('username') === 'Bob' ? recipient : current });
    if (path.endsWith('/maichart/list')) return route.fulfill({ json: u.searchParams.get('page') === '0' ? [chart] : [] });
    if (path.endsWith('/interactsum')) return route.fulfill({ json: [{ chartId, plays: 123, score: 40, comments: 5, myVote: 0 }] });
    if (path.startsWith(base)) {
      if (req.method() === 'GET') {
        if (path.endsWith('/search')) return route.fulfill({ json: [recipient] });
        if (path.endsWith(eventId)) return route.fulfill({ json: { ...chart, status, csrfToken: 'csrf' } });
        const entries = status && status !== 'Cancelled' ? [{ user: recipient, userId: recipient.id, status, eventId }] : [];
        return route.fulfill({ json: { isUploader: current.id === owner.id, csrfToken: 'csrf', entries } });
      }
      expect(req.headers().requestverificationtoken).toBe('csrf');
      writes.push(req.method() + ' ' + path + u.search);
      if (path.endsWith('/decision')) {
        expect(req.postDataJSON().ticket).toBe('secret-proof');
        status = req.postDataJSON().accept ? 'Accepted' : 'Cancelled';
      } else if (req.method() === 'DELETE') status = 'Cancelled';
      else if (path === base) {
        expect(req.postDataJSON()).toEqual({ userId: recipient.id });
        status = 'Pending';
      }
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: [] });
  });
  return writes;
}

for (const size of ['desktop', 'mobile']) {
  test(size + ': co-author selection, confirmation and withdrawal', async ({ page }) => {
    const writes = await fixture(page, owner, null);
    await page.goto('/user/charts');
    await page.getByRole('button', { name: '共同作者管理' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByRole('searchbox').fill('Bo');
    await modal.getByRole('button', { name: /白夜/ }).click();
    await expect(modal.getByText(recipient.introduction)).toBeVisible();
    expect(writes).toEqual([]);
    await modal.getByRole('button', { name: '确认发送邀请' }).click();
    await modal.getByRole('button', { name: '撤回' }).click();
    await modal.getByRole('button', { name: '撤回' }).click();
    await expect(modal.getByText(/还没有共同作者/)).toBeVisible();
    expect(writes).toEqual(['POST ' + base, 'DELETE ' + base + '/' + eventId + '?status=Pending']);
  });

  test(size + ': email landing requires a manual decision and cleans the ticket', async ({ page }) => {
    const writes = await fixture(page, recipient, 'Pending');
    await page.goto(url + '#ticket=secret-proof');
    const confirm = page.getByRole('button', { name: '同意成为共同作者' });
    await expect(confirm).toBeVisible();
    expect(page.url()).not.toContain('ticket');
    expect(writes).toEqual([]);
    await confirm.click();
    await expect(page.getByText('你已成为共同作者')).toBeVisible();
    expect(writes).toEqual(['POST ' + base + '/' + eventId + '/decision']);
  });
}

test('mobile: declining a credit closes it without accepting', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending');
  await page.goto(url + '#ticket=secret-proof');
  await page.getByRole('button', { name: '拒绝' }).click();
  await expect(page.getByText('邀请已结束')).toBeVisible();
  expect(writes).toHaveLength(1);
});

test('desktop: sign-in redirect keeps the email proof only in memory', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending', false);
  await page.goto(url + '#ticket=secret-proof');
  await page.locator('input[name=username]').fill('Bob');
  expect(page.url()).toContain('/login?redirect=');
  expect(decodeURIComponent(page.url())).not.toContain('secret-proof');
  await page.locator('input[name=password]').fill('test-only');
  await page.locator('form button[type=submit]').click();
  const accept = page.getByRole('button', { name: '同意成为共同作者' });
  await expect(accept).toBeVisible();
  expect(writes).toEqual([]);
  await accept.click();
  await expect(page.getByText('你已成为共同作者')).toBeVisible();
  expect(writes).toEqual(['POST ' + base + '/' + eventId + '/decision']);
});

test('desktop: missing mail proof leaves a pending event untouched', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending');
  await page.goto(url);
  await expect(page.getByText('无法打开邀请')).toBeVisible();
  await expect(page.getByRole('button', { name: '同意成为共同作者' })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('desktop: accepted credits link to the profile and can be left', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Accepted');
  await page.goto('/song?id=' + chartId + '&tab=scores');
  const link = page.locator('.song-credits').getByRole('link', { name: 'Bob' });
  await expect(link).toHaveAttribute('href', '/space?id=Bob');
  await expect(page.getByText('合作谱师', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '退出署名' }).click();
  expect(writes).toEqual([]);
  await page.getByRole('alertdialog').getByRole('button', { name: '退出署名' }).click();
  await expect(link).toHaveCount(0);
  expect(writes).toEqual(['DELETE ' + base + '/' + eventId + '?status=Accepted']);
});

test('desktop: profile uses authored charts and totals without exposing owner actions', async ({ page }) => {
  const reads: string[] = [];
  page.on('request', req => { reads.push(decodeURIComponent(req.url())); });
  await fixture(page, recipient, 'Accepted');
  await page.goto('/space?id=Bob&tab=uploaded');
  await expect(page.getByText(chart.title).first()).toBeVisible();
  await expect(page.getByRole('button', { name: '共同作者管理' })).toHaveCount(0);
  expect(reads.some(path => path.includes('search=author:Bob'))).toBe(true);
  await expect.poll(() => reads.some(path => path.includes('/by-author/Bob'))).toBe(true);
});

test('desktop: removing a credit requires a second confirmation', async ({ page }) => {
  const writes = await fixture(page, owner, 'Accepted');
  await page.goto('/user/charts');
  await page.getByRole('button', { name: '共同作者管理' }).click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: '移除' }).click();
  await expect(modal.getByText(/移除 @Bob/)).toBeVisible();
  expect(writes).toEqual([]);
  await modal.getByRole('button', { name: '移除' }).click();
  await expect(modal.getByText(/还没有共同作者/)).toBeVisible();
  expect(writes).toEqual(['DELETE ' + base + '/' + eventId + '?status=Accepted']);
});
