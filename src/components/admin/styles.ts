/** 管理后台各页共用的外观：面板、输入框和几种按钮。 */
export const ADMIN_PANEL_CLASS = 'bg-[rgba(255,255,255,0.05)] shadow-[0_8px_32px_rgba(0,0,0,0.2)] backdrop-blur-md p-4 sm:p-6 border border-white/10 rounded-2xl';
export const ADMIN_PANEL_HEADING_CLASS = 'm-0 font-semibold text-white! text-lg! text-left!';
export const ADMIN_INPUT_CLASS = 'w-full rounded-lg bg-white/5 border border-white/15 px-3 py-2 text-[#e5e5e5] text-sm outline-none focus:border-white/40 disabled:opacity-60';
export const ADMIN_SMALL_BUTTON_CLASS = 'bg-white/5 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed px-3 py-1.5 border border-white/15 rounded-lg text-[#e5e5e5] text-sm no-underline cursor-pointer whitespace-nowrap';
export const ADMIN_DANGER_SMALL_BUTTON_CLASS = `${ADMIN_SMALL_BUTTON_CLASS} hover:bg-[rgba(239,68,68,0.2)] hover:text-[#fca5a5]`;
export const ADMIN_PRIMARY_BUTTON_CLASS = 'bg-[#3b82f6] hover:bg-[#2563eb] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-1.5 border-none rounded-lg font-medium text-white text-sm cursor-pointer whitespace-nowrap';
export const ADMIN_DANGER_BUTTON_CLASS = 'bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-1.5 border-none rounded-lg font-medium text-white text-sm cursor-pointer whitespace-nowrap';
/** 弹窗底部的次要按钮（取消）。 */
export const ADMIN_SECONDARY_BUTTON_CLASS = 'bg-white/5 hover:bg-white/10 disabled:opacity-60 px-4 py-1.5 border border-white/15 rounded-lg text-[#e5e5e5] text-sm cursor-pointer whitespace-nowrap';
