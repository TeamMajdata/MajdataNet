/** 右侧浮动按钮（返回顶部、下载管理器）共用的外观 */
export const FLOATING_BUTTON_CLASS = "w-11 h-11 md:w-[50px] md:h-[50px] bg-slate-800/85 border border-white/15 rounded-full text-white cursor-pointer backdrop-blur-[10px] flex items-center justify-center font-bold no-underline relative pointer-events-auto select-none focus-visible:outline-2 focus-visible:outline-sky-300 focus-visible:outline-offset-2 p-0 m-0 leading-none text-center shadow-[0_20px_60px_rgba(0,0,0,0.4),0_8px_32px_rgba(0,0,0,0.2),inset_0_2px_0_rgba(255,255,255,0.08)] touch-manipulation";

export const FLOATING_BUTTON_HOVER = {
  backgroundColor: 'rgba(45, 45, 50, 0.95)',
  boxShadow: '0 12px 35px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.1)',
  y: -3,
};

export const FLOATING_BUTTON_TAP = {
  backgroundColor: 'rgba(45, 45, 50, 0.95)',
  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(255, 255, 255, 0.05)',
  y: -1,
};
