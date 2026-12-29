import { useSyncExternalStore } from 'react';
import { m } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { LuArrowUp } from 'react-icons/lu';
import { useLocation } from 'react-router-dom';
import DownloadManagerButton from '@/components/download/DownloadManagerButton';
import { scrollToTop } from '@/utils/scrollUtils';
import { FLOATING_BUTTON_CLASS, FLOATING_BUTTON_HOVER, FLOATING_BUTTON_TAP } from './floatingButtonStyles';

function subscribeScroll(listener: () => void) {
  window.addEventListener('scroll', listener, { passive: true });
  return () => window.removeEventListener('scroll', listener);
}

function BackToTop() {
  const { t } = useTranslation();
  const visible = useSyncExternalStore(subscribeScroll, () => window.scrollY > 0, () => false);
  if (!visible) return null;
  return (
    <m.button
      type="button"
      className={FLOATING_BUTTON_CLASS}
      onClick={scrollToTop}
      whileHover={FLOATING_BUTTON_HOVER}
      whileTap={FLOATING_BUTTON_TAP}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      aria-label={t('shared/PageLayout.BackToTop')}
      title={t('shared/PageLayout.BackToTop')}
    >
      <LuArrowUp aria-hidden="true" className="size-5 md:size-[22px]" />
    </m.button>
  );
}

export default function FloatingButtons() {
  const { pathname } = useLocation();
  if (pathname === '/editor') return null;

  return (
    <div
      className="fixed z-100 flex flex-col items-center gap-2 md:gap-3 pointer-events-none
        [--inset:0.75rem] sm:[--inset:1rem] md:[--inset:1.5rem]
        right-[calc(var(--inset)+env(safe-area-inset-right))] bottom-[calc(var(--inset)+env(safe-area-inset-bottom))]"
      onKeyDown={event => {
        // 在回放页用空格激活按钮时，不同时切换播放状态。
        if (event.code === 'Space') event.stopPropagation();
      }}
    >
      <BackToTop />
      <DownloadManagerButton />
    </div>
  );
}
