import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import useSWR from 'swr';
import { LuCalendarCog, LuClipboardCheck, LuUserCog, LuUsers } from 'react-icons/lu';
import { PageLayout } from '@/components';
import { ADMIN_PANEL_CLASS } from '@/components/admin/styles';
import SectionLoading from '@/components/ui/SectionLoading';
import { endpoints } from '@/config/api';
import { hasUserGroup, useSessionGroups } from '@/hooks';
import type { EventApplication } from '@/types';
import { apiFetcher } from '@/utils/apiClient';

const tabs = [
  { to: '/admin/events', labelKey: 'admin/AdminLayout.TabEvents', Icon: LuCalendarCog },
  { to: '/admin/event-applications', labelKey: 'admin/AdminLayout.TabEventApplications', Icon: LuClipboardCheck },
  { to: '/admin/groups', labelKey: 'admin/AdminLayout.TabGroups', Icon: LuUsers },
  { to: '/admin/users', labelKey: 'admin/AdminLayout.TabUsers', Icon: LuUserCog },
] as const;

/**
 * 管理后台的外壳：标题、各管理页的页签，以及权限检查。
 * 只有 administrator 组能看到子页面；子页面因此可以直接请求 api/admin/*，不用各自再判断。
 */
export default function AdminLayout() {
  const { t } = useTranslation();
  const { groups, isLoading } = useSessionGroups();
  const isAdministrator = hasUserGroup(groups, 'administrator');
  // 与审核页共用缓存键，页签上的待审批数量和列表始终一致。
  const { data: applications } = useSWR<EventApplication[]>(isAdministrator ? endpoints.admin.eventApplications : null, apiFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const pendingCount = applications?.filter((application) => application.status === 'pending').length ?? 0;

  return (
    <PageLayout>
      <h1 className="m-0 py-5 sm:py-8 font-semibold text-white! text-2xl! sm:text-3xl! text-left! tracking-tight">
        {t('admin/AdminLayout.Title')}
      </h1>
      {isLoading ? (
        <SectionLoading />
      ) : !isAdministrator ? (
        <p className={`${ADMIN_PANEL_CLASS} m-0 text-[#e5e5e5] text-center`}>{t('admin/AdminLayout.NoPermission')}</p>
      ) : (
        <>
          <nav aria-label={t('admin/AdminLayout.Title')}
            className="flex gap-4 sm:gap-6 mb-6 border-white/10 border-b overflow-x-auto [scrollbar-width:none]">
            {tabs.map(({ to, labelKey, Icon }) => (
              <NavLink key={to} to={to}
                className={({ isActive }) => `inline-flex items-center gap-1.5 -mb-px px-0.5 py-3 border-0 border-b-2 border-solid font-medium text-sm whitespace-nowrap no-underline transition-colors ${isActive ? 'border-blue-400 text-white' : 'border-transparent text-white/55 hover:text-white'}`}>
                <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
                {t(labelKey)}
                {to === '/admin/event-applications' && pendingCount > 0 && (
                  <span className="bg-[#3b82f6] px-1.5 rounded-full min-w-5 font-medium text-[0.7rem] text-white text-center tabular-nums leading-[1.125rem]"
                    aria-label={t('admin/AdminLayout.PendingCount', { count: pendingCount })}>
                    {pendingCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          {/* 子页面是懒加载的：在这里接住，切换页签时标题和页签栏不会跟着消失 */}
          <Suspense fallback={<SectionLoading className="py-10" />}>
            <Outlet />
          </Suspense>
        </>
      )}
    </PageLayout>
  );
}
