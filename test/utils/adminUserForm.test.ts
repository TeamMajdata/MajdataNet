import { md5 } from 'js-md5';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_USER_ERRORS, adminUserServerErrors, banExpiresAt, toCredential, validateEmail, validatePasswords, validateUsername,
} from '@/utils/adminUserForm';
import { ApiError } from '@/utils/apiClient';

describe('validateUsername', () => {
  it('accepts what registration accepts', () => {
    for (const username of ['a', 'Bob_01', 'a-b', 'x'.repeat(24)]) {
      expect(validateUsername(username)).toBeUndefined();
    }
  });

  it('refuses an empty, too long or non-ASCII username', () => {
    expect(validateUsername('')).toBe(ADMIN_USER_ERRORS.required);
    for (const username of ['x'.repeat(25), 'has space', '用户', 'a.b', 'a@b']) {
      expect(validateUsername(username)).toBe(ADMIN_USER_ERRORS.username);
    }
  });
});

describe('validateEmail', () => {
  it('only checks the shape', () => {
    expect(validateEmail('bob@example.com')).toBeUndefined();
    expect(validateEmail('')).toBe(ADMIN_USER_ERRORS.required);
    for (const email of ['bob', 'bob@', '@example.com', 'bob @example.com', 'a@b@c']) {
      expect(validateEmail(email)).toBe(ADMIN_USER_ERRORS.email);
    }
  });
});

describe('validatePasswords', () => {
  it('requires a password and the same one twice', () => {
    expect(validatePasswords('', '')).toEqual({ password: ADMIN_USER_ERRORS.required });
    expect(validatePasswords('secret', 'secreT')).toEqual({ password2: ADMIN_USER_ERRORS.passwordMismatch });
    expect(validatePasswords('secret', 'secret')).toEqual({});
  });
});

describe('toCredential', () => {
  it('is the MD5 the sign-in form sends, so the account can sign in with the password', () => {
    expect(toCredential('secret')).toBe(md5('secret'));
    expect(toCredential('secret')).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe('adminUserServerErrors', () => {
  it('maps the account error codes of the backend to the fields they are about', () => {
    expect(adminUserServerErrors(new ApiError(400, 60101, 'x'))).toEqual({ password: ADMIN_USER_ERRORS.required });
    expect(adminUserServerErrors(new ApiError(400, 60102, 'x'))).toEqual({ email: ADMIN_USER_ERRORS.email });
    expect(adminUserServerErrors(new ApiError(409, 60103, 'x'))).toEqual({ username: ADMIN_USER_ERRORS.usernameTaken });
    expect(adminUserServerErrors(new ApiError(409, 60104, 'x'))).toEqual({ email: ADMIN_USER_ERRORS.emailTaken });
  });

  it('leaves every other failure to the caller', () => {
    expect(adminUserServerErrors(new ApiError(400, 40000, 'x'))).toBeNull();
    expect(adminUserServerErrors(new ApiError(500, undefined, 'x'))).toBeNull();
    expect(adminUserServerErrors(new Error('offline'))).toBeNull();
  });
});

describe('banExpiresAt', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');

  it('omits the end of a permanent ban', () => {
    expect(banExpiresAt('permanent', '2099-01-01T00:00:00', now)).toBeUndefined();
  });

  it('counts a preset in whole days from now', () => {
    expect(banExpiresAt('1', '', now)).toBe('2026-12-21T00:00:00.000Z');
    expect(banExpiresAt('30', '', now)).toBe('2027-01-19T00:00:00.000Z');
  });

  it('reads a custom end as Beijing time with seconds and offset', () => {
    expect(banExpiresAt('custom', '2026-12-20T08:00:01', now)).toBe('2026-12-20T08:00:01+08:00');
    expect(banExpiresAt('custom', '2026-12-21T09:30', now)).toBe('2026-12-21T09:30:00+08:00');
  });

  it('refuses a custom end that is missing, unreadable or not later than now', () => {
    expect(banExpiresAt('custom', '', now)).toBeNull();
    expect(banExpiresAt('custom', 'soon', now)).toBeNull();
    // 北京时间 08:00 正好是现在。
    expect(banExpiresAt('custom', '2026-12-20T08:00:00', now)).toBeNull();
    expect(banExpiresAt('custom', '2026-12-19T23:00:00', now)).toBeNull();
  });
});
