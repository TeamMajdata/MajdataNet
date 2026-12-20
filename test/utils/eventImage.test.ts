import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/utils/apiClient';
import { eventImageSrc, uploadEventImage } from '@/utils/eventImage';

afterEach(() => vi.unstubAllGlobals());

describe('event images', () => {
  it('reads a banner by its storage key through api/eventimage', () => {
    expect(eventImageSrc('EventImages/0123456789abcdef0123456789abcdef.webp'))
      .toBe('/api3/api/eventimage/EventImages/0123456789abcdef0123456789abcdef.webp');
    // 一个还没有图片的活动不请求任何地址。
    expect(eventImageSrc('')).toBeUndefined();
  });

  it('uploads a banner as the image field of a multipart form and returns its key', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ imageKey: 'EventImages/fedcba9876543210fedcba9876543210.webp' }));
    vi.stubGlobal('fetch', fetcher);
    const file = new File([new Uint8Array(4)], 'banner.png', { type: 'image/png' });

    await expect(uploadEventImage(file)).resolves.toBe('EventImages/fedcba9876543210fedcba9876543210.webp');

    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('/api3/api/eventimage');
    expect(init).toMatchObject({ method: 'POST', credentials: 'include' });
    // 不手动设置 Content-Type：浏览器要自己带上 multipart 的 boundary。
    expect(init!.headers).toBeUndefined();
    expect((init!.body as FormData).get('image')).toBe(file);
  });

  it('fails with the status of the backend when the upload is refused', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ code: 41300, message: 'The image must not be larger than 10 MB' }, { status: 413 })));

    const error = await uploadEventImage(new File([], 'banner.png')).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 413, code: 41300 });
  });
});
