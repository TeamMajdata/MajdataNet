import { useTranslation } from 'react-i18next';
import type { UserGroup } from '@/types';
import { userGroupText } from '@/utils/userGroups';

const chipClasses = {
  administrator: 'bg-[rgba(239,68,68,0.15)] text-[#fca5a5] border-[rgba(239,68,68,0.4)]',
  eventOrganizer: 'bg-[rgba(59,130,246,0.15)] text-[#93c5fd] border-[rgba(59,130,246,0.4)]',
} as const satisfies Record<UserGroup, string>;

/** 一个用户组的小标签；后端新增了网页还不认识的组时原样显示组名。 */
export default function UserGroupChip({ group }: { group: UserGroup }) {
  const { t } = useTranslation();
  return (
    <span className={`inline-block px-2 py-0.5 border rounded-full text-xs whitespace-nowrap ${chipClasses[group] ?? 'bg-white/5 text-[#a0a0a0] border-white/15'}`}>
      {userGroupText(t, group).label}
    </span>
  );
}
