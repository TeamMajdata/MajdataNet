import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import useSWR, { useSWRConfig } from 'swr';
import AdminFormModal from '@/components/admin/AdminFormModal';
import FormField from '@/components/admin/FormField';
import {
  ADMIN_DANGER_SMALL_BUTTON_CLASS, ADMIN_INPUT_CLASS, ADMIN_PANEL_CLASS, ADMIN_PRIMARY_BUTTON_CLASS, ADMIN_SMALL_BUTTON_CLASS,
} from '@/components/admin/styles';
import EventApplicationCard from '@/components/event/EventApplicationCard';
import EventApplicationStatusFilter from '@/components/event/EventApplicationStatusFilter';
import SectionLoading from '@/components/ui/SectionLoading';
import { endpoints } from '@/config/api';
import { EVENT_APPLICATION_STATUSES, type Event, type EventApplication, type EventApplicationStatus } from '@/types';
import { ApiError, apiFetcher, apiRequest, jsonRequest } from '@/utils/apiClient';
import { REVIEW_NOTE_MAX_LENGTH, applicationsOfStatus, countByStatus } from '@/utils/eventApplication';

type Decision = 'approve' | 'reject';
type Reviewing = { application: EventApplication; decision: Decision } | null;

const swrOptions = { revalidateOnFocus: false, shouldRetryOnError: false } as const;

/** 批准或驳回一份申请前填写给申请人的备注（可不填）。 */
function ReviewModal({ application, decision, open, onClose, onExited, onDone }: {
  application: EventApplication;
  decision: Decision;
  open: boolean;
  onClose: () => void;
  onExited: () => void;
  /** 审核完成（传回后端返回的申请），或申请已被别人处理、需要刷新列表（不传）。 */
  onDone: (reviewed?: EventApplication) => void;
}) {
  const { t } = useTranslation();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const approving = decision === 'approve';

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const reviewed = await apiRequest<EventApplication>(endpoints.admin.eventApplicationDecision(application.id, decision),
        jsonRequest('POST', { note: note.trim() || undefined }));
      toast.success(t(approving ? 'event/EventApplications.Approved' : 'event/EventApplications.Rejected'));
      onDone(reviewed);
    } catch (e) {
      toast.error(t('event/EventApplications.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
      // 409：申请已不是待审批，或活动 ID 在申请后被占用、活动被删除。列表已经过期，关掉弹窗重新拉取。
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminFormModal id="event-application-review" open={open} busy={busy} danger={!approving}
      title={t(approving ? 'event/EventApplications.ApproveTitle' : 'event/EventApplications.RejectTitle', { title: application.event.title })}
      submitLabel={t(approving ? 'event/EventApplications.Approve' : 'event/EventApplications.Reject')}
      onSubmit={() => void submit()} onClose={onClose} onExited={onExited}>
      <p className="m-0 text-[#a0a0a0] text-sm">
        {t(approving
          ? (application.kind === 'create' ? 'event/EventApplications.ApproveCreateNotice' : 'event/EventApplications.ApproveUpdateNotice')
          : 'event/EventApplications.RejectNotice')}
      </p>
      <FormField label={t('event/EventApplications.FieldNote')} hint={t('event/EventApplications.FieldNoteHint')}>
        <textarea name="note" rows={3} maxLength={REVIEW_NOTE_MAX_LENGTH} className={`${ADMIN_INPUT_CLASS} resize-y`} value={note}
          onChange={(e) => setNote(e.target.value)} />
      </FormField>
    </AdminFormModal>
  );
}

/**
 * 活动申请审核：主办方（eventOrganizer）提交的新建、修改活动申请在这里批准或驳回，批准后才会发布。
 * 默认显示待审批的申请，先提交的在前；当前筛选的状态放在地址栏的 ?status= 里。
 */
export default function EventApplicationsAdminPage() {
  const { t } = useTranslation();
  const { mutate: mutateCache } = useSWRConfig();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status') as EventApplicationStatus | null;
  const status: EventApplicationStatus = statusParam && EVENT_APPLICATION_STATUSES.includes(statusParam) ? statusParam : 'pending';
  // 与 AdminLayout 页签上的待审批数量共用缓存键。
  const { data: applications, error, mutate } = useSWR<EventApplication[]>(endpoints.admin.eventApplications, apiFetcher, swrOptions);
  // 已上线的活动，用来列出修改申请的改动。
  const { data: events } = useSWR<Event[]>(endpoints.event.list, apiFetcher, swrOptions);
  // 弹窗的对象和显隐分开存：关闭时先播退出动画，期间内容不能变空。
  const [reviewing, setReviewing] = useState<Reviewing>(null);
  const [reviewOpen, setReviewOpen] = useState(false);

  const startReview = (application: EventApplication, decision: Decision) => {
    setReviewing({ application, decision });
    setReviewOpen(true);
  };

  const handleDone = (reviewed?: EventApplication) => {
    setReviewOpen(false);
    void mutate((current) => (reviewed ? (current ?? []).map((item) => (item.id === reviewed.id ? reviewed : item)) : current), { revalidate: true });
    // 批准会发布或修改活动：活动管理页、首页和活动页的列表都要重新拉取。
    if (!reviewed || reviewed.status === 'approved') void mutateCache(endpoints.event.list);
  };

  const visible = applicationsOfStatus(applications ?? [], status);
  return (
    <>
      <section className={ADMIN_PANEL_CLASS} aria-label={t('event/EventApplications.ReviewTitle')}>
        <p className="m-0 mb-4 text-[#a0a0a0] text-sm">{t('event/EventApplications.ReviewIntro')}</p>
        <div className="mb-5">
          <EventApplicationStatusFilter active={status} counts={countByStatus(applications ?? [])}
            onSelect={(next) => setSearchParams(next === 'pending' ? {} : { status: next })} />
        </div>
        {error ? (
          <div className="flex flex-col items-center gap-3 py-10 text-[#e5e5e5]">
            <p className="m-0">{t('event/EventApplications.LoadFailed')}</p>
            <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => void mutate()}>{t('event/EventApplications.Retry')}</button>
          </div>
        ) : !applications ? (
          <SectionLoading className="py-10" />
        ) : visible.length === 0 ? (
          <p className="m-0 py-10 text-[#a0a0a0] text-center">
            {status === 'pending' ? t('event/EventApplications.NoPending') : t('event/EventApplications.NoApplications')}
          </p>
        ) : (
          <ul className="flex flex-col gap-3 m-0 p-0 list-none">
            {visible.map((application) => (
              <EventApplicationCard key={application.id} application={application} showApplicant
                currentEvent={events?.find((event) => event.id === application.event.id)}>
                {application.status === 'pending' && (
                  <>
                    <button type="button" className={ADMIN_PRIMARY_BUTTON_CLASS} onClick={() => startReview(application, 'approve')}>
                      {t('event/EventApplications.Approve')}
                    </button>
                    <button type="button" className={ADMIN_DANGER_SMALL_BUTTON_CLASS} onClick={() => startReview(application, 'reject')}>
                      {t('event/EventApplications.Reject')}
                    </button>
                  </>
                )}
              </EventApplicationCard>
            ))}
          </ul>
        )}
      </section>
      {reviewing && (
        <ReviewModal application={reviewing.application} decision={reviewing.decision} open={reviewOpen}
          onClose={() => setReviewOpen(false)} onExited={() => setReviewing(null)} onDone={handleDone} />
      )}
    </>
  );
}
