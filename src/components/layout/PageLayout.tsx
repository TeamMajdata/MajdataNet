import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ToastContainer, cssTransition } from 'react-toastify';
import { FaDiscord, FaGithub, FaQq } from 'react-icons/fa';
import 'react-toastify/dist/ReactToastify.css';
import { UnifiedHeader } from '@/components';
import AmbientBackground from './AmbientBackground';
import { useLogoEasterEgg } from '@/components/header/useLogoEasterEgg';
import FloatingButtons from './FloatingButtons';
import ToastIcon from '@/components/ui/ToastIcon';
import { supportsMascot, updateMascotPreferences, useMascotPreferences } from '@/components/mascot/mascotState';
import { useEffect, useSyncExternalStore } from 'react';
import { markBooted } from '@/utils/boot';
import type { PageLayoutProps } from '@/types';


/** 通知进出场动画（样式见 styles/components/toast.css），替换默认的 Bounce */
/** 看板娘只在桌面端出现，页脚的“召唤”按钮也只在桌面端显示 */
const DESKTOP_QUERY = '(min-width: 769px)';
function subscribeDesktop(listener: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

const ToastFade = cssTransition({ enter: 'toast-enter', exit: 'toast-exit', collapseDuration: 200 });

/** 页脚的社区链接 */
const FOOTER_LINKS = [
  { href: 'https://github.com/TeamMajdata/MajdataNet', label: 'GitHub', Icon: FaGithub },
  { href: 'https://discord.gg/AcWgZN7j6K', label: 'Discord', Icon: FaDiscord },
  { href: 'https://qun.qq.com/universal-share/share?ac=1&authKey=2m%2BXMJ2NrjiomE9CYBVp6ys1K9SjAJ3kl%2B3OCfVEff4ffLj3Z%2BYXJIBXbWJrdGvJ&busi_data=eyJncm91cENvZGUiOiI2Njc2NDQzMzgiLCJ0b2tlbiI6IjV0VTk1STl1Ti9RbmhvR0lHdVdySVVpR09DWFk3Y1JGelY0Qlg2YWFmYkxjYlhWZzZraDFUWTlyNHI5N243cG8iLCJ1aW4iOiIxMzIzMjkxMDk0In0%3D&data=oyLVI6BKjGNDg5-SEEe1Qw_DjQ3EnQSayTWrGQBDgGTxOw0_YffoTI_g4KQ3cJLbkkwkmzUxY3cWDqnRk-NTyw&svctype=4&tempid=h5_group_info', label: 'QQ', Icon: FaQq },
] as const;

export default function PageLayout({
  children,
  showFooter = true,
  className = '',
  useAmbientBackground = true,
  centered = false,
}: PageLayoutProps) {
  const { t } = useTranslation();
  const logoEasterEgg = useLogoEasterEgg();
  const { pathname } = useLocation();
  const mascotHidden = useMascotPreferences().hidden === true;
  const desktop = useSyncExternalStore(subscribeDesktop, () => window.matchMedia(DESKTOP_QUERY).matches, () => false);
  // 第一个页面出来了：之后的整页加载改用带页头页脚的版本（见 PageLoading）
  useEffect(markBooted, []);

  return (
    <>
      {/* Background */}
      {useAmbientBackground ? (
        <AmbientBackground />
      ) : (
        <div className="z-[-99] fixed bg-cover bg-center blur-sm brightness-30 w-full h-full"></div>
      )}

      {/* Unified Header */}
      <UnifiedHeader />

      {/* 内容和页脚排成一列并撑满窗口：内容少时页脚贴在窗口底部，内容多时跟在内容后面 */}
      <div className="flex flex-col min-h-[calc(100dvh-var(--content-top-spacing-large))]">
      <main className={`flex-1 mx-auto mt-3 sm:mt-4 px-3 sm:px-4 w-full max-w-7xl min-w-0 ${centered ? 'flex flex-col justify-center' : ''} ${className}`}>{children}</main>

      <FloatingButtons />

      {/* Footer */}
      {showFooter && (
        <footer className="mt-8 sm:mt-10 px-4 sm:px-6 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))] border-white/[0.07] border-t">
          {/* 居中排版：左下角固定的 Live2D 看板娘不会挡住内容 */}
          <div className="mx-auto max-w-320">
            <div className="flex flex-col items-center gap-5">
              <div className="flex md:flex-row flex-col items-center gap-3 md:text-left text-center">
                {/* 和顶栏 Logo 一样，点 xxlb 头像出“不要点我”彩蛋 */}
                <img className="rounded-lg ring-1 ring-white/15 w-9 h-9 cursor-pointer" src="/salt.webp" alt="" aria-hidden="true" loading="lazy" onClick={logoEasterEgg} />
                <div>
                  <div className="font-semibold text-white text-base tracking-tight">
                    Majdata<span className="text-blue-300">.Net</span>
                  </div>
                  <div className="text-white/50 text-sm">{t("shared/PageLayout.FooterCommunity")}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {FOOTER_LINKS.map(({ href, label, Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={label}
                    title={label}
                    className="place-items-center grid bg-white/[0.04] hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-xl w-10 h-10 text-white/60 hover:text-white transition-colors"
                  >
                    <Icon aria-hidden="true" className="w-[18px] h-[18px]" />
                  </a>
                ))}
                <Link
                  to="/minigame"
                  title={t("shared/PageLayout.MiniGame")}
                  className="group flex items-center gap-2 bg-white/[0.04] hover:bg-white/10 ml-1 pr-3 pl-1 border border-white/10 hover:border-white/20 rounded-xl h-10 text-white/60 hover:text-white text-sm no-underline transition-colors"
                >
                  <img className="rounded-lg w-8 h-8 object-cover group-hover:rotate-6 transition-transform" loading="lazy" src="/bee.webp" alt="" aria-hidden="true" />
                  {t("shared/PageLayout.MiniGame")}
                </Link>
                {/* 小小蓝白被右键隐藏后，从这里重新召唤 */}
                {mascotHidden && desktop && supportsMascot(pathname) && (
                  <button
                    type="button"
                    data-testid="mascot-show"
                    onClick={() => updateMascotPreferences({ hidden: false })}
                    className="group flex items-center gap-2 bg-white/[0.04] hover:bg-white/10 pr-3 pl-1 border border-white/10 hover:border-white/20 rounded-xl h-10 text-white/60 hover:text-white text-sm transition-colors cursor-pointer"
                  >
                    <img className="rounded-lg w-8 h-8 object-cover group-hover:-rotate-6 transition-transform" loading="lazy" src="/salt.webp" alt="" aria-hidden="true" />
                    {t("shared/PageLayout.ShowMascot")}
                  </button>
                )}
              </div>
            </div>

            <div className="mx-auto mt-4 max-w-xl text-white/35 text-xs text-center">
              {t("shared/PageLayout.FooterCopyright")}
            </div>
          </div>
        </footer>
      )}
      </div>

      {/* Toast Container */}
      <ToastContainer
        position="bottom-center"
        autoClose={3000}
        hideProgressBar
        newestOnTop={false}
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="dark"
        icon={ToastIcon}
        closeButton={false}
        transition={ToastFade}
      />
    </>
  );
}
