/** 只标记成绩提交时明确上报的移动平台。 */
export function getMobileScorePlatform(userAgent?: string | null): 'Android' | 'iOS' | null {
  if (typeof userAgent !== 'string') return null;
  const ua = userAgent.replaceAll('_', ' ');
  // Android 也会声明 Linux，iPhone / iPad 常带有 “like Mac OS X”。
  if (/\bandroid\b/i.test(ua)) return 'Android';
  if (/\b(?:ios|ipados|iphone(?:player)?|ipad|ipod)\b/i.test(ua)) return 'iOS';
  return null;
}
