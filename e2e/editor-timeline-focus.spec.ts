import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * 拖完波形时间轴后，焦点该不该回到文本编辑器（issue #100）。
 *
 * 鼠标拖动要还焦点，方便接着打字；触摸拖动不能还，否则 iOS / iPadOS 会在松手时弹出系统键盘。
 * 判断依据是输入方式而不是窗口宽度：iPad 和横屏手机的视口都比手机布局的断点（820px）宽。
 */
const chart = ['&title=Timeline focus fixture', '&artist=E2E', '&first=0', '&des=someone', '', '&lv_5=13+', '&inote_5=(120){4}1,2,3,4,5,6,7,8,', ''].join('\n');

async function openChart(page: Page) {
  await page.route('**/api3/**', route => route.fulfill({ status: 401 }));
  await page.addInitScript(({ chart }) => {
    localStorage.setItem('languageChoice', 'zh');
    (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker = async () => ({
      name: 'focus-fixture',
      async getFileHandle(name: string) {
        if (name !== 'maidata.txt') throw new DOMException(`missing ${name}`, 'NotFoundError');
        return {
          name,
          getFile: async () => new File([chart], name, { type: 'text/plain' }),
          createWritable: async () => ({ write: async () => {}, close: async () => {} }),
        };
      },
    });
  }, { chart });
  await page.goto('/editor');
  await page.getByRole('button', { name: '打开文件夹' }).click();
  await expect(page.locator('.monaco-editor .view-line').first()).toBeVisible();
  await expect(page.locator('.editor-timeline .majview-timeline')).toBeVisible();
}

/** 时间轴上从右往左的一段拖动（往后拖），避开角上的缩放按钮 */
async function dragPath(page: Page) {
  const box = await page.locator('.editor-timeline .majview-timeline').boundingBox();
  if (!box) throw new Error('timeline has no box');
  const y = box.y + box.height / 2;
  return [0.6, 0.55, 0.5, 0.45].map((ratio) => ({ x: box.x + box.width * ratio, y }));
}

async function touchDrag(page: Page) {
  const path = await dragPath(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [path[0]] });
  for (const point of path.slice(1)) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function mouseDrag(page: Page) {
  const path = await dragPath(page);
  await page.mouse.move(path[0].x, path[0].y);
  await page.mouse.down();
  for (const point of path.slice(1)) await page.mouse.move(point.x, point.y);
  await page.mouse.up();
}

/** 记下时间轴收到的松手事件，确认拖动真的走到了松手这一步 */
const watchRelease = (page: Page) => page.evaluate(() => {
  const state = window as unknown as { __released: string[] };
  state.__released = [];
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, (event) => state.__released.push((event as PointerEvent).pointerType));
  }
});

const released = (page: Page) => page.evaluate(() => (window as unknown as { __released: string[] }).__released);

const editorFocused = (page: Page) => page.evaluate(() => Boolean(document.activeElement?.closest('.monaco-editor')));

for (const [device, viewport] of [
  ['tablet', { width: 1180, height: 820 }],
  ['landscape phone', { width: 932, height: 430 }],
] as const) {
  test.describe(device, () => {
    test.use({ viewport, hasTouch: true });

    test(`desktop: touch-dragging the timeline on a ${device} leaves the text editor unfocused`, async ({ page }) => {
      await openChart(page);
      await watchRelease(page);
      await touchDrag(page);
      await expect.poll(() => released(page)).toEqual(['touch']);
      expect(await editorFocused(page)).toBe(false);
    });
  });
}

test.describe('tablet with a mouse', () => {
  test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

  test('desktop: a mouse drag still returns focus to the text editor after a touch drag', async ({ page }) => {
    await openChart(page);
    await watchRelease(page);
    await touchDrag(page);
    await mouseDrag(page);
    await expect.poll(() => released(page)).toEqual(['touch', 'mouse']);
    expect(await editorFocused(page)).toBe(true);
  });
});
