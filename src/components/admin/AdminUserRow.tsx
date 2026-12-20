import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import UserAvatar from '@/components/user/UserAvatar';
import type { UserGroup } from '@/types';
import { displayedUserGroups } from '@/utils/userGroups';
import UserGroupChip from './UserGroupChip';

/** 管理后台里的一行账号：头像、用户名（链接到账号管理页）、所属用户组，右侧放操作按钮。 */
export default function AdminUserRow({ username, groups, children }: { username: string; groups: readonly UserGroup[]; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <UserAvatar username={username} className="rounded-full w-9 h-9 object-cover shrink-0" />
      <div className="flex-1 min-w-0">
        <Link to={`/admin/users?username=${encodeURIComponent(username)}`}
          className="block font-medium text-[#e5e5e5] hover:text-white text-sm truncate underline-offset-2 hover:underline">
          @{username}
        </Link>
        <div className="flex flex-wrap gap-1.5 mt-1">
          {displayedUserGroups(groups).map((group) => <UserGroupChip key={group} group={group} />)}
        </div>
      </div>
      {children && <div className="flex gap-2 shrink-0">{children}</div>}
    </li>
  );
}
