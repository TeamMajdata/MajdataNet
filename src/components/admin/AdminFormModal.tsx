import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '@/components/ui/Modal';
import { ADMIN_DANGER_BUTTON_CLASS, ADMIN_PRIMARY_BUTTON_CLASS, ADMIN_SECONDARY_BUTTON_CLASS } from './styles';

/**
 * 管理后台里带表单的小弹窗：标题、表单内容、取消和提交按钮。
 * 表单内容的状态由调用方在挂载时初始化，所以每次打开都要重新挂载（用 onExited 通知父组件卸载）。
 */
export default function AdminFormModal({ id, open, title, submitLabel, busy, danger = false, onSubmit, onClose, onExited, children }: {
  /** 用来给标题生成唯一的 id。 */
  id: string;
  open: boolean;
  title: string;
  submitLabel: string;
  /** 提交中：按钮禁用，Esc 和点遮罩不关闭。 */
  busy: boolean;
  /** 危险操作（例如封禁）用红色提交按钮。 */
  danger?: boolean;
  onSubmit: () => void;
  onClose: () => void;
  /** 关闭动画播完，可以卸载这个组件了。 */
  onExited: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Modal open={open} onClose={onClose} onExitComplete={onExited} dismissible={!busy} scrollable labelledBy={`${id}-title`} className="p-5 sm:p-6 max-w-md">
      <h2 id={`${id}-title`} className="m-0 mb-5 font-semibold text-white! text-lg! text-left!">{title}</h2>
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        {children}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" disabled={busy} onClick={onClose} className={ADMIN_SECONDARY_BUTTON_CLASS}>{t('admin/AdminLayout.Cancel')}</button>
          <button type="submit" disabled={busy} className={danger ? ADMIN_DANGER_BUTTON_CLASS : ADMIN_PRIMARY_BUTTON_CLASS}>{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}
