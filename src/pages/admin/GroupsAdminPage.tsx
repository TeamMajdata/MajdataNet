import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import useSWR, { useSWRConfig } from 'swr';
import AdminUserRow from '@/components/admin/AdminUserRow';
import {
  ADMIN_DANGER_SMALL_BUTTON_CLASS, ADMIN_INPUT_CLASS, ADMIN_PANEL_CLASS, ADMIN_PANEL_HEADING_CLASS, ADMIN_PRIMARY_BUTTON_CLASS,
  ADMIN_SMALL_BUTTON_CLASS,
} from '@/components/admin/styles';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import SectionLoading from '@/components/ui/SectionLoading';
import { endpoints } from '@/config/api';
import { useUserContext } from '@/hooks';
import { USER_GROUPS, type UserGroup, type UserGroupsInfo } from '@/types';
import { ApiError, apiFetcher, apiRequest } from '@/utils/apiClient';
import { isAdministrator, userGroupText } from '@/utils/userGroups';

const swrOptions = { revalidateOnFocus: false, shouldRetryOnError: false } as const;

/** 一个用户组的成员：列出、按用户名加入、移出。 */
function GroupPanel({ group }: { group: UserGroup }) {
  const { t } = useTranslation();
  const { username: currentUsername } = useUserContext();
  const { mutate: mutateCache } = useSWRConfig();
  const { data: members, error, mutate } = useSWR<UserGroupsInfo[]>(endpoints.admin.groupMembers(group), apiFetcher, swrOptions);
  const [username, setUsername] = useState('');
  const [adding, setAdding] = useState(false);
  // 确认框的对象和显隐分开存：关闭动画期间文字不能变空。
  const [removeTarget, setRemoveTarget] = useState<UserGroupsInfo | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { label: groupName, description } = userGroupText(t, group);

  /** 成员变了：这个组的列表、其他组列表里这个人的组标签、账号管理页里的这个账号都要更新。 */
  const refresh = (changed: UserGroupsInfo) => {
    void mutate();
    for (const other of USER_GROUPS) {
      if (other !== group) void mutateCache(endpoints.admin.groupMembers(other));
    }
    void mutateCache(endpoints.admin.user(changed.username));
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const name = username.trim();
    if (!name || adding) return;
    setAdding(true);
    try {
      const changed = await apiRequest<UserGroupsInfo>(endpoints.admin.userGroup(name, group), { method: 'PUT' });
      toast.success(t('admin/GroupsAdminPage.Added', { username: changed.username, group: groupName }));
      setUsername('');
      refresh(changed);
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 404
        ? t('admin/GroupsAdminPage.NoSuchUser', { username: name })
        : t('admin/GroupsAdminPage.ChangeFailed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setAdding(false);
    }
  };

  const remove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const changed = await apiRequest<UserGroupsInfo>(endpoints.admin.userGroup(removeTarget.username, group), { method: 'DELETE' });
      toast.success(t('admin/GroupsAdminPage.Removed', { username: changed.username, group: groupName }));
      setConfirmingRemove(false);
      refresh(changed);
    } catch (e) {
      // 失败时留着确认框，方便直接重试
      toast.error(t('admin/GroupsAdminPage.ChangeFailed', { message: e instanceof Error ? e.message : String(e) }));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <section className={ADMIN_PANEL_CLASS} aria-labelledby={`admin-group-${group}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={`admin-group-${group}`} className={ADMIN_PANEL_HEADING_CLASS}>{groupName}</h2>
        <code className="text-[#a0a0a0] text-xs">{group}</code>
        {members && <span className="text-[#a0a0a0] text-xs">{t('admin/GroupsAdminPage.MemberCount', { count: members.length })}</span>}
      </div>
      {description && <p className="m-0 mt-2 text-[#a0a0a0] text-sm">{description}</p>}

      <form className="flex flex-wrap gap-2 mt-4" onSubmit={(e) => void add(e)}>
        <input name="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off"
          placeholder={t('admin/GroupsAdminPage.UsernamePlaceholder')}
          aria-label={t('admin/GroupsAdminPage.AddLabel', { group: groupName })}
          className={`${ADMIN_INPUT_CLASS} flex-1 w-auto min-w-48`} />
        <button type="submit" disabled={adding || !username.trim()} className={ADMIN_PRIMARY_BUTTON_CLASS}>
          {t('admin/GroupsAdminPage.Add')}
        </button>
      </form>

      {error ? (
        <div className="flex flex-col items-center gap-3 py-8 text-[#e5e5e5]">
          <p className="m-0">{t('admin/GroupsAdminPage.LoadFailed')}</p>
          <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => void mutate()}>{t('admin/GroupsAdminPage.Retry')}</button>
        </div>
      ) : !members ? (
        <SectionLoading className="py-8" />
      ) : members.length === 0 ? (
        <p className="m-0 py-8 text-[#a0a0a0] text-sm text-center">{t('admin/GroupsAdminPage.NoMembers')}</p>
      ) : (
        <ul className="m-0 mt-2 p-0 divide-y divide-white/10 list-none">
          {members.map((member) => {
            // 后端不允许管理员把自己移出管理员组，免得最后一名管理员失去权限。
            const isSelf = group === 'administrator' && member.username === currentUsername;
            // 管理员属于所有组，只能从管理员组移出。
            const viaAdministrator = group !== 'administrator' && isAdministrator(member.groups);
            return (
              <AdminUserRow key={member.id} username={member.username} groups={member.groups}>
                <button type="button" disabled={isSelf || viaAdministrator}
                  title={isSelf ? t('admin/GroupsAdminPage.CannotRemoveSelf') : viaAdministrator ? t('admin/GroupsAdminPage.AdministratorInEveryGroup') : undefined}
                  className={ADMIN_DANGER_SMALL_BUTTON_CLASS}
                  onClick={() => { setRemoveTarget(member); setConfirmingRemove(true); }}>
                  {t('admin/GroupsAdminPage.Remove')}
                </button>
              </AdminUserRow>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirmingRemove}
        danger
        busy={removing}
        title={t('admin/GroupsAdminPage.RemoveTitle')}
        message={group === 'administrator'
          ? t('admin/GroupsAdminPage.ConfirmRemoveAdministrator', { username: removeTarget?.username ?? '', group: groupName })
          : t('admin/GroupsAdminPage.ConfirmRemove', { username: removeTarget?.username ?? '', group: groupName })}
        confirmLabel={t('admin/GroupsAdminPage.Remove')}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmingRemove(false)}
      />
    </section>
  );
}

/** 身份组管理：每个用户组一块，说明它能做什么、有哪些成员，并可按用户名加入或移出。 */
export default function GroupsAdminPage() {
  const { t } = useTranslation();
  const { data: groups, error, mutate } = useSWR<UserGroup[]>(endpoints.admin.groups, apiFetcher, swrOptions);

  if (error) {
    return (
      <div className={`${ADMIN_PANEL_CLASS} flex flex-col items-center gap-3 text-[#e5e5e5]`}>
        <p className="m-0">{t('admin/GroupsAdminPage.LoadFailed')}</p>
        <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => void mutate()}>{t('admin/GroupsAdminPage.Retry')}</button>
      </div>
    );
  }
  if (!groups) return <SectionLoading className="py-10" />;

  // 网页认识的组按固定顺序排在前面，后端新增的组跟在后面。
  const ordered = [...USER_GROUPS.filter((group) => groups.includes(group)), ...groups.filter((group) => !USER_GROUPS.includes(group))];
  return (
    <div className="flex flex-col gap-6">
      <p className="m-0 text-[#a0a0a0] text-sm">{t('admin/GroupsAdminPage.Intro')}</p>
      {ordered.map((group) => <GroupPanel key={group} group={group} />)}
    </div>
  );
}
