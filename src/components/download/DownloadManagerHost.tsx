import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { m } from 'framer-motion';
import { dismissDownloadFlight, pulseDownloadManager, useDownloadManager } from '@/utils/downloadManager';
import DownloadManagerModal from './DownloadManagerModal';
import type { DownloadFlight } from '@/types';

const COVER_SIZE = 44;
const FLIGHT_SECONDS = 0.62;

/** 从下载按钮飞向浮动图标的封面小图；到达后让图标弹一下 */
function FlyingCover({ flight }: { flight: DownloadFlight }) {
  // 落点用浮动按钮当前的位置：路由切换后按钮会重新挂载，但位置不变
  const target = useMemo(() => {
    const anchor = document.querySelector<HTMLElement>('[data-download-manager-anchor]');
    const rect = anchor?.getBoundingClientRect();
    if (rect && rect.width > 0) return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    return { x: window.innerWidth - 48, y: window.innerHeight - 96 };
  }, []);

  return (
    <m.div
      className="top-0 left-0 absolute border border-white/25 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.55)] overflow-hidden"
      style={{ width: COVER_SIZE, height: COVER_SIZE }}
      initial={{
        x: flight.from.x + flight.from.width / 2 - COVER_SIZE / 2,
        y: flight.from.y + flight.from.height / 2 - COVER_SIZE / 2,
        scale: 1,
        opacity: 1,
      }}
      animate={{
        x: target.x - COVER_SIZE / 2,
        y: target.y - COVER_SIZE / 2,
        scale: 0.3,
        opacity: 0.1,
      }}
      transition={{ duration: FLIGHT_SECONDS, ease: [0.35, 0.65, 0.3, 1] }}
      onAnimationComplete={() => {
        dismissDownloadFlight(flight.key);
        pulseDownloadManager();
      }}
    >
      <img src={flight.coverUrl} alt="" className="w-full h-full object-cover" draggable={false} />
    </m.div>
  );
}

/**
 * 挂在 App 根部的下载管理器宿主：弹窗 + 飞入动画层。
 * 放在路由外面，切换页面时不会卸载，任务和管理器开关状态都保持不变。
 * 入口按钮只在 PageLayout 的 FloatingButtons 里渲染一份，这里不再重复渲染。
 */
export default function DownloadManagerHost() {
  const { flights } = useDownloadManager();

  return (
    <>
      <DownloadManagerModal />
      {flights.length > 0 && createPortal(
        <div aria-hidden="true" className="z-[9999] fixed inset-0 pointer-events-none">
          {flights.map((flight) => <FlyingCover key={flight.key} flight={flight} />)}
        </div>,
        document.body,
      )}
    </>
  );
}
