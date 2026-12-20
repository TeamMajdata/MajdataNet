import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { endpoints } from '@/config/api';
import type { AdminUser } from '@/types';
import {
  ADMIN_USER_ERRORS, BAN_DURATIONS, BAN_REASON_MAX_LENGTH, adminUserServerErrors, banExpiresAt, toCredential, validateEmail,
  validatePasswords, validateUsername, type AdminUserErrors, type AdminUserField, type BanDuration,
} from '@/utils/adminUserForm';
import { apiRequest, jsonRequest } from '@/utils/apiClient';
import AdminFormModal from './AdminFormModal';
import FormField from './FormField';
import { ADMIN_INPUT_CLASS } from './styles';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** 关闭动画播完，可以卸载这个组件了。 */
  onExited: () => void;
  /** 后端返回的最新账号。 */
  onDone: (user: AdminUser) => void;
}

const banDurationLabelKeys = {
  permanent: 'admin/UsersAdminPage.BanPermanent',
  1: 'admin/UsersAdminPage.BanOneDay',
  3: 'admin/UsersAdminPage.BanThreeDays',
  7: 'admin/UsersAdminPage.BanSevenDays',
  30: 'admin/UsersAdminPage.BanThirtyDays',
  custom: 'admin/UsersAdminPage.BanCustom',
} as const satisfies Record<BanDuration, string>;

/**
 * 表单弹窗共用的提交流程：先显示本地校验的错误，通过后发请求；
 * 后端按字段报的错标到对应的项上，其余的错误用通知显示，表单保持打开。
 */
function useAdminUserSubmit(localErrors: AdminUserErrors, request: () => Promise<AdminUser>, onDone: (user: AdminUser) => void) {
  const { t } = useTranslation();
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<AdminUserErrors>({});
  const [busy, setBusy] = useState(false);
  const errors = { ...localErrors, ...serverErrors };

  const submit = async () => {
    setSubmitted(true);
    if (busy || Object.keys(localErrors).length > 0) return;
    setBusy(true);
    setServerErrors({});
    try {
      onDone(await request());
    } catch (e) {
      const fieldErrors = adminUserServerErrors(e);
      if (fieldErrors) setServerErrors(fieldErrors);
      else toast.error(t('admin/UsersAdminPage.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return {
    busy,
    submit: () => void submit(),
    errorOf: (field: AdminUserField) => (submitted && errors[field] ? t(errors[field]) : undefined),
    /** 用户改了某一项后清掉后端对它的报错。 */
    clearServerError: (field: AdminUserField) => setServerErrors((current) => {
      if (!current[field]) return current;
      const rest = { ...current };
      delete rest[field];
      return rest;
    }),
  };
}

/** 创建账号：跳过注册时的邮箱验证码和人机验证，创建后即可登录。 */
export function AdminUserCreateModal({ open, onClose, onExited, onDone }: ModalProps) {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');

  const localErrors = useMemo<AdminUserErrors>(() => {
    const result: AdminUserErrors = { ...validatePasswords(password, password2) };
    const usernameError = validateUsername(username.trim());
    if (usernameError) result.username = usernameError;
    const emailError = validateEmail(email.trim());
    if (emailError) result.email = emailError;
    return result;
  }, [username, email, password, password2]);
  const { busy, submit, errorOf, clearServerError } = useAdminUserSubmit(localErrors, () => apiRequest<AdminUser>(endpoints.admin.users, jsonRequest('POST', {
    username: username.trim(),
    password: toCredential(password),
    email: email.trim(),
    // 昵称留空时不传，后端用用户名作昵称
    nickname: nickname.trim() || undefined,
  })), onDone);

  return (
    <AdminFormModal id="admin-user-create" open={open} title={t('admin/UsersAdminPage.CreateTitle')} submitLabel={t('admin/UsersAdminPage.Create')}
      busy={busy} onSubmit={submit} onClose={onClose} onExited={onExited}>
      <FormField label={t('admin/UsersAdminPage.FieldUsername')} hint={t('admin/UsersAdminPage.FieldUsernameHint')} error={errorOf('username')}>
        <input name="username" className={ADMIN_INPUT_CLASS} value={username} autoComplete="off"
          onChange={(e) => { setUsername(e.target.value); clearServerError('username'); }} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldNickname')} hint={t('admin/UsersAdminPage.FieldNicknameOptionalHint')}>
        <input name="nickname" className={ADMIN_INPUT_CLASS} value={nickname} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldEmail')} error={errorOf('email')}>
        <input name="email" type="email" className={ADMIN_INPUT_CLASS} value={email} autoComplete="off"
          onChange={(e) => { setEmail(e.target.value); clearServerError('email'); }} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldPassword')} error={errorOf('password')}>
        <input name="password" type="password" className={ADMIN_INPUT_CLASS} value={password} autoComplete="new-password"
          onChange={(e) => { setPassword(e.target.value); clearServerError('password'); }} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldPassword2')} error={errorOf('password2')}>
        <input name="password2" type="password" className={ADMIN_INPUT_CLASS} value={password2} autoComplete="new-password"
          onChange={(e) => setPassword2(e.target.value)} />
      </FormField>
    </AdminFormModal>
  );
}

/** 修改账号资料：昵称、邮箱、简介；用户名不能改（谱面以用户名记录上传者）。 */
export function AdminUserProfileModal({ user, open, onClose, onExited, onDone }: ModalProps & { user: AdminUser }) {
  const { t } = useTranslation();
  const [nickname, setNickname] = useState(user.nickname);
  const [email, setEmail] = useState(user.email ?? '');
  const [introduction, setIntroduction] = useState(user.introduction ?? '');

  const localErrors = useMemo<AdminUserErrors>(() => {
    const result: AdminUserErrors = {};
    if (!nickname.trim()) result.nickname = ADMIN_USER_ERRORS.required;
    // 老账号可能没有邮箱：没改动时不要求补填
    const emailError = email.trim() === (user.email ?? '') ? undefined : validateEmail(email.trim());
    if (emailError) result.email = emailError;
    return result;
  }, [nickname, email, user.email]);
  const { busy, submit, errorOf, clearServerError } = useAdminUserSubmit(localErrors, () => {
    // 只提交改过的项，省略的项后端保持不变
    const body: { nickname?: string; email?: string; introduction?: string } = {};
    if (nickname.trim() !== user.nickname) body.nickname = nickname.trim();
    if (email.trim() !== (user.email ?? '')) body.email = email.trim();
    if (introduction !== (user.introduction ?? '')) body.introduction = introduction;
    return apiRequest<AdminUser>(endpoints.admin.user(user.username), jsonRequest('PATCH', body));
  }, onDone);

  return (
    <AdminFormModal id="admin-user-profile" open={open} title={t('admin/UsersAdminPage.EditTitle', { username: user.username })}
      submitLabel={t('admin/UsersAdminPage.Save')} busy={busy} onSubmit={submit} onClose={onClose} onExited={onExited}>
      <FormField label={t('admin/UsersAdminPage.FieldNickname')} error={errorOf('nickname')}>
        <input name="nickname" className={ADMIN_INPUT_CLASS} value={nickname} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldEmail')} error={errorOf('email')}>
        <input name="email" type="email" className={ADMIN_INPUT_CLASS} value={email} autoComplete="off"
          onChange={(e) => { setEmail(e.target.value); clearServerError('email'); }} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldIntroduction')} hint={t('admin/UsersAdminPage.FieldIntroductionHint')}>
        <textarea name="introduction" rows={4} className={`${ADMIN_INPUT_CLASS} resize-y`} value={introduction}
          onChange={(e) => setIntroduction(e.target.value)} />
      </FormField>
    </AdminFormModal>
  );
}

/** 重置密码：保存后该账号的所有登录会话和机台扫码授权都会失效。 */
export function AdminUserPasswordModal({ user, open, onClose, onExited, onDone }: ModalProps & { user: AdminUser }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const localErrors = useMemo(() => validatePasswords(password, password2), [password, password2]);
  const { busy, submit, errorOf, clearServerError } = useAdminUserSubmit(localErrors,
    () => apiRequest<AdminUser>(endpoints.admin.user(user.username), jsonRequest('PATCH', { password: toCredential(password) })), onDone);

  return (
    <AdminFormModal id="admin-user-password" open={open} title={t('admin/UsersAdminPage.PasswordTitle', { username: user.username })}
      submitLabel={t('admin/UsersAdminPage.ResetPassword')} busy={busy} onSubmit={submit} onClose={onClose} onExited={onExited}>
      <p className="m-0 text-[#a0a0a0] text-sm">{t('admin/UsersAdminPage.PasswordNotice')}</p>
      <FormField label={t('admin/UsersAdminPage.FieldNewPassword')} error={errorOf('password')}>
        <input name="password" type="password" className={ADMIN_INPUT_CLASS} value={password} autoComplete="new-password"
          onChange={(e) => { setPassword(e.target.value); clearServerError('password'); }} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldPassword2')} error={errorOf('password2')}>
        <input name="password2" type="password" className={ADMIN_INPUT_CLASS} value={password2} autoComplete="new-password"
          onChange={(e) => setPassword2(e.target.value)} />
      </FormField>
    </AdminFormModal>
  );
}

/** 封禁账号：可填原因和时长；封禁后该账号的登录会话立即失效。对已封禁的账号再次提交会替换原来的记录。 */
export function AdminUserBanModal({ user, open, onClose, onExited, onDone }: ModalProps & { user: AdminUser }) {
  const { t } = useTranslation();
  const [reason, setReason] = useState(user.ban?.reason ?? '');
  const [duration, setDuration] = useState<BanDuration>('permanent');
  const [customEnd, setCustomEnd] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const customInvalid = duration === 'custom' && banExpiresAt(duration, customEnd) === null;

  const submit = async () => {
    setSubmitted(true);
    const expiresAt = banExpiresAt(duration, customEnd);
    if (busy || expiresAt === null) return;
    setBusy(true);
    try {
      onDone(await apiRequest<AdminUser>(endpoints.admin.userBan(user.username), jsonRequest('PUT', {
        reason: reason.trim() || undefined,
        expiresAt,
      })));
    } catch (e) {
      toast.error(t('admin/UsersAdminPage.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminFormModal id="admin-user-ban" open={open} danger title={t('admin/UsersAdminPage.BanTitle', { username: user.username })}
      submitLabel={t('admin/UsersAdminPage.Ban')} busy={busy} onSubmit={() => void submit()} onClose={onClose} onExited={onExited}>
      <p className="m-0 text-[#a0a0a0] text-sm">{t('admin/UsersAdminPage.BanNotice')}</p>
      <FormField label={t('admin/UsersAdminPage.FieldBanReason')} hint={t('admin/UsersAdminPage.FieldBanReasonHint')}>
        <textarea name="reason" rows={3} maxLength={BAN_REASON_MAX_LENGTH} className={`${ADMIN_INPUT_CLASS} resize-y`} value={reason}
          onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <FormField label={t('admin/UsersAdminPage.FieldBanDuration')}>
        <select name="duration" className={ADMIN_INPUT_CLASS} value={duration} onChange={(e) => setDuration(e.target.value as BanDuration)}>
          {BAN_DURATIONS.map((key) => (
            <option key={key} value={key} className="bg-[rgb(24,24,30)]">{t(banDurationLabelKeys[key])}</option>
          ))}
        </select>
      </FormField>
      {duration === 'custom' && (
        <FormField label={t('admin/UsersAdminPage.FieldBanEnd')} error={submitted && customInvalid ? t('admin/UsersAdminPage.ErrorBanEnd') : undefined}>
          <input name="expiresAt" type="datetime-local" step="1" className={`${ADMIN_INPUT_CLASS} scheme-dark`} value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)} />
        </FormField>
      )}
    </AdminFormModal>
  );
}
