import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { Event, EventApplication, EventApplicationKind, EventApplicationStatus, EventType } from '@/types';
import { formatBeijingDateTime } from '@/utils/beijingTime';
import { EVENT_APPLICATION_STATUS_LABEL_KEYS as statusLabelKeys, changedEventFields, type EventDiffField } from '@/utils/eventApplication';
import { eventImageSrc } from '@/utils/eventImage';
import { getCategoryTranslation } from '@/utils/eventsData';

const kindLabelKeys = {
  create: 'event/EventApplications.KindCreate',
  update: 'event/EventApplications.KindUpdate',
} as const satisfies Record<EventApplicationKind, string>;

const statusBadgeClasses = {
  pending: 'bg-[rgba(234,179,8,0.15)] text-[#fde047] border-[rgba(234,179,8,0.4)]',
  approved: 'bg-[rgba(34,197,94,0.15)] text-[#86efac] border-[rgba(34,197,94,0.4)]',
  rejected: 'bg-[rgba(239,68,68,0.15)] text-[#fca5a5] border-[rgba(239,68,68,0.4)]',
  withdrawn: 'bg-white/5 text-[#a0a0a0] border-white/15',
} as const satisfies Record<EventApplicationStatus, string>;

const typeLabelKeys = {
  outerLink: 'admin/EventsAdminPage.TypeOuterLink',
  eventTag: 'admin/EventsAdminPage.TypeEventTag',
  space: 'admin/EventsAdminPage.TypeSpace',
  season: 'admin/EventsAdminPage.TypeSeason',
} as const satisfies Record<EventType, string>;

const fieldLabelKeys = {
  title: 'admin/EventsAdminPage.FieldTitle',
  category: 'admin/EventsAdminPage.FieldCategory',
  type: 'admin/EventsAdminPage.FieldType',
  asset: 'admin/EventsAdminPage.FieldAsset',
  imageKey: 'admin/EventsAdminPage.FieldImage',
  alt: 'admin/EventsAdminPage.FieldAlt',
  createDate: 'admin/EventsAdminPage.FieldStart',
  endDate: 'admin/EventsAdminPage.FieldEnd',
  description: 'admin/EventsAdminPage.FieldDescription',
} as const satisfies Record<EventDiffField, string>;

/**
 * 一份活动申请：类型和状态、拟发布的活动、（修改申请）相对已上线活动的改动，以及审核结果。
 * 管理员审核页和主办方的申请页共用；右侧的操作按钮由页面传入。
 */
export default function EventApplicationCard({ application, currentEvent, showApplicant = false, children }: {
  application: EventApplication;
  /** 已上线的同 ID 活动；修改申请待审批时用来列出改动。还没加载到或已被删除时不传。 */
  currentEvent?: Event;
  /** 是否显示申请人（管理员审核时显示，主办方看自己的申请时不用）。 */
  showApplicant?: boolean;
  /** 操作按钮。 */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const { event, kind, status } = application;
  const showChanges = kind === 'update' && status === 'pending' && currentEvent !== undefined;
  const changes = showChanges ? changedEventFields(currentEvent, event) : [];

  /** 把某个字段的值显示成文字；图片只说明换没换，不显示 key。 */
  const display = (source: Event, field: EventDiffField): string => {
    switch (field) {
      case 'category': return getCategoryTranslation(source.category);
      case 'type': return typeLabelKeys[source.type] ? t(typeLabelKeys[source.type]) : source.type;
      case 'createDate':
      case 'endDate': return formatBeijingDateTime(source[field]);
      default: return source[field] || t('event/EventApplications.Empty');
    }
  };

  return (
    <li className="flex flex-col gap-3 bg-white/3 p-3 sm:p-4 border border-white/10 rounded-xl">
      <div className="flex sm:flex-row flex-col gap-4">
        <img src={eventImageSrc(event.imageKey)} alt={event.alt} loading="lazy"
          className="bg-black/30 rounded-lg w-full sm:w-56 object-cover self-start shrink-0" style={{ aspectRatio: '1279 / 372' }} />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="bg-white/5 px-2 py-0.5 border border-white/15 rounded-md text-[#e5e5e5] text-xs">{t(kindLabelKeys[kind] ?? kindLabelKeys.create)}</span>
            <span className={`px-2 py-0.5 border rounded-md text-xs ${statusBadgeClasses[status] ?? statusBadgeClasses.withdrawn}`}>
              {statusLabelKeys[status] ? t(statusLabelKeys[status]) : status}
            </span>
            <h3 className="m-0 font-semibold text-[#e5e5e5] text-base break-words">{event.title}</h3>
          </div>
          <p className="m-0 text-[#a0a0a0] text-xs break-all">
            <code>{event.id}</code> · {getCategoryTranslation(event.category)} · {event.type}: {event.asset}
          </p>
          <p className="m-0 mt-1 text-[#a0a0a0] text-xs">
            {formatBeijingDateTime(event.createDate)} – {formatBeijingDateTime(event.endDate)}
          </p>
          {event.description && <p className="m-0 mt-2 text-[#c8c8c8] text-sm break-words whitespace-pre-wrap line-clamp-4">{event.description}</p>}
          <p className="m-0 mt-2 text-[#a0a0a0] text-xs">
            {showApplicant && (
              <>
                <Link to={`/admin/users?username=${encodeURIComponent(application.applicantUsername)}`}
                  className="text-[#93c5fd] hover:text-white no-underline hover:underline">@{application.applicantUsername}</Link>
                {' · '}
              </>
            )}
            {t('event/EventApplications.SubmittedAt', { time: formatBeijingDateTime(application.submittedAt) })}
          </p>
        </div>
        {children && <div className="flex sm:flex-col flex-wrap gap-2 shrink-0">{children}</div>}
      </div>

      {kind === 'update' && status === 'pending' && (
        <div className="bg-black/20 p-3 border border-white/10 rounded-lg text-sm">
          <p className="m-0 mb-2 font-medium text-[#e5e5e5]">{t('event/EventApplications.Changes')}</p>
          {!showChanges ? (
            <p className="m-0 text-[#a0a0a0]">{t('event/EventApplications.CurrentEventUnavailable')}</p>
          ) : changes.length === 0 ? (
            <p className="m-0 text-[#a0a0a0]">{t('event/EventApplications.NoChanges')}</p>
          ) : (
            <dl className="gap-x-4 gap-y-1.5 grid sm:grid-cols-[auto_minmax(0,1fr)] m-0">
              {changes.map((field) => (
                <div key={field} className="contents">
                  <dt className="text-[#a0a0a0]">{t(fieldLabelKeys[field])}</dt>
                  <dd className="m-0 text-[#e5e5e5] break-words">
                    {field === 'imageKey' ? t('event/EventApplications.ImageReplaced') : (
                      <>
                        <del className="text-[#a0a0a0]">{display(currentEvent, field)}</del>
                        {' → '}
                        <ins className="no-underline">{display(event, field)}</ins>
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {(status === 'approved' || status === 'rejected') && (
        <div className="bg-black/20 p-3 border border-white/10 rounded-lg text-sm">
          <p className="m-0 text-[#a0a0a0] text-xs">
            {application.reviewedAt && t('event/EventApplications.ReviewedAt', { time: formatBeijingDateTime(application.reviewedAt) })}
          </p>
          <p className="m-0 mt-1 text-[#e5e5e5] break-words whitespace-pre-wrap">
            {application.reviewNote
              ? t('event/EventApplications.ReviewNote', { note: application.reviewNote })
              : t('event/EventApplications.NoReviewNote')}
          </p>
        </div>
      )}
    </li>
  );
}
