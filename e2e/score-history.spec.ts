import { expect, test, type Locator, type Page } from '@playwright/test';
import { chart, replay } from '../packages/majview/example/replay';
import gameReplay from '../packages/majview/test/fixtures/replay/game-playback.json' with { type: 'json' };
import en from '../src/locales/en.json' with { type: 'json' };
import zh from '../src/locales/zh.json' with { type: 'json' };

const player = { id: 'b'.repeat(24), username: 'Aster', nickname: 'Aster', avatarId: 'default' };
const levelHash = 'c'.repeat(64);
const song = {
  id: 'd8111111-9999-4444-8000-000000000001', title: 'Starlight', artist: 'Alice',
  designer: 'Alice', uploader: 'Alice', levels: ['', '', '', '', '14', '', ''],
  hash: 'current', tags: [], publicTags: [], timestamp: '2026-10-10T00:00:00Z',
};
// The same level was Expert on an older chart. Its Master is deliberately different.
const original = {
  ...song, id: 'd8111111-9999-4444-8000-000000000002', title: 'Starlight I',
  hash: 'original', levels: ['', '', '', '12', '13', '', ''],
};
const first = {
  id: '1'.repeat(24), playerId: player.id, chartId: song.id, levelHash,
  acc: { dx: 72, classic: 73 }, dxScore: 20, comboState: 0, hasRecord: false,
  timestamp: '2026-10-11T09:15:33Z', userAgent: null,
};
const recorded = {
  ...first, id: '2'.repeat(24), chartId: original.id, hasRecord: true, timestamp: '2026-10-12T11:10:05Z',
  acc: { dx: 84.49615384615385, classic: 84.61538461538461 }, dxScore: 28,
};
const latest = {
  ...first, id: '3'.repeat(24), timestamp: '2026-10-13T10:40:35Z', userAgent: 'MajdataPlay iOS/2.1',
  acc: { dx: 98.1234, classic: 98.4321 }, dxScore: 27, comboState: 2,
  detail: { tap: { perfect: 7, latePerfect3rd: 1 }, hold: { perfect: 1 }, break: { fastGreat: 1 } },
};
const best = {
  id: '4'.repeat(24), playerId: player.id, chartId: song.id, levelHash,
  acc: latest.acc, dxScore: recorded.dxScore, comboState: latest.comboState,
  timestamp: latest.timestamp, userAgent: latest.userAgent,
  modifications: [
    { play_record_id: first.id, type: 31, hasRecord: false },
    { play_record_id: recorded.id, type: 7, hasRecord: true },
    { play_record_id: latest.id, type: 11, hasRecord: false },
  ],
};
const personalBest = { ...best, hash: song.hash, chartInfo: song, chartLevel: 4 };
const recordUrl = `/api3/api/maiscore/${recorded.id}/record`;

function chartInfo(metadata: typeof song) {
  const base = '/api3/api/maichart/' + metadata.id;
  const resources = { maidata: { url: base + '/chart' }, track: { url: base + '/track' }, coverArt: { url: base + '/image' } };
  const levelHashes = metadata === original
    ? [null, null, null, levelHash, 'd'.repeat(64), null, null]
    : [null, null, null, null, levelHash, null, null];
  return { metadata, resources, levelHashes };
}

async function mockScores(page: Page, language: 'en' | 'zh') {
  const requests: string[] = [];
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('/record')) requests.push(pathname);
  });
  await page.addInitScript(lang => localStorage.setItem('languageChoice', lang), language);
  await page.route('**/*', route => {
    const { hostname, pathname, searchParams } = new URL(route.request().url());
    if (hostname !== '127.0.0.1') return route.abort();
    if (!pathname.startsWith('/api3/')) return route.continue();
    if (pathname === recordUrl) return route.fulfill({ json: { play_record_id: recorded.id, ...replay } });
    if (pathname.startsWith('/api3/api/maiscore/by-id/')) {
      const score = [first, recorded, latest, best].find(item => item.id === pathname.split('/').pop());
      return route.fulfill(score ? { json: score } : { status: 404 });
    }
    if (pathname.endsWith('/sum/user/by-id/' + player.id)) {
      return route.fulfill({ json: { player, userId: player.id, username: player.username, acc: best.acc } });
    }
    if (pathname.includes('/leaderboard/chart/by-id/')) {
      const entry = {
        id: best.id, player, acc: best.acc.dx, comboState: best.comboState, modifications: best.modifications,
        userAgent: best.userAgent, timestamp: best.timestamp,
      };
      return route.fulfill({ json: { hash: song.hash, scores: [[], [], [], [], [entry], [], [], []] } });
    }
    if (pathname.endsWith('/summary')) return route.fulfill({ json: song });
    if (pathname.endsWith('/info')) return route.fulfill({ json: chartInfo(pathname.includes(original.id) ? original : song) });
    if (pathname.endsWith('/chart')) {
      const body = pathname.includes(original.id)
        ? chart.replace('inote_1', 'inote_4') + '\n&inote_5=(120){4}1,2,'
        : chart.replace('inote_1', 'inote_5');
      return route.fulfill({ contentType: 'text/plain', body });
    }
    if (pathname.endsWith('/track')) return route.fulfill({ path: 'packages/majview/skin/clock.mp3' });
    if (pathname.endsWith('/image') || pathname.includes('/avatar/')) return route.fulfill({ path: 'public/salt.webp' });
    if (pathname.endsWith('/interactsum')) return route.fulfill({ json: { plays: 3, score: 1, comments: 0, myVote: 0 } });
    if (pathname.endsWith('/comments')) return route.fulfill({ json: { items: [], total: 0, pageSize: 10 } });
    if (pathname.endsWith('/account/profile')) return route.fulfill(searchParams.has('username')
      ? { json: { ...player, joinDate: song.timestamp } } : { status: 401 });
    if (pathname.endsWith('/account/recent')) {
      const play = { ...original, ...recorded, level: 3, difficulty: '12', acc: recorded.acc.dx };
      const newer = Array.from({ length: 9 }, (_, index) => ({
        ...play, id: (10 + index).toString(16).padStart(24, '0'), hasRecord: false,
        timestamp: new Date(Date.parse(play.timestamp) + (index + 1) * 60_000).toISOString(),
      }));
      return route.fulfill({ json: [...newer, play] });
    }
    if (pathname.includes('/rating/by-username/')) {
      return route.fulfill({ json: { scoreCount: 1, chartCount: 1, charts: [song.id], featureOrder: [], feature: {}, best: [personalBest] } });
    }
    if (pathname.endsWith('/event') || pathname.endsWith('/list')) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404 });
  });
  return requests;
}

async function revealCoverAction(page: Page, action: Locator, cardText: Locator) {
  await page.mouse.move(0, 0);
  await expect(action).toHaveCSS('opacity', '0');
  await expect(action).toHaveCSS('pointer-events', 'none');
  await cardText.hover();
  await expect(action).toHaveCSS('opacity', '1');
  await expect(action).toHaveCSS('pointer-events', 'auto');
}

for (const size of ['desktop', 'mobile']) {
  const language = size === 'desktop' ? 'en' : 'zh';
  const dictionary = language === 'en' ? en : zh;
  const labels = dictionary['score/ScorePage'];
  const viewer = dictionary['song/MajView'];

  test(`${size}: score actions stay in the bottom-right viewport corner and back-to-top only appears after scrolling`, async ({ page }) => {
    await mockScores(page, language);
    // Exercise the narrower layout where score actions previously sat below the content.
    await page.setViewportSize(size === 'desktop' ? { width: 1000, height: 760 } : { width: 360, height: 720 });
    await page.goto('/score?id=' + recorded.id);
    await expect(page.locator('.majview-board canvas')).toBeVisible();
    await expect(page.locator('.score-judgements table')).toBeVisible();
    const download = page.getByRole('button', { name: dictionary['shared/DownloadManager'].Open, exact: true });
    const back = page.getByRole('button', { name: dictionary['shared/PageLayout'].BackToTop });
    await expect(download).toBeInViewport();
    await expect(back).toHaveCount(0);
    // A full-page screenshot includes content below the viewport. Measure both
    // insets against the actual window, even when the document is much taller.
    const expectCorner = async () => {
      const { width, height } = page.viewportSize()!;
      const inset = size === 'desktop' ? 24 : 12;
      const rect = (await download.boundingBox())!;
      expect(width - rect.x - rect.width).toBe(inset);
      expect(height - rect.y - rect.height).toBe(inset);
      return rect;
    };
    const position = await expectCorner();
    const fullscreen = page.getByRole('button', { name: viewer.Fullscreen, exact: true });
    const controls = (await fullscreen.boundingBox())!;
    expect(controls.x + controls.width).toBeLessThan(position.x);
    const dxRight = await page.locator('.score-judgements tfoot td:last-child').evaluate(cell => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getBoundingClientRect().right;
    });
    expect(dxRight).toBeLessThan(position.x);
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect(back).toBeInViewport();
    expect(await download.boundingBox()).toEqual(position);
    const arrow = (await back.boundingBox())!;
    expect(arrow.x).toBe(position.x);
    expect(arrow.y + arrow.height).toBeLessThan(position.y);
    await download.press('Space');
    const dialog = page.getByRole('dialog', { name: dictionary['shared/DownloadManager'].Title });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: dictionary['shared/DownloadManager'].Close }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: viewer.Play, exact: true })).toBeVisible();
    await back.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(back).toHaveCount(0);
    await expect(download).toBeInViewport();
    if (size === 'desktop') {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(back).toBeInViewport();
      await expectCorner();
    }
  });

  test(`${size}: leaderboard → best history → individual replay uses the original level`, async ({ page }) => {
    const records = await mockScores(page, language);
    await page.goto(`/song?id=${song.id}&level=4&tab=scores`);
    await page.locator('#song-panel-scores').getByRole('link', { name: labels.History }).click();
    await expect(page).toHaveURL('/score?id=' + best.id);
    await expect(page.locator('.score-metrics dd')).toHaveText(['98.1234%', '98.4321%', '28', 'FC+']);
    const history = page.getByRole('region', { name: labels.HistoryRecords });
    await expect(page.getByRole('heading', { name: labels.Judgements })).toHaveCount(0);
    const rows = history.getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('98.1234%');
    await expect(rows.nth(1)).toContainText('84.4962%');
    await expect(rows.nth(2)).toContainText(labels.Initial);
    const improved = rows.first().locator('dd').filter({ has: page.getByRole('img', { name: labels.Improved }) });
    await expect(improved).toHaveText(['98.1234%', '98.4321%', 'FC+']);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(records).toEqual([]);

    await rows.first().getByRole('link', { name: labels.Details }).click();
    await expect(page).toHaveURL('/score?id=' + latest.id);
    await expect(page.getByText(labels.NoRecord)).toBeVisible();
    const judgements = page.getByRole('region', { name: labels.Judgements });
    await expect(judgements.getByRole('tablist')).toHaveCount(0);
    await expect(judgements.getByRole('table').locator('tfoot td')).toHaveText(['10', '8', '1', '1', '0', '0', '27']);
    await expect(judgements.getByText('8 × 3 + 1 × 2 + 1 = 27')).toBeVisible();
    await expect(page.locator('.majview')).toHaveCount(0);
    expect(records).toEqual([]);
    await page.getByRole('button', { name: labels.BackToHistory }).click();
    const filter = history.getByRole('button', { name: labels.ReplaysOnly });
    await filter.click();
    await expect(rows).toHaveCount(1);
    await rows.getByRole('link', { name: labels.Replay }).click();
    await expect(page).toHaveURL('/score?id=' + recorded.id);
    const board = page.locator('.majview');
    await expect(board.locator('.majview-board canvas')).toBeVisible();
    await expect(board.locator('.majview-replay')).toHaveText(viewer.Replay);
    await expect(board.locator('.majview-counter-top')).toContainText('0/12');
    await expect(page.getByRole('link', { name: original.title })).toHaveAttribute('href', `/song?id=${original.id}&level=3`);
    const play = board.getByRole('button', { name: viewer.Play, exact: true });
    await play.click();
    await expect(board.locator('.majview-counter-top')).toContainText(/DX Score[1-9]/);
    await board.getByRole('button', { name: viewer.Pause, exact: true }).click();
    await expect(play).toBeEnabled();
    await expect(page.locator('.score-replay-bar > span')).toHaveText([labels.Touch, labels.Button]);
    await expect(page.locator('.score-replay-bar dl')).toHaveCount(0);
    await expect(page.locator('.score-play-stats [role=status]')).toHaveCount(0);
    await expect(judgements.getByRole('tab', { name: labels.ReplayComputed })).toHaveAttribute('aria-selected', 'true');
    await expect(judgements.getByRole('table').locator('tfoot td')).toHaveText(['12', '9', '0', '1', '1', '1', '28']);
    await judgements.getByRole('tab', { name: labels.Recorded }).click();
    await expect(judgements.getByText(labels.NoJudgements)).toBeVisible();
    await expect(judgements.getByRole('table')).toHaveCount(0);
    await expect(page.locator('.score-replay-diff')).toHaveCount(0);
    await expect(page.locator('.score-replay-bar :is(button,input,[role=radio])')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(records).toEqual([recordUrl]);
    await page.goBack();
    await expect(filter).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(1);
    await expect(board).toHaveCount(0);
  });

  test(`${size}: plays the three-note MajdataPlay SDK recording on its captured clock`, async ({ page }) => {
    const requests = await mockScores(page, language);
    // PlaybackRecordingTests drives one device sequence twice. The two
    // recordings differ only in the game's timestamp judgment flag.
    const mapped = size === 'desktop';
    const capture = gameReplay.playback_record;
    const score = mapped
      ? { acc: { dx: 101, classic: 102.5 }, dxScore: 9, comboState: 4 }
      : { acc: { dx: 98.5, classic: 100 }, dxScore: 7, comboState: 2 };
    await page.route('**/maiscore/by-id/' + recorded.id, route => route.fulfill({ json: { ...recorded, ...score } }));
    await page.route('**' + recordUrl, route => route.fulfill({ json: {
      play_record_id: recorded.id,
      playback_record: { ...capture, settings: { ...capture.settings, input_timestamp_judge: mapped } },
    } }));
    await page.route('**/maichart/' + original.id + '/chart', route => route.fulfill({
      contentType: 'text/plain', body: '&first=0\n&inote_4=(120){4},,1,2h[4:2],,,3b,,E',
    }));
    await page.goto('/score?id=' + recorded.id);
    await expect(page.getByRole('tab', { name: labels.ReplayComputed, exact: true })).toBeVisible();
    await expect(page.locator('.score-play-stats [role=status]')).toHaveCount(0);
    const seek = page.locator('.majview-controls input[type="range"]');
    await expect(seek).toBeEnabled();
    await seek.press('End');
    await expect(page.locator('.majview-counter-top')).toContainText('3/3');
    await expect(page.locator('.majview-counter-top')).toContainText('DX Score' + score.dxScore);
    expect(requests).toEqual([recordUrl]);
  });

  test(`${size}: inspects Tap and Hold head deltas without seeking or reloading the replay`, async ({ page }) => {
    const requests = await mockScores(page, language);
    if (size === 'mobile') await page.setViewportSize({ width: 320, height: 720 });
    await page.goto('/score?id=' + recorded.id);
    const panel = page.getByRole('region', { name: labels.Judgements });
    const details = panel.getByRole('tab', { name: labels.Judgements, exact: true });
    const scatter = panel.getByRole('tab', { name: labels.Scatter, exact: true });
    const seek = page.locator('.majview-controls input[type="range"]');
    await expect(seek).toBeEnabled();
    await panel.getByRole('button', { name: 'Hold', exact: true }).click();
    const colors = await panel.locator('thead th[class^=grade-]').evaluateAll(headers => headers.map(h => getComputedStyle(h).color));
    const position = await seek.inputValue();
    await details.press('ArrowRight');
    await expect(scatter).toBeFocused();
    await expect(scatter).toHaveAttribute('aria-selected', 'true');
    await expect(panel.getByRole('table')).toHaveCount(0);
    await expect(panel.getByRole('tablist')).toHaveCount(1);
    const plot = panel.getByRole('img', { name: labels.Scatter });
    // Four taps landed, two star heads and a Hold. Exclude one missed Tap,
    // the Touch, TouchHold and two Slide paths, even though they affect DX.
    const hits = plot.locator('.score-scatter-points circle');
    await expect(hits).toHaveCount(7);
    const legend = panel.locator('.score-scatter-legend button');
    await expect(legend).toHaveText(['Critical', 'Perfect', 'Great', 'Good']);
    expect(await legend.evaluateAll(buttons => new Set(buttons.map(button => button.getBoundingClientRect().top)).size)).toBe(1);
    const [critical, perfect, great, good] = colors;
    expect(critical).toBe('rgb(255, 220, 119)');
    expect(perfect).toBe('rgb(255, 145, 56)');
    expect(await legend.evaluateAll(labels => labels.map(label => getComputedStyle(label).color)))
      .toEqual([critical, perfect, great, good]);
    expect(await hits.evaluateAll(dots => dots.map(dot => getComputedStyle(dot).fill)))
      .toEqual([critical, critical, great, critical, critical, critical, good]);
    await expect(panel.locator('figcaption')).toHaveText('Δ (ms)');
    await expect(plot.locator('text')).toHaveText(['00:00', '00:12']);
    await expect(plot.locator('g.is-origin')).toHaveCount(0);
    for (const [index, readout] of [[2, '00:03.500 · Δ = -60 ms'], [3, '00:04.500 · Δ = 0 ms'], [6, '00:12.000 · Δ = +120 ms']] as const) {
      if (size === 'mobile') await hits.nth(index).tap();
      else await hits.nth(index).hover();
      await expect(panel.locator('figcaption')).toContainText(readout);
    }
    const goodToggle = panel.getByRole('button', { name: 'Good', exact: true });
    if (size === 'mobile') await goodToggle.tap();
    else await goodToggle.press('Space');
    await expect(goodToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(hits).toHaveCount(6);
    await expect(panel.locator('figcaption')).toHaveText('Δ (ms)');
    await expect(plot.locator('circle.grade-good')).toHaveCount(0);
    await goodToggle.click();
    await expect(goodToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(hits).toHaveCount(7);
    await expect(panel.locator('figcaption')).toHaveText('Δ (ms)');
    await scatter.press('ArrowLeft');
    await expect(details).toBeFocused();
    await expect(panel.getByRole('button', { name: 'Hold', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(panel.getByRole('tab', { name: labels.ReplayComputed })).toHaveAttribute('aria-selected', 'true');
    await expect(seek).toHaveValue(position);
    expect(requests).toEqual([recordUrl]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test(`${size}: published Tap counts cannot change a replay computed from chart and IO`, async ({ page }) => {
    const requests = await mockScores(page, language);
    // Press times are exact, but the recorded mode uses delivery frames 20 ms late.
    // The contradictory published score must never change the resulting Perfect 2s.
    const frames = Array.from({ length: 96 * 12 + 120 }, (_, i) => ({
      time: 0.92 + (i - 60) / 60, delta: 1 / 60,
    }));
    const events = Array.from({ length: 96 }, (_, i) => [
      { frame_index: 60 + 12 * i, input_id: 0, state: 1, press_time: 0.9 + 0.2 * i },
      { frame_index: 61 + 12 * i, input_id: 0, state: 0 },
    ]).flat();
    const empty = {
      miss: 0, lateGood: 0, lateGreat3rd: 0, lateGreat2nd: 0, lateGreat: 0, latePerfect3rd: 0, latePerfect2nd: 0,
      perfect: 0, fastPerfect2nd: 0, fastPerfect3rd: 0, fastGreat: 0, fastGreat2nd: 0, fastGreat3rd: 0, fastGood: 0, tooFast: 0,
    };
    await page.route('**/maiscore/by-id/' + recorded.id, route => route.fulfill({ json: {
      ...recorded, acc: { dx: 100, classic: 100 }, dxScore: 288, comboState: 3, judge_style: 0,
      detail: { tap: { ...empty, perfect: 96 }, hold: empty, break: empty, slide: empty, touch: empty },
    } }));
    await page.route('**' + recordUrl, route => route.fulfill({ json: {
      play_record_id: recorded.id,
      playback_record: {
        version: 1, settings: { ...replay.playback_record.settings, input_timestamp_judge: false },
        frames, records: events,
      },
    } }));
    await page.route('**/maichart/' + original.id + '/chart', route => route.fulfill({
      contentType: 'text/plain', body: '&first=0.9\n&inote_4=(150){8}' + '1,'.repeat(96),
    }));
    await page.goto('/score?id=' + recorded.id);
    const status = page.locator('.score-play-stats [role="status"]');
    await expect(status).toContainText(labels.ReplayDiff);
    await expect(status.locator('tbody td')).toHaveText(['288', '192']);
    const seek = page.locator('.majview-controls input[type="range"]');
    // Score computation can finish before WebGL and the transport controls are ready.
    await expect(seek).toBeEnabled();
    // A centered scroll to the seek control must not scroll the oversized backdrop inside the player.
    await seek.evaluate(element => element.scrollIntoView({ block: 'center' }));
    await seek.press('End');
    const counter = page.locator('.majview-counter-top');
    const offset = await counter.evaluate(element =>
      element.getBoundingClientRect().top - element.closest('.majview')!.getBoundingClientRect().top);
    expect(offset).toBeGreaterThanOrEqual(0);
    await expect(counter).toContainText('DX Score192');
    await expect(counter).toContainText('FiNALE100.0000%');
    await expect(page.locator('.score-play-stats details')).toHaveCount(0);
    const breakdown = page.getByRole('table', { name: labels.Judgements });
    const tab = page.getByRole('tab', { name: labels.Recorded, exact: true });
    const computed = page.getByRole('tab', { name: labels.ReplayComputed, exact: true });
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(breakdown.getByRole('columnheader', { name: 'Critical', exact: true })).toHaveCSS('text-align', 'center');
    const tap = breakdown.getByRole('row', { name: /^Tap / });
    await expect(tap.locator('td')).toHaveText(['96', '96', '0', '0', '0', '0', '288']);
    await expect(tap.locator('td').nth(1)).toHaveCSS('text-align', 'center');
    await expect(breakdown.locator('tfoot td').nth(1)).toHaveCSS('text-align', 'center');
    await expect(page.getByText('96 × 3 + 0 × 2 + 0 = 288')).toBeVisible();
    await tap.getByRole('button').click();
    await expect(breakdown.getByText('Late Perfect 2nd').locator('+ dd')).toHaveText('0');
    const beforeTab = await seek.inputValue();
    await tab.press('ArrowRight');
    await expect(computed).toBeFocused();
    await expect(computed).toHaveAttribute('aria-selected', 'true');
    await expect(seek).toHaveValue(beforeTab);
    await expect(tap.locator('td')).toHaveText(['96', '0', '96', '0', '0', '0', '192']);
    await expect(breakdown.getByText('Late Perfect 2nd').locator('+ dd')).toHaveText('96');
    await expect(page.getByText('0 × 3 + 96 × 2 + 0 = 192')).toBeVisible();
    await tab.click();
    await expect(tap.locator('td')).toHaveText(['96', '96', '0', '0', '0', '0', '288']);
    await expect(counter).toContainText('96/96');
    await expect(page.locator('.score-play-stats dd').nth(2)).toHaveText('288');
    await seek.press('Home');
    await expect(counter).toContainText('0/96');
    await seek.press('End');
    await expect(counter).toContainText('DX Score192');
    // The recorded table still shows Critical. All replay hits were Perfect 2nd.
    await page.getByRole('tab', { name: labels.Scatter, exact: true }).click();
    const hits = page.locator('.score-scatter-points circle');
    const perfect = page.getByRole('button', { name: 'Perfect', exact: true });
    await expect(perfect).toHaveCSS('color', 'rgb(255, 145, 56)');
    await expect(hits).toHaveCount(96);
    expect(await hits.evaluateAll(dots => dots.every(dot => getComputedStyle(dot).fill === 'rgb(255, 145, 56)'))).toBe(true);
    await page.getByRole('button', { name: 'Critical', exact: true }).click();
    await expect(hits).toHaveCount(96);
    await perfect.click();
    await expect(hits).toHaveCount(0);
    await expect(page.getByRole('img', { name: labels.Scatter })).toBeVisible();
    await perfect.click();
    await expect(hits).toHaveCount(96);
    expect(requests).toEqual([recordUrl]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test(`${size}: Best 50 links to history and recent plays open a replay directly`, async ({ page }) => {
    const records = await mockScores(page, language);
    await page.goto('/space?id=' + player.username);
    const overview = page.locator('#space-panel-overview');
    const bestHistory = overview.getByRole('link', { name: labels.History });
    await expect(bestHistory).toHaveAttribute('href', '/score?id=' + best.id);
    await expect(bestHistory).toHaveCSS('opacity', '1');
    const recent = overview.locator('[aria-labelledby="space-recent-title"]');
    await recent.getByRole('button', { name: labels.ReplaysOnly }).scrollIntoViewIfNeeded();
    const details = recent.getByRole('link', { name: labels.Details });
    const replayLink = recent.getByRole('link', { name: labels.Replay });
    await expect(details.first()).toBeAttached();
    await expect(replayLink).toHaveCount(0);
    if (size === 'mobile') {
      await expect(details.first()).toHaveCSS('opacity', '1');
      await recent.getByRole('button', { name: labels.ReplaysOnly }).click();
    } else {
      await revealCoverAction(page, details.first(), recent.locator('time').first());
      await expect(details.nth(1)).toHaveCSS('opacity', '0');
      await page.mouse.move(0, 0);
      await expect(details.first()).toHaveCSS('opacity', '0');
      await recent.getByRole('button', { name: dictionary['shared/Pager'].Next }).click();
    }
    await expect(recent.locator('time')).toHaveCount(1);
    await expect(recent.locator('time')).toHaveAttribute('datetime', recorded.timestamp);
    if (size === 'desktop') {
      await revealCoverAction(page, replayLink, recent.locator('time'));
      await replayLink.click();
    } else {
      await expect(replayLink).toHaveCSS('opacity', '1');
      await replayLink.tap();
    }
    await expect(page).toHaveURL('/score?id=' + recorded.id);
    await expect(page.locator('.majview-replay')).toHaveText(viewer.Replay);
    expect(records).toEqual([recordUrl]);
    await page.goBack();
    await expect(page).toHaveURL('/space?id=Aster&' + (size === 'mobile' ? 'recentReplays=1' : 'recentPage=2'));
    await recent.getByRole('button', { name: labels.ReplaysOnly }).scrollIntoViewIfNeeded();
    await expect(replayLink).toHaveAttribute('href', '/score?id=' + recorded.id);
  });
}

test('desktop: personal scores use the best ID and leave the song link intact', async ({ page }) => {
  const records = await mockScores(page, 'en');
  await page.route('**/account/profile', route => route.fulfill({ json: player }));
  const otherScores = Array.from({ length: 24 }, (_, index) => ({
    ...personalBest, id: (100 + index).toString(16).padStart(24, '0'),
    chartInfo: { ...song, title: 'Chart ' + index }, dxScore: 1000 + index,
  }));
  await page.route('**/account/scores', route => route.fulfill({ json: [personalBest, ...otherScores] }));
  await page.route('**/leaderboard/chart/by-level/*', route => route.fulfill({ json: { levelHash, scores: [] } }));
  await page.goto('/user/scores');
  const scores = page.getByRole('main');
  const labels = en['user/scores/ScoresPage'];
  await scores.getByRole('button', { name: labels.SortBy + ' ' + labels.SortByTime }).click();
  await scores.getByRole('menuitemradio', { name: labels.SortByDxScore }).click();
  await scores.getByRole('button', { name: en['shared/Pager'].Next }).click();
  await expect(page).toHaveURL('/user/scores?sort=dxScore&page=2');
  await expect(scores.getByRole('spinbutton')).toHaveValue('2');
  const title = scores.getByRole('link', { name: song.title, exact: true });
  await expect(title).toHaveAttribute('href', '/song?id=' + song.id);
  const history = scores.getByRole('link', { name: en['score/ScorePage'].History });
  await expect(history).toHaveCount(1);
  await expect(history).toHaveAttribute('href', '/score?id=' + best.id);
  await revealCoverAction(page, history, title);
  await page.mouse.move(0, 0);
  await expect(history).toHaveCSS('opacity', '0');
  await title.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(history).toBeFocused();
  await expect(history).toHaveCSS('opacity', '1');
  await history.press('Enter');
  await expect(page).toHaveURL('/score?id=' + best.id);
  await expect(page.getByRole('region', { name: en['score/ScorePage'].HistoryRecords })).toBeVisible();
  await page.getByRole('button', { name: en['score/ScorePage'].Back, exact: true }).click();
  await expect(page).toHaveURL('/user/scores?sort=dxScore&page=2');
  await expect(scores.getByRole('spinbutton')).toHaveValue('2');
  await expect(scores.getByRole('link', { name: song.title, exact: true })).toBeVisible();
  expect(records).toEqual([]);
});

for (const [reason, response] of [
  ['LevelMismatch', { json: { ...chartInfo(original), levelHashes: [null, null, null, 'e'.repeat(64), null, null, null] } }],
  ['MissingMedia', { json: { ...chartInfo(original), resources: { ...chartInfo(original).resources, track: null } } }],
  ['ChartUnavailable', { status: 404 }],
] as const) {
  test(`desktop: ${reason} keeps the score visible but never requests a replay`, async ({ page }) => {
    const records = await mockScores(page, 'en');
    await page.route(`**/maichart/${original.id}/info`, route => route.fulfill(response));
    await page.goto('/score?id=' + recorded.id);
    await expect(page.getByText(en['score/ScorePage'][reason])).toBeVisible();
    await expect(page.locator('main')).toContainText('84.4962%');
    await expect(page.locator('.majview')).toHaveCount(0);
    expect(records).toEqual([]);
  });
}

for (const [scenario, reason, response] of [
  ['wrong play', 'ReplayInvalid', { json: { play_record_id: first.id, ...replay } }],
  ['unsupported version', 'ReplayInvalid', { json: {
    play_record_id: recorded.id, playback_record: { ...replay.playback_record, version: 2 },
  } }],
  ['missing frames', 'ReplayInvalid', { json: {
    play_record_id: recorded.id, playback_record: { ...replay.playback_record, frames: [] },
  } }],
  ['invalid note admission', 'ReplayInvalid', { json: {
    play_record_id: recorded.id,
    playback_record: {
      ...replay.playback_record, settings: { ...replay.playback_record.settings, spawn_leads: [{ hs: 1, slide_sec: 1 }] },
    },
  } }],
  ['missing replay', 'ReplayMissing', { status: 404 }],
] as const) {
  test(`desktop: ${scenario} never falls back to auto preview and allows retry`, async ({ page }) => {
    const records = await mockScores(page, 'en');
    await page.route(recordUrl, route => route.fulfill(response), { times: 1 });
    await page.goto('/score?id=' + recorded.id);
    await expect(page.getByText(en['score/ScorePage'][reason])).toBeVisible();
    await expect(page.locator('.majview')).toHaveCount(0);
    await expect(page.locator('.score-replay-bar, .score-judgements [role=tablist]')).toHaveCount(0);
    await page.getByRole('button', { name: en['score/ScorePage'].Retry }).click();
    await expect(page.getByRole('tab', { name: en['score/ScorePage'].ReplayComputed, exact: true })).toBeVisible();
    await expect(page.locator('.score-play-stats [role=status]')).toHaveCount(0);
    await expect(page.locator('.majview-replay')).toHaveText(en['song/MajView'].Replay);
    expect(records).toEqual([recordUrl, recordUrl]);
  });
}
