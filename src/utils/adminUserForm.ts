import { md5 } from 'js-md5';
import { ApiError } from './apiClient';
import { fromBeijingInput } from './eventForm';

/** 账号表单里可能出错的项。 */
export type AdminUserField = 'username' | 'nickname' | 'email' | 'password' | 'password2';

export const ADMIN_USER_ERRORS = {
  required: 'admin/UsersAdminPage.ErrorRequired',
  username: 'admin/UsersAdminPage.ErrorUsername',
  usernameTaken: 'admin/UsersAdminPage.ErrorUsernameTaken',
  email: 'admin/UsersAdminPage.ErrorEmail',
  emailTaken: 'admin/UsersAdminPage.ErrorEmailTaken',
  passwordMismatch: 'admin/UsersAdminPage.ErrorPasswordMismatch',
} as const;

export type AdminUserErrorKey = typeof ADMIN_USER_ERRORS[keyof typeof ADMIN_USER_ERRORS];
export type AdminUserErrors = Partial<Record<AdminUserField, AdminUserErrorKey>>;

/** 与注册相同的用户名规则：1–24 个 ASCII 字母、数字、连字符或下划线。 */
const usernamePattern = /^[A-Za-z0-9_-]{1,24}$/;
/** 只粗查格式，和后端一样不验证邮箱是否存在。 */
const emailPattern = /^[^\s@]+@[^\s@]+$/;

export function validateUsername(username: string): AdminUserErrorKey | undefined {
  if (!username) return ADMIN_USER_ERRORS.required;
  return usernamePattern.test(username) ? undefined : ADMIN_USER_ERRORS.username;
}

export function validateEmail(email: string): AdminUserErrorKey | undefined {
  if (!email) return ADMIN_USER_ERRORS.required;
  return emailPattern.test(email) ? undefined : ADMIN_USER_ERRORS.email;
}

/** 新密码和确认密码：都要填，且一致。 */
export function validatePasswords(password: string, password2: string): AdminUserErrors {
  if (!password) return { password: ADMIN_USER_ERRORS.required };
  return password === password2 ? {} : { password2: ADMIN_USER_ERRORS.passwordMismatch };
}

/** 后端保存的是客户端提交的凭据字符串：和注册、登录一样先取 MD5，账号才能用这个密码登录。 */
export function toCredential(password: string): string {
  return md5(password);
}

/** 把后端的账号错误码对应到表单项；不认识的错误返回 null，由调用方整体提示。 */
export function adminUserServerErrors(error: unknown): AdminUserErrors | null {
  if (!(error instanceof ApiError)) return null;
  switch (error.code) {
    case 60101: return { password: ADMIN_USER_ERRORS.required };
    case 60102: return { email: ADMIN_USER_ERRORS.email };
    case 60103: return { username: ADMIN_USER_ERRORS.usernameTaken };
    case 60104: return { email: ADMIN_USER_ERRORS.emailTaken };
    default: return null;
  }
}

/** 封禁时长的选项；custom 由管理员填写结束时间（北京时间）。 */
export const BAN_DURATIONS = ['permanent', '1', '3', '7', '30', 'custom'] as const;
export type BanDuration = typeof BAN_DURATIONS[number];

export const BAN_REASON_MAX_LENGTH = 500;

/**
 * 算出封禁请求里的 expiresAt。
 * @returns 带秒和时区的时间；永久封禁为 undefined（请求里省略该字段）；自定义时间没填或不晚于现在时为 null。
 */
export function banExpiresAt(duration: BanDuration, customEnd: string, now: number = Date.now()): string | undefined | null {
  if (duration === 'permanent') return undefined;
  if (duration !== 'custom') return new Date(now + Number(duration) * 24 * 60 * 60 * 1000).toISOString();
  if (!customEnd) return null;
  const expiresAt = fromBeijingInput(customEnd);
  const time = Date.parse(expiresAt);
  return Number.isFinite(time) && time > now ? expiresAt : null;
}
