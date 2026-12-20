import type { TFunction } from 'i18next';
import type { UserGroup } from '@/types';

const groupLabelKeys = {
  administrator: 'shared/UserGroups.Administrator',
  eventOrganizer: 'shared/UserGroups.EventOrganizer',
} as const satisfies Record<UserGroup, string>;

const groupDescriptionKeys = {
  administrator: 'shared/UserGroups.AdministratorDescription',
  eventOrganizer: 'shared/UserGroups.EventOrganizerDescription',
} as const satisfies Record<UserGroup, string>;

/** 管理员的数值所有位都是 1，属于每一个用户组：后端在管理员的 groups 里列出全部组名。 */
export function isAdministrator(groups: readonly UserGroup[]): boolean {
  return groups.includes('administrator');
}

/** 界面上显示的组：管理员只显示“管理员”，不把它自动拥有的其他组逐个列出来。 */
export function displayedUserGroups(groups: readonly UserGroup[]): readonly UserGroup[] {
  return isAdministrator(groups) ? ['administrator'] : groups;
}

/** 用户组的显示名和说明；后端只返回组名，网页还不认识的组原样显示组名、没有说明。 */
export function userGroupText(t: TFunction, group: UserGroup): { label: string; description: string | null } {
  return group in groupLabelKeys
    ? { label: t(groupLabelKeys[group]), description: t(groupDescriptionKeys[group]) }
    : { label: group, description: null };
}
