import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useSWR, { useSWRConfig } from 'swr';
import { AdminUserBanModal, AdminUserCreateModal, AdminUserPasswordModal, AdminUserProfileModal } from '@/components/admin/AdminUserModals';
import {
  ADMIN_DANGER_SMALL_BUTTON_CLASS, ADMIN_INPUT_CLASS, ADMIN_PANEL_CLASS, ADMIN_PANEL_HEADING_CLASS, ADMIN_PRIMARY_BUTTON_CLASS,
  ADMIN_SMALL_BUTTON_CLASS,
} from '@/components/admin/styles';
import UserGroupChip from '@/components/admin/UserGroupChip';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SectionLoading from '@/components/ui/SectionLoading';
import UserAvatar from '@/components/user/UserAvatar';
import { endpoints } from '@/config/api';
import { useUserContext } from '@/hooks';
import { USER_GROUPS, type AdminUser, type AdminUserState, type UserGroup, type UserGroupsInfo } from '@/types';
import { ApiError, apiFetcher, apiRequest } from '@/utils/apiClient';
import { formatBeijingDateTime } from '@/utils/beijingTime';
import { displayedUserGroups, isAdministrator, userGroupText } from '@/utils/userGroups';

type ModalKind = 'create' | 'profile' | 'password' | 'ban';
/** 需要先确认的操作：加入或移出管理员组、解除封禁。 */
type Confirmation = { kind: 'group'; group: UserGroup; add: boolean } | { kind: 'unban' };

const stateLabelKeys = {
  ok: 'admin/UsersAdminPage.StateOk',
  pendingVerification: 'admin/UsersAdminPage.StatePendingVerification',
  banned: 'admin/UsersAdminPage.StateBanned',
} as const satisfies Record<AdminUserState, string>;

const stateBadgeClasses = {
  ok: 'bg-[rgba(34,197,94,0.15)] text-[#86efac] border-[rgba(34,197,94,0.4)]',
  pendingVerification: 'bg-[rgba(234,179,8,0.15)] text-[#fde047] border-[rgba(234,179,8,0.4)]',
  banned: 'bg-[rgba(239,68,68,0.15)] text-[#fca5a5] border-[rgba(239,68,68,0.4)]',
} as const satisfies Record<AdminUserState, string>;

/** 弹窗里的操作成功后的提示。 */
const doneMessageKeys = {
  profile: 'admin/UsersAdminPage.Saved',
  password: 'admin/UsersAdminPage.PasswordReset',
  ban: 'admin/UsersAdminPage.Banned',
} as const satisfies Record<Exclude<ModalKind, 'create'>, string>;

const sectionHeadingClass = 'm-0 mb-3 font-semibold text-white! text-base! text-left!';

/** 一个账号的资料、身份组和封禁状态，以及对应的操作。 */
function AdminUserPanel({ user, onChanged, onOpenModal }: {
  user: AdminUser;
  /** 账号变了：传后端返回的最新账号，没有时重新拉取。 */
  onChanged: (user?: AdminUser) => void;
  onOpenModal: (kind: ModalKind) => void;
}) {
  const { t } = useTranslation();
  const { username: currentUsername } = useUserContext();
  const { mutate: mutateCache } = useSWRConfig();
  const isSelf = user.username === currentUsername;
  const [busyGroup, setBusyGroup] = useState<UserGroup | null>(null);
  // 确认框的内容和显隐分开存：关闭动画期间文字不能变空。
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  // 网页还不认识的组也列出来，才能把它从账号上去掉。
  const groupOptions = [...USER_GROUPS, ...user.groups.filter((group) => !USER_GROUPS.includes(group))];

  const changeGroup = async (group: UserGroup, add: boolean) => {
    setBusyGroup(group);
    try {
      const changed = await apiRequest<UserGroupsInfo>(endpoints.admin.userGroup(user.username, group), { method: add ? 'PUT' : 'DELETE' });
      const groupName = userGroupText(t, group).label;
      toast.success(add ? t('admin/UsersAdminPage.GroupAdded', { group: groupName }) : t('admin/UsersAdminPage.GroupRemoved', { group: groupName }));
      onChanged({ ...user, groups: changed.groups });
      // 管理员属于所有组：加入或移出管理员会改变每个组的成员列表。
      for (const affected of group === 'administrator' ? USER_GROUPS : [group]) void mutateCache(endpoints.admin.groupMembers(affected));
      return true;
    } catch (e) {
      toast.error(t('admin/UsersAdminPage.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
      return false;
    } finally {
      setBusyGroup(null);
    }
  };

  const toggleGroup = (group: UserGroup, add: boolean) => {
    // 管理员组能管理所有账号，加入和移出都先确认一次。
    if (group === 'administrator') {
      setConfirmation({ kind: 'group', group, add });
      setConfirming(true);
    } else {
      void changeGroup(group, add);
    }
  };

  const confirm = async () => {
    if (!confirmation) return;
    setConfirmBusy(true);
    try {
      if (confirmation.kind === 'group') {
        // 失败时留着确认框，方便直接重试
        if (await changeGroup(confirmation.group, confirmation.add)) setConfirming(false);
        return;
      }
      const changed = await apiRequest<AdminUser>(endpoints.admin.userBan(user.username), { method: 'DELETE' });
      toast.success(t('admin/UsersAdminPage.Unbanned'));
      setConfirming(false);
      onChanged(changed);
    } catch (e) {
      toast.error(t('admin/UsersAdminPage.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setConfirmBusy(false);
    }
  };

  const confirmText = confirmation?.kind === 'unban'
    ? { title: t('admin/UsersAdminPage.UnbanTitle'), message: t('admin/UsersAdminPage.ConfirmUnban', { username: user.username }), label: t('admin/UsersAdminPage.Unban') }
    : confirmation?.add
      ? { title: t('admin/UsersAdminPage.GrantAdminTitle'), message: t('admin/UsersAdminPage.ConfirmGrantAdmin', { username: user.username }), label: t('admin/UsersAdminPage.GrantAdmin') }
      : { title: t('admin/UsersAdminPage.RevokeAdminTitle'), message: t('admin/UsersAdminPage.ConfirmRevokeAdmin', { username: user.username }), label: t('admin/UsersAdminPage.RevokeAdmin') };

  return (
    <section className={`${ADMIN_PANEL_CLASS} flex flex-col gap-6`} aria-label={t('admin/UsersAdminPage.AccountOf', { username: user.username })}>
      <div className="flex sm:flex-row flex-col sm:items-start gap-4">
        <UserAvatar username={user.username} className="rounded-full w-16 h-16 object-cover shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className={`${ADMIN_PANEL_HEADING_CLASS} break-all`}>{user.nickname || user.username}</h2>
            <span className={`px-2 py-0.5 border rounded-md text-xs ${stateBadgeClasses[user.state] ?? stateBadgeClasses.ok}`}>
              {stateLabelKeys[user.state] ? t(stateLabelKeys[user.state]) : user.state}
            </span>
            {displayedUserGroups(user.groups).map((group) => <UserGroupChip key={group} group={group} />)}
          </div>
          <p className="m-0 mt-1 text-[#a0a0a0] text-sm break-all">@{user.username}</p>
          <dl className="gap-x-4 gap-y-1 grid grid-cols-[auto_minmax(0,1fr)] m-0 mt-3 text-sm">
            <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.FieldEmail')}</dt>
            <dd className="m-0 text-[#e5e5e5] break-all">{user.email || t('admin/UsersAdminPage.None')}</dd>
            <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.JoinDate')}</dt>
            <dd className="m-0 text-[#e5e5e5]">{formatBeijingDateTime(user.joinDate)}</dd>
            <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.AccountId')}</dt>
            <dd className="m-0 text-[#e5e5e5] break-all"><code>{user.id}</code></dd>
            <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.FieldIntroduction')}</dt>
            <dd className="m-0 text-[#e5e5e5] break-words whitespace-pre-wrap">{user.introduction || t('admin/UsersAdminPage.None')}</dd>
          </dl>
        </div>
        <div className="flex sm:flex-col flex-wrap gap-2 shrink-0">
          <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => onOpenModal('profile')}>{t('admin/UsersAdminPage.EditProfile')}</button>
          <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => onOpenModal('password')}>{t('admin/UsersAdminPage.ResetPassword')}</button>
          <Link className={`${ADMIN_SMALL_BUTTON_CLASS} text-center`} to={`/space?id=${encodeURIComponent(user.username)}`}>{t('admin/UsersAdminPage.ViewSpace')}</Link>
        </div>
      </div>

      <div>
        <h3 className={sectionHeadingClass}>{t('admin/UsersAdminPage.GroupsHeading')}</h3>
        <ul className="flex flex-col gap-2 m-0 p-0 list-none">
          {groupOptions.map((group) => {
            const { label, description } = userGroupText(t, group);
            const checked = user.groups.includes(group);
            // 后端不允许管理员把自己移出管理员组。
            const lockedSelf = isSelf && group === 'administrator' && checked;
            // 管理员属于所有组，其他组不能单独移出，要先取消管理员身份。
            const included = group !== 'administrator' && isAdministrator(user.groups);
            const locked = lockedSelf || included;
            return (
              <li key={group}>
                <label className={`flex items-start gap-3 bg-white/3 p-3 border border-white/10 rounded-xl ${locked ? 'opacity-70' : 'cursor-pointer'}`}>
                  <input type="checkbox" className="mt-1 w-4 h-4 accent-[#3b82f6] shrink-0" checked={checked}
                    disabled={locked || busyGroup !== null} onChange={(e) => toggleGroup(group, e.target.checked)} />
                  <span className="min-w-0">
                    <span className="block font-medium text-[#e5e5e5] text-sm">{label} <code className="ml-1 font-normal text-[#a0a0a0] text-xs">{group}</code></span>
                    {description && <span className="block mt-0.5 text-[#a0a0a0] text-xs">{description}</span>}
                    {lockedSelf && <span className="block mt-0.5 text-[#a0a0a0] text-xs">{t('admin/UsersAdminPage.CannotRevokeSelf')}</span>}
                    {included && <span className="block mt-0.5 text-[#a0a0a0] text-xs">{t('admin/UsersAdminPage.IncludedByAdministrator')}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <h3 className={sectionHeadingClass}>{t('admin/UsersAdminPage.BanHeading')}</h3>
        {user.state === 'banned' ? (
          <div className="bg-[rgba(239,68,68,0.08)] p-3 border border-[rgba(239,68,68,0.3)] rounded-xl">
            {user.ban ? (
              <dl className="gap-x-4 gap-y-1 grid grid-cols-[auto_minmax(0,1fr)] m-0 text-sm">
                <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.FieldBanReason')}</dt>
                <dd className="m-0 text-[#e5e5e5] break-words whitespace-pre-wrap">{user.ban.reason || t('admin/UsersAdminPage.None')}</dd>
                <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.BannedAt')}</dt>
                <dd className="m-0 text-[#e5e5e5]">{formatBeijingDateTime(user.ban.bannedAt)}</dd>
                <dt className="text-[#a0a0a0]">{t('admin/UsersAdminPage.BanExpiresAt')}</dt>
                <dd className="m-0 text-[#e5e5e5]">{user.ban.expiresAt ? formatBeijingDateTime(user.ban.expiresAt) : t('admin/UsersAdminPage.BanPermanent')}</dd>
              </dl>
            ) : (
              <p className="m-0 text-[#e5e5e5] text-sm">{t('admin/UsersAdminPage.BanWithoutRecord')}</p>
            )}
            <div className="flex flex-wrap gap-2 mt-3">
              <button type="button" className={ADMIN_SMALL_BUTTON_CLASS}
                onClick={() => { setConfirmation({ kind: 'unban' }); setConfirming(true); }}>
                {t('admin/UsersAdminPage.Unban')}
              </button>
              <button type="button" className={ADMIN_DANGER_SMALL_BUTTON_CLASS} onClick={() => onOpenModal('ban')}>{t('admin/UsersAdminPage.ChangeBan')}</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 m-0 min-w-48 text-[#a0a0a0] text-sm">{isSelf ? t('admin/UsersAdminPage.CannotBanSelf') : t('admin/UsersAdminPage.NotBanned')}</p>
            <button type="button" disabled={isSelf} className={ADMIN_DANGER_SMALL_BUTTON_CLASS} onClick={() => onOpenModal('ban')}>{t('admin/UsersAdminPage.Ban')}</button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirming}
        danger={confirmation?.kind === 'group'}
        busy={confirmBusy}
        title={confirmText.title}
        message={confirmText.message}
        confirmLabel={confirmText.label}
        onConfirm={() => void confirm()}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}

/**
 * 账号管理：按用户名查找一个账号，查看并修改资料、重置密码、调整身份组、封禁或解封；也可以直接创建账号。
 * 正在查看的用户名放在地址栏的 ?username= 里，身份组页面的成员可以直接链接过来。
 */
export default function UsersAdminPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const username = searchParams.get('username')?.trim() ?? '';
  const [input, setInput] = useState(username);
  // 地址栏里的用户名变了（例如从身份组页面点进来、浏览器后退）时，输入框跟着变。
  const [syncedUsername, setSyncedUsername] = useState(username);
  if (syncedUsername !== username) {
    setSyncedUsername(username);
    setInput(username);
  }
  const { data: user, error, isLoading, mutate } = useSWR<AdminUser>(username ? endpoints.admin.user(username) : null, apiFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  // 弹窗的种类和显隐分开存：关闭时先播退出动画，期间内容不能变空。
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const openModal = (kind: ModalKind) => {
    setModal(kind);
    setModalOpen(true);
  };
  const closeModal = () => setModalOpen(false);
  const modalProps = { open: modalOpen, onClose: closeModal, onExited: () => setModal(null) };

  const search = (e: FormEvent) => {
    e.preventDefault();
    const name = input.trim();
    if (name === username) void mutate();
    else setSearchParams(name ? { username: name } : {});
  };

  /** 弹窗里的操作成功：关掉弹窗，提示，并用后端返回的账号更新页面。 */
  const done = (kind: keyof typeof doneMessageKeys) => (changed: AdminUser) => {
    closeModal();
    toast.success(t(doneMessageKeys[kind]));
    void mutate(changed, { revalidate: false });
  };

  return (
    <div className="flex flex-col gap-6">
      <section className={ADMIN_PANEL_CLASS} aria-label={t('admin/UsersAdminPage.Find')}>
        <form className="flex flex-wrap gap-2" onSubmit={search}>
          <input name="username" type="search" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="off"
            placeholder={t('admin/UsersAdminPage.FindPlaceholder')} aria-label={t('admin/UsersAdminPage.FindPlaceholder')}
            className={`${ADMIN_INPUT_CLASS} flex-1 w-auto min-w-48`} />
          <button type="submit" disabled={!input.trim()} className={ADMIN_PRIMARY_BUTTON_CLASS}>{t('admin/UsersAdminPage.Find')}</button>
          <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => openModal('create')}>{t('admin/UsersAdminPage.Create')}</button>
        </form>
        <p className="m-0 mt-2 text-[#a0a0a0] text-xs">{t('admin/UsersAdminPage.FindHint')}</p>
      </section>

      {!username ? null : isLoading ? (
        <SectionLoading className="py-10" />
      ) : error ? (
        <div className={`${ADMIN_PANEL_CLASS} flex flex-col items-center gap-3 text-[#e5e5e5]`}>
          <p className="m-0">
            {error instanceof ApiError && error.status === 404
              ? t('admin/UsersAdminPage.NoSuchUser', { username })
              : t('admin/UsersAdminPage.LoadFailed')}
          </p>
          {!(error instanceof ApiError && error.status === 404) && (
            <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => void mutate()}>{t('admin/UsersAdminPage.Retry')}</button>
          )}
        </div>
      ) : user && (
        // 换了账号就重新挂载，上一个账号的确认框和忙碌状态不会带过来
        <AdminUserPanel key={user.id} user={user} onOpenModal={openModal}
          onChanged={(changed) => void mutate(changed, { revalidate: !changed })} />
      )}

      {modal === 'create' && (
        <AdminUserCreateModal {...modalProps} onDone={(created) => {
          closeModal();
          toast.success(t('admin/UsersAdminPage.Created', { username: created.username }));
          setSearchParams({ username: created.username });
        }} />
      )}
      {user && modal === 'profile' && <AdminUserProfileModal user={user} {...modalProps} onDone={done('profile')} />}
      {user && modal === 'password' && <AdminUserPasswordModal user={user} {...modalProps} onDone={done('password')} />}
      {user && modal === 'ban' && <AdminUserBanModal user={user} {...modalProps} onDone={done('ban')} />}
    </div>
  );
}
