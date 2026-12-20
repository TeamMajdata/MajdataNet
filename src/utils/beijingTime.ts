import { getLocale } from '@/i18n';

let cachedLocale: string | undefined;
let cachedFormat: Intl.DateTimeFormat | undefined;

/** 把时间显示成北京时间的“年-月-日 时:分”，按当前界面语言排版；管理后台的时间都按北京时间显示，和活动表单一致。 */
export function formatBeijingDateTime(value: string | number | Date): string {
  const locale = getLocale();
  if (!cachedFormat || cachedLocale !== locale) {
    cachedLocale = locale;
    cachedFormat = new Intl.DateTimeFormat(locale, {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  }
  return cachedFormat.format(new Date(value));
}
