import { endpoints } from '@/config/api';
import { apiRequest } from './apiClient';

/** 后端接受的横幅图片上限（EventImageController.MaxImageBytes）。 */
export const EVENT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** 后端能解码的图片格式；上传后统一转成 WebP，最长边不超过 1920 像素。 */
export const EVENT_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp';

/**
 * 活动横幅的地址。活动只保存图片在对象存储中的 key，由 api/eventimage 重定向到实际文件；
 * 还没有图片（新建活动尚未上传）时返回 undefined，img 不发请求。
 */
export function eventImageSrc(imageKey: string): string | undefined {
  return imageKey ? endpoints.event.image(imageKey) : undefined;
}

/** 上传一张横幅图片，返回要保存到活动 imageKey 里的 key；需要 eventOrganizer 或 administrator 组。 */
export async function uploadEventImage(file: File): Promise<string> {
  const form = new FormData();
  form.append('image', file);
  const { imageKey } = await apiRequest<{ imageKey: string }>(endpoints.event.imageUpload, { method: 'POST', body: form });
  return imageKey;
}
