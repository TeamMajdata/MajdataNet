import useSWR from 'swr';
import { endpoints } from '@/config/api';
import type { SessionInfo, UserGroup } from '@/types';
import { apiFetcher } from '@/utils/apiClient';
import { useUserContext } from './useUserContext';

const noGroups: UserGroup[] = [];

export interface SessionGroupsState {
  /** 当前会话实际能用的用户组；未登录、请求失败或旧版后端时为空。 */
  groups: UserGroup[];
  isLoading: boolean;
}

/** 当前会话能用的用户组，读 account/session；未登录不发请求。 */
export function useSessionGroups(): SessionGroupsState {
  const { user, isLoading: isUserLoading } = useUserContext();
  const { data, error } = useSWR<SessionInfo>(user ? endpoints.account.session : null, apiFetcher, {
    shouldRetryOnError: false,
    revalidateOnFocus: false,
  });
  return {
    groups: data?.groups ?? noGroups,
    isLoading: isUserLoading || (!!user && !data && !error),
  };
}

/** 管理员属于所有用户组，后端会把全部组名列出来；单独认 administrator 是为了网页还不认识的新组。 */
export function hasUserGroup(groups: readonly UserGroup[], group: UserGroup): boolean {
  return groups.includes('administrator') || groups.includes(group);
}
