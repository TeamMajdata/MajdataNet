import { useTranslation } from 'react-i18next';
import { EVENT_APPLICATION_STATUSES, type EventApplicationStatus } from '@/types';
import { EVENT_APPLICATION_STATUS_LABEL_KEYS } from '@/utils/eventApplication';

/** 按状态筛选活动申请的一排按钮，每个按钮带该状态的数量；includeAll 时最前面多一个“全部”。 */
export default function EventApplicationStatusFilter<S extends EventApplicationStatus | 'all'>({ active, counts, includeAll = false, onSelect }: {
  active: S;
  counts: Record<EventApplicationStatus, number>;
  includeAll?: boolean;
  onSelect: (status: S) => void;
}) {
  const { t } = useTranslation();
  const total = EVENT_APPLICATION_STATUSES.reduce((sum, status) => sum + counts[status], 0);
  const options: (EventApplicationStatus | 'all')[] = includeAll ? ['all', ...EVENT_APPLICATION_STATUSES] : [...EVENT_APPLICATION_STATUSES];
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('event/EventApplications.FilterLabel')}>
      {options.map((status) => (
        <button key={status} type="button" aria-pressed={active === status} onClick={() => onSelect(status as S)}
          className={`px-3 py-1.5 border rounded-lg text-sm cursor-pointer ${active === status ? 'bg-white/15 border-white/40 text-white' : 'bg-white/5 border-white/10 text-[#a0a0a0] hover:text-[#e5e5e5]'}`}>
          {status === 'all' ? t('event/EventApplications.StatusAll') : t(EVENT_APPLICATION_STATUS_LABEL_KEYS[status])} {status === 'all' ? total : counts[status]}
        </button>
      ))}
    </div>
  );
}
