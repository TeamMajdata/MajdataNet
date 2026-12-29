/** 交给浏览器滚到准确的零点，尊重系统的减少动态效果设置。 */
export function scrollToTop(): void {
  if (window.scrollY <= 0) return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
}
