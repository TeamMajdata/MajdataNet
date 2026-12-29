import { m } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { LuDownload, LuLoaderCircle } from 'react-icons/lu';
import { toggleDownloadManager, useDownloadManager } from '@/utils/downloadManager';
import { FLOATING_BUTTON_CLASS, FLOATING_BUTTON_HOVER, FLOATING_BUTTON_TAP } from '@/components/layout/floatingButtonStyles';

/**
 * 下载管理器入口：固定在右下角，返回顶部按钮的显隐不影响下载动画落点。
 * 有任务在下载时图标转圈，角标是任务数；有失败任务时角标变红。
 */
export default function DownloadManagerButton() {
  const { t } = useTranslation();
  const { tasks, open, pulse } = useDownloadManager();
  const active = tasks.filter((task) => task.status === 'downloading').length;
  const failed = tasks.some((task) => task.status === 'failed');
  const badge = active > 0 ? String(active) : failed ? '!' : '';

  return (
    <m.button
      type="button"
      // 飞入动画靠这个标记找到落点
      data-download-manager-anchor=""
      aria-label={t('shared/DownloadManager.Open')}
      title={t('shared/DownloadManager.Open')}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={toggleDownloadManager}
      className={FLOATING_BUTTON_CLASS}
      whileHover={FLOATING_BUTTON_HOVER}
      whileTap={FLOATING_BUTTON_TAP}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
    >
      {/* key 变化时重播一次“被砸中”的弹跳；平时（pulse 为 0）保持静止 */}
      <m.span
        key={pulse}
        className="place-items-center grid"
        initial={{ scale: 1 }}
        animate={pulse > 0 ? { scale: [1, 1.28, 1] } : { scale: 1 }}
        transition={{ duration: 0.42, ease: 'easeOut' }}
      >
        {active > 0 ? (
          <LuLoaderCircle aria-hidden="true" className="w-5 h-5 md:w-[22px] md:h-[22px] animate-spin" />
        ) : (
          <LuDownload aria-hidden="true" className="w-5 h-5 md:w-[22px] md:h-[22px]" />
        )}
      </m.span>

      {badge && (
        <span
          aria-hidden="true"
          className={`-top-1 -right-1 absolute grid place-items-center px-1 border rounded-full min-w-5 h-5 font-semibold text-[0.65rem] tabular-nums ${
            active > 0
              ? 'bg-blue-500 border-blue-300/40 text-white'
              : 'bg-red-500 border-red-300/40 text-white'
          }`}
        >
          {badge}
        </span>
      )}
    </m.button>
  );
}
