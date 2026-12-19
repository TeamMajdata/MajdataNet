import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import zh from '../src/locales/zh.json' with { type: 'json' };

const labels = zh['user/Coauthors'];
const chartId = randomUUID();
const eventId = randomUUID();
const base = '/api3/api/maichart/' + chartId + '/coauthors';
const proof = randomUUID();
const url = '/coauthor?chartId=' + chartId + '&eventId=' + eventId;
const newAccountId = () => randomBytes(12).toString('hex');
const owner = { username: 'Alice', nickname: 'Alice', avatarId: 'alice', id: newAccountId() };
const recipient = { username: 'Bob', nickname: '白夜', avatarId: 'bob', id: newAccountId(),
  introduction: '喜欢编写有趣的双押与滑条组合。', joinDate: '2023-02-10T00:00:00Z' };
const chart = { id: chartId, title: 'Starlight Resonance', artist: 'Aster', uploader: owner.username, designer: 'Alice × Bob',
  levels: ['3', '6', '9', '12', '13+', '', ''], hash: 'test', tags: [], publicTags: [], timestamp: '2026-10-10T00:00:00Z' };

type Entry = { user: typeof owner; userId: string; eventId: string; status: 'Pending' | 'Accepted' };

function credit(user: typeof owner, status: Entry['status'], id: string = randomUUID()): Entry {
  return { user, userId: user.id, eventId: id, status };
}

/** Serve fictional accounts and local images. No request reaches a live API or mail server. */
async function fixture(page: Page, current: typeof owner, initial: Entry[] | Entry['status'] | null,
  { loggedIn = true, maxCredits, previewDecision }: { loggedIn?: boolean; maxCredits?: number; previewDecision?: boolean } = {}) {
  const entries = Array.isArray(initial) ? [...initial] : initial ? [credit(recipient, initial, eventId)] : [];
  const limit = maxCredits ?? entries.length + 1;
  const writes: string[] = [];
  await page.addInitScript(() => localStorage.setItem('languageChoice', 'zh'));
  await page.route('**/*', async route => {
    const req = route.request();
    const u = new URL(req.url());
    if (u.hostname !== '127.0.0.1') return route.abort();
    const path = u.pathname;
    if (!path.startsWith('/api3/')) return route.continue();
    expect(req.url()).not.toContain(proof);
    if (path.endsWith('/summary')) return route.fulfill({ json: { ...chart, coauthors: entries.filter(e => e.status === 'Accepted').map(e => e.user) } });
    if (path.endsWith('/comments')) return route.fulfill({ json: { items: [], total: 0, pageSize: 1 } });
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
    if (path.endsWith('/account/profile')) return route.fulfill({ json: u.searchParams.get('username') === recipient.username ? recipient : current });
    if (path.endsWith('/maichart/list')) return route.fulfill({ json: u.searchParams.get('page') === '0' ? [chart] : [] });
    if (path.endsWith('/interactsum')) return route.fulfill({ json: [{ chartId, plays: 123, score: 40, comments: 5, myVote: 0 }] });
    if (path.startsWith(base)) {
      const event = entries.find(e => path.split('/').includes(e.eventId));
      const isUploader = current.id === owner.id;
      if (req.method() === 'GET') {
        if (path.endsWith('/search')) {
          const users = [recipient, ...entries.filter(e => e.userId !== recipient.id).map(e => e.user)];
          return route.fulfill({ json: users.filter(user => user.username.startsWith(u.searchParams.get('q') ?? '')) });
        }
        if (event) return route.fulfill({ json: { ...chart, status: event.status, csrfToken: 'csrf' } });
        if (path !== base) return route.fulfill({ status: 404 });
        const visible = isUploader ? entries : entries.filter(e => e.userId === current.id);
        return route.fulfill({ json: { isUploader, maxCredits: limit, csrfToken: 'csrf', entries: visible } });
      }
      expect(req.headers().requestverificationtoken).toBe('csrf');
      writes.push(req.method() + ' ' + path + u.search);
      if (path === base) {
        expect(req.postDataJSON().userId).toBe(recipient.id);
        entries.push(credit(recipient, 'Pending', eventId));
        return route.fulfill({ status: 201, json: { eventId } });
      }
      if (!event) return route.fulfill({ status: 404 });
      if (path.endsWith('/decision')) {
        expect(req.postDataJSON().ticket).toBe(proof);
        if (previewDecision !== undefined) expect(req.postDataJSON().accept).toBe(previewDecision);
        if (req.postDataJSON().accept) event.status = 'Accepted';
        else entries.splice(entries.indexOf(event), 1);
      } else if (req.method() === 'DELETE') {
        if (event.status !== u.searchParams.get('status')) return route.fulfill({ status: 409 });
        entries.splice(entries.indexOf(event), 1);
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
    await page.getByRole('button', { name: labels.Manage }).click();
    const modal = page.getByRole('dialog');
    await modal.getByRole('searchbox').fill(recipient.username.slice(0, -1));
    await modal.getByRole('button', { name: new RegExp(recipient.username) }).click();
    await expect(modal.getByText(recipient.introduction)).toBeVisible();
    expect(writes).toEqual([]);
    await modal.getByRole('button', { name: labels.Send }).click();
    await modal.getByRole('button', { name: labels.Withdraw }).click();
    await modal.getByRole('button', { name: labels.Withdraw }).click();
    await expect(modal.getByText(labels.Empty)).toBeVisible();
    expect(writes).toEqual(['POST ' + base, 'DELETE ' + base + '/' + eventId + '?status=Pending']);
  });

  test(size + ': email landing requires a manual decision and cleans the ticket', async ({ page }) => {
    const writes = await fixture(page, recipient, 'Pending', { previewDecision: true });
    await page.goto(url + '#ticket=' + proof);
    const confirm = page.getByRole('button', { name: labels.Accept });
    await expect(confirm).toBeVisible();
    expect(page.url()).not.toContain('ticket');
    expect(writes).toEqual([]);
    await confirm.click();
    await expect(page.getByText(labels.AcceptedTitle)).toBeVisible();
    expect(writes).toEqual(['POST ' + base + '/' + eventId + '/decision']);
  });
}

test('mobile: declining a credit closes it without accepting', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending', { previewDecision: false });
  await page.goto(url + '#ticket=' + proof);
  await page.getByRole('button', { name: labels.Decline }).click();
  await expect(page.getByText(labels.Closed)).toBeVisible();
  await page.goto('about:blank');
  const preview = page.waitForResponse(response => new URL(response.url()).pathname === base + '/' + eventId);
  await page.goto(url + '#ticket=' + proof);
  expect((await preview).status()).toBe(404);
  await expect(page.getByText(labels.Invalid)).toBeVisible();
  await expect(page.getByRole('button', { name: labels.Accept })).toHaveCount(0);
  expect(writes).toEqual(['POST ' + base + '/' + eventId + '/decision']);
});

test('desktop: sign-in redirect keeps the email proof only in memory', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending', { loggedIn: false, previewDecision: true });
  await page.goto(url + '#ticket=' + proof);
  await page.locator('input[name=username]').fill(recipient.username);
  expect(page.url()).toContain('/login?redirect=');
  expect(decodeURIComponent(page.url())).not.toContain(proof);
  await page.locator('input[name=password]').fill('test-only');
  await page.locator('form button[type=submit]').click();
  const accept = page.getByRole('button', { name: labels.Accept });
  await expect(accept).toBeVisible();
  expect(writes).toEqual([]);
  await accept.click();
  await expect(page.getByText(labels.AcceptedTitle)).toBeVisible();
  expect(writes).toEqual(['POST ' + base + '/' + eventId + '/decision']);
});

test('desktop: missing mail proof leaves a pending event untouched', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Pending');
  await page.goto(url);
  await expect(page.getByText(labels.Invalid)).toBeVisible();
  await expect(page.getByRole('button', { name: labels.Accept })).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('desktop: accepted credits link to the profile and can be left', async ({ page }) => {
  const writes = await fixture(page, recipient, 'Accepted');
  await page.goto('/song?id=' + chartId + '&tab=scores');
  const link = page.locator('.song-credits').getByRole('link', { name: recipient.username });
  await expect(link).toHaveAttribute('href', '/space?id=' + recipient.username);
  await expect(page.getByText(labels.Credits, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: labels.Leave }).click();
  expect(writes).toEqual([]);
  await page.getByRole('alertdialog').getByRole('button', { name: labels.Leave }).click();
  await expect(link).toHaveCount(0);
  expect(writes).toEqual(['DELETE ' + base + '/' + eventId + '?status=Accepted']);
});

test('desktop: profile uses authored charts and totals without exposing owner actions', async ({ page }) => {
  const reads: string[] = [];
  page.on('request', req => { reads.push(decodeURIComponent(req.url())); });
  await fixture(page, recipient, 'Accepted');
  await page.goto('/space?id=' + recipient.username + '&tab=uploaded');
  await expect(page.getByText(chart.title).first()).toBeVisible();
  await expect(page.getByRole('button', { name: labels.Manage })).toHaveCount(0);
  expect(reads.some(path => path.includes('search=author:' + recipient.username))).toBe(true);
  await expect.poll(() => reads.some(path => path.includes('/by-author/' + recipient.username))).toBe(true);
});

test('desktop: removing a credit requires a second confirmation', async ({ page }) => {
  const writes = await fixture(page, owner, 'Accepted');
  await page.goto('/user/charts');
  await page.getByRole('button', { name: labels.Manage }).click();
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: labels.RemoveShort }).click();
  await expect(modal.getByText(new RegExp('@' + recipient.username))).toBeVisible();
  expect(writes).toEqual([]);
  await modal.getByRole('button', { name: labels.RemoveShort }).click();
  await expect(modal.getByText(labels.Empty)).toBeVisible();
  expect(writes).toEqual(['DELETE ' + base + '/' + eventId + '?status=Accepted']);
});

/** Both pending users have the same display name. Their handles differ only at the end. */
function mixedCredits() {
  const member = (username: string, nickname: string, status: Entry['status']) =>
    credit({ username, nickname, avatarId: 'bob', id: newAccountId() }, status);
  const first = member('Hikari', '星野光', 'Accepted');
  const pending = member('twilightcollaboration001', '蓝白', 'Pending');
  const accepted = member('Mizuki', '水月', 'Accepted');
  const other = member('twilightcollaboration002', '蓝白', 'Pending');
  const long = member('StarlightCreatorStudio01', '空', 'Accepted');
  return { first, pending, accepted, other, long, entries: [first, pending, accepted, other, long] };
}

async function openManager(page: Page) {
  await page.goto('/user/charts');
  await page.getByRole('button', { name: labels.Manage }).click();
  const dialog = page.getByRole('dialog');
  const row = (entry: Entry) => dialog.getByRole('group', { name: '@' + entry.user.username, exact: true });
  return { dialog, row };
}

for (const size of ['desktop', 'mobile']) {
  test(size + ': mixed credits keep the correct target for resend, withdrawal and removal', async ({ page }) => {
    const { entries, pending, accepted, other } = mixedCredits();
    const writes = await fixture(page, owner, entries);
    const { dialog, row } = await openManager(page);
    const search = dialog.getByRole('searchbox');
    await search.fill(pending.user.username.slice(0, -1));
    for (const entry of [pending, other]) {
      await expect(dialog.getByRole('button', { name: new RegExp(entry.user.username) })).toBeDisabled();
    }
    await search.fill('');
    await row(other).getByRole('button', { name: labels.Resend }).click();
    await expect.poll(() => writes).toEqual(['POST ' + base + '/' + other.eventId + '/resend']);
    for (const [entry, action] of [[pending, labels.Withdraw], [accepted, labels.RemoveShort]] as const) {
      await row(entry).getByRole('button', { name: action }).click();
      await expect(dialog.getByText(new RegExp('@' + entry.user.username))).toBeVisible();
      await dialog.getByRole('button', { name: action }).click();
      await expect(row(entry)).toHaveCount(0);
    }
    for (const remaining of entries.filter(e => e !== pending && e !== accepted)) {
      await expect(row(remaining)).toBeVisible();
    }
    expect(writes).toEqual([
      'POST ' + base + '/' + other.eventId + '/resend',
      'DELETE ' + base + '/' + pending.eventId + '?status=Pending',
      'DELETE ' + base + '/' + accepted.eventId + '?status=Accepted',
    ]);
  });

  test(size + ': applies the server limit, keeps controls reachable and frees a slot', async ({ page }) => {
    if (size === 'mobile') {
      await page.setViewportSize({ width: 320, height: 600 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
    const { entries, pending, other } = mixedCredits();
    // A different capacity from production catches clients that duplicate the server configuration.
    const full = [...entries, credit(recipient, 'Pending')];
    const limit = full.length;
    const last = full.at(-1)!;
    const writes = await fixture(page, owner, full, { maxCredits: limit });
    const { dialog, row } = await openManager(page);
    await expect(dialog.getByRole('searchbox')).toBeDisabled();
    await expect(dialog.getByRole('group')).toHaveCount(limit);
    for (const entry of [pending, other]) {
      const handle = row(entry).getByText('@' + entry.user.username, { exact: true }).first();
      await handle.scrollIntoViewIfNeeded();
      if (size === 'mobile') {
        // Measure relative to the row so modal and page movement cannot satisfy the assertion.
        const offset = () => handle.evaluate(el =>
          el.getBoundingClientRect().left - el.closest('[role="group"]')!.getBoundingClientRect().left);
        const start = await offset();
        await expect.poll(offset).not.toBe(start);
      }
    }
    const bottom = row(last);
    await bottom.scrollIntoViewIfNeeded();
    await expect(bottom).toBeInViewport();
    await expect(dialog.getByRole('searchbox')).toBeInViewport();
    await expect(dialog.getByRole('button', { name: labels.Close })).toBeInViewport();
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    const action = last.status === 'Accepted' ? labels.RemoveShort : labels.Withdraw;
    const expected = last.status;
    await bottom.getByRole('button', { name: action }).click();
    await dialog.getByRole('button', { name: action }).click();
    await expect(dialog.getByRole('searchbox')).toBeEnabled();
    await expect(dialog.getByRole('group')).toHaveCount(limit - 1);
    expect(writes).toEqual(['DELETE ' + base + '/' + last.eventId + '?status=' + expected]);
  });

  test(size + ': public credits have distinct rows and leaving only removes my credit', async ({ page }) => {
    const { entries, accepted: mine } = mixedCredits();
    const writes = await fixture(page, mine.user, entries);
    await page.goto('/song?id=' + chartId + (size === 'mobile' ? '&tab=overview' : '&tab=scores'));
    const credits = page.locator('.song-credits');
    await expect(credits.getByText(labels.Credits)).toBeVisible();
    const link = (entry: Entry) => credits.getByRole('link', { name: entry.user.username, exact: true });
    const authors = entries.filter(e => e.status === 'Accepted');
    for (const entry of authors) {
      await expect(link(entry)).toHaveAttribute('href', '/space?id=' + entry.user.username);
    }
    for (const entry of entries.filter(e => e.status === 'Pending')) {
      await expect(link(entry)).toHaveCount(0);
    }
    const rows = await Promise.all(authors.map(entry => link(entry).evaluate(el => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom };
    })));
    rows.sort((a, b) => a.top - b.top);
    for (const [i, row] of rows.slice(1).entries()) expect(row.top).toBeGreaterThanOrEqual(rows[i].bottom);
    expect(await credits.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await credits.getByRole('button', { name: labels.Leave }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: labels.Leave }).click();
    await expect(link(mine)).toHaveCount(0);
    for (const entry of authors.filter(e => e !== mine)) await expect(link(entry)).toBeVisible();
    expect(writes).toEqual(['DELETE ' + base + '/' + mine.eventId + '?status=Accepted']);
  });
}

test('desktop: a stale withdrawal refreshes the list without removing the newly accepted author', async ({ page }) => {
  const { entries, pending } = mixedCredits();
  const writes = await fixture(page, owner, entries);
  const { dialog, row } = await openManager(page);
  await row(pending).getByRole('button', { name: labels.Withdraw }).click();
  pending.status = 'Accepted';
  await dialog.getByRole('button', { name: labels.Withdraw }).click();
  await expect(row(pending).getByRole('button', { name: labels.RemoveShort })).toBeVisible();
  expect(writes).toEqual(['DELETE ' + base + '/' + pending.eventId + '?status=Pending']);
});
