import type { ReactNode } from 'react';

/** 表单里的一项：标签在上，下面是控件，再下面是错误（优先）或提示。 */
export default function FormField({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="font-medium text-[#e5e5e5] text-sm">{label}</span>
      {children}
      {error
        ? <span role="alert" className="text-[#fca5a5] text-xs">{error}</span>
        : hint && <span className="text-[#a0a0a0] text-xs">{hint}</span>}
    </label>
  );
}
