import { m } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import DownloadManagerButton from '@/components/download/DownloadManagerButton';
import { FLOATING_BUTTON_CLASS, FLOATING_BUTTON_HOVER, FLOATING_BUTTON_TAP } from './floatingButtonStyles';

/**
 * 浮动按钮组件
 * 下载管理器 + 返回顶部（语言设置已移到顶栏）
 */
export default function FloatingButtons() {
  const { pathname } = useLocation();

  // 编辑器是整屏工作区，不需要浮动按钮。
  // 按 pathname 直接隐藏（而不是等编辑器页面挂载完），这样懒加载切换过去的过程中也不会残留上一页的按钮。
  if (pathname === '/editor') return null;

  // 成绩页两侧没有足够留白时，按钮随正文排在页脚前，不遮住回放全屏键和历史行操作。
  const placement = pathname === '/score' ? 'max-[77rem]:static max-[77rem]:flex-row max-[77rem]:justify-center' : '';

  return (
    <div className={`right-3 sm:right-4 md:right-6 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] sm:bottom-4 md:bottom-6 z-100 fixed flex flex-col items-center gap-2 md:gap-3 ${placement}`}>
      {/* Download Manager */}
      <DownloadManagerButton />

      {/* Go to Top Button */}
      <m.button
        className={`${FLOATING_BUTTON_CLASS} text-base md:text-[1.1rem] select-none`}
        onClick={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        whileHover={FLOATING_BUTTON_HOVER}
        whileTap={FLOATING_BUTTON_TAP}
        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
        aria-label="回到顶部"
      >
        ↑
      </m.button>
    </div>
  );
}
