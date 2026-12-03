import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

const chartIds = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
const titles = ['Download without video', 'Download with video'];
const placeholderImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

/** Hold each video's response so the test controls when all files have finished downloading. */
async function mockDownloads(page: Page) {
  const videos = new Map<string, Route>();
  await page.addInitScript(() => localStorage.setItem('languageChoice', 'en'));
  await page.route('**/api3/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const chartId = path.split('/').at(-2)!;
    if (path.endsWith('/video')) {
      videos.set(chartId, route);
      return;
    }
    if (path.endsWith('/image') || path.includes('/avatar/')) {
      await route.fulfill({ body: placeholderImage, contentType: 'image/png' });
      return;
    }
    if (path.endsWith('/track') || path.endsWith('/chart')) {
      await route.fulfill({ body: 'Download fixture', contentType: 'application/octet-stream' });
      return;
    }
    if (path.endsWith('/songlist')) {
      await route.fulfill({ json: { id: 'downloads', name: 'Downloads', createdBy: 'owner', visibility: 1, items: chartIds, count: chartIds.length } });
      return;
    }
    if (path.endsWith('/maichart/info')) {
      await route.fulfill({ json: chartIds.map((id, index) => ({
        metadata: { id, title: titles[index], artist: 'Fixture', uploader: 'owner', designer: 'Fixture', levels: ['3'], hash: id, tags: [], publicTags: [], timestamp: '2026-09-20T00:00:00Z' },
        resources: {},
        levelHashes: [],
      })) });
      return;
    }
    if (path.endsWith('/maichart/interactsum')) {
      await route.fulfill({ json: chartIds.map((id) => ({ chartId: id, plays: 0, score: 0, upvotes: 0, downvotes: 0, comments: 0, myVote: 0 })) });
      return;
    }
    await route.fulfill({ json: path.endsWith('/account/profile') ? { username: 'viewer' } : [] });
  });
  return videos;
}

for (const viewport of ['desktop', 'mobile']) {
  test(`${viewport}: download notifications close five seconds after completion`, async ({ page }) => {
    const videos = await mockDownloads(page);
    await page.goto('/collection?id=downloads');

    for (const [index, id] of chartIds.entries()) {
      await page.locator(`[id="${id}"]`).getByRole('button', { name: 'Download', exact: true }).click();
      await page.locator('[data-format="zip"]').click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.locator('.download-toast').filter({ hasText: titles[index] })).toContainText('Downloading');
    }
    await expect.poll(() => videos.size).toBe(2);
    // Keep the pointer away from notifications so pauseOnHover does not pause their timers.
    await page.mouse.move(0, 0);
    const firstToast = page.locator('.download-toast').filter({ hasText: titles[0] });
    const secondToast = page.locator('.download-toast').filter({ hasText: titles[1] });

    // A slow pending file must keep the notification open beyond the completion timeout.
    await page.waitForTimeout(5500);
    await expect(firstToast).toContainText('Downloading');
    await expect(secondToast).toContainText('Downloading');

    const firstDownload = page.waitForEvent('download');
    await videos.get(chartIds[0])!.fulfill({ status: 404, body: '' });
    expect((await firstDownload).suggestedFilename()).toBe(`${titles[0]}.zip`);
    await expect(firstToast).toContainText('Download complete');
    await page.waitForTimeout(4000);
    await expect(firstToast).toBeVisible();
    await expect(secondToast).toContainText('Downloading');

    const secondDownload = page.waitForEvent('download');
    await videos.get(chartIds[1])!.fulfill({ body: 'Video fixture', contentType: 'video/mp4' });
    expect((await secondDownload).suggestedFilename()).toBe(`${titles[1]}.zip`);
    await expect(secondToast).toContainText('Download complete');
    // Each completed download has its own five-second timer, including one with no optional video.
    await expect(firstToast).toHaveCount(0, { timeout: 2500 });
    await expect(secondToast).toBeVisible();
    await expect(secondToast).toHaveCount(0, { timeout: 6000 });
  });
}
