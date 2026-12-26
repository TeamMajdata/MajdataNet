export const CDN_ORIGIN = 'https://cdn.majdata.net';
export const CDN_PATH = '/__cdn';

/** 供开发服务器和直接使用 info 资源地址的页面共用，其他来源保持原样。 */
export function proxyCdnUrl(url: string): string {
  return url.startsWith(CDN_ORIGIN + '/') ? CDN_PATH + url.slice(CDN_ORIGIN.length) : url;
}
