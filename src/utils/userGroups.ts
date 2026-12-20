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

/** 用户组的显示名和说明；后端只返回组名，网页还不认识的组原样显示组名、没有说明。 */
export function userGroupText(t: TFunction, group: UserGroup): { label: string; description: string | null } {
  return group in groupLabelKeys
    ? { label: t(groupLabelKeys[group]), description: t(groupDescriptionKeys[group]) }
    : { label: group, description: null };
}
