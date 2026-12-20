import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import useSWR from 'swr';
import { PageLayout } from '@/components';
import {
  ADMIN_DANGER_SMALL_BUTTON_CLASS, ADMIN_INPUT_CLASS, ADMIN_PANEL_CLASS, ADMIN_PRIMARY_BUTTON_CLASS, ADMIN_SMALL_BUTTON_CLASS,
} from '@/components/admin/styles';
import EventApplicationCard from '@/components/event/EventApplicationCard';
import EventApplicationStatusFilter from '@/components/event/EventApplicationStatusFilter';
import EventEditorModal from '@/components/event/EventEditorModal';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import Modal from '@/components/ui/Modal';
import SectionLoading from '@/components/ui/SectionLoading';
import { endpoints } from '@/config/api';
import { hasUserGroup, useSessionGroups } from '@/hooks';
import type { Event, EventApplication, EventApplicationStatus } from '@/types';
import { apiFetcher, apiRequest, jsonRequest } from '@/utils/apiClient';
import { applicationsOfStatus, countByStatus } from '@/utils/eventApplication';
import { eventImageSrc } from '@/utils/eventImage';

/** 正在编辑的内容：新建活动的申请、修改某个已上线活动的申请，或改一份还在待审批的申请。 */
type Editing =
  | { mode: 'create' }
  | { mode: 'update'; event: Event }
  | { mode: 'edit'; application: EventApplication };

const swrOptions = { revalidateOnFocus: false, shouldRetryOnError: false } as const;
const noIds: ReadonlySet<string> = new Set();

/** 选一个已上线的活动来申请修改。 */
function EventPicker({ open, events, onClose, onPick }: {
  open: boolean;
  events: Event[] | undefined;
  onClose: () => void;
  onPick: (event: Event) => void;
}) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const query = keyword.trim().toLowerCase();
  const visible = (events ?? []).filter((event) => !query || event.id.toLowerCase().includes(query) || event.title.toLowerCase().includes(query));
  return (
    <Modal open={open} onClose={onClose} scrollable labelledBy="event-picker-title" className="p-5 sm:p-6 max-w-2xl">
      <h2 id="event-picker-title" className="m-0 mb-4 font-semibold text-white! text-lg! text-left!">{t('event/EventApplications.PickTitle')}</h2>
      <input type="search" value={keyword} onChange={(e) => setKeyword(e.target.value)}
        placeholder={t('admin/EventsAdminPage.Search')} aria-label={t('admin/EventsAdminPage.Search')} className={ADMIN_INPUT_CLASS} />
      {!events ? (
        <SectionLoading className="py-10" />
      ) : visible.length === 0 ? (
        <p className="m-0 py-10 text-[#a0a0a0] text-center">{t('admin/EventsAdminPage.NoEvents')}</p>
      ) : (
        <ul className="flex flex-col gap-2 m-0 mt-4 p-0 list-none">
          {visible.map((event) => (
            <li key={event.id}>
              <button type="button" onClick={() => onPick(event)}
                className="flex items-center gap-3 bg-white/3 hover:bg-white/10 p-2 border border-white/10 rounded-xl w-full text-left cursor-pointer">
                <img src={eventImageSrc(event.imageKey)} alt="" loading="lazy"
                  className="bg-black/30 rounded-md w-32 object-cover shrink-0" style={{ aspectRatio: '1279 / 372' }} />
                <span className="min-w-0">
                  <span className="block font-medium text-[#e5e5e5] text-sm truncate">{event.title}</span>
                  <code className="block text-[#a0a0a0] text-xs truncate">{event.id}</code>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/**
 * 活动申请：主办方（eventOrganizer 组）不能直接发布活动，而是在这里提交新建或修改活动的申请，由管理员审核。
 * 页面列出自己提交过的申请；还在待审批的可以修改或撤回。
 */
export default function EventApplicationsPage() {
  const { t } = useTranslation();
  const { groups, isLoading: isGroupsLoading } = useSessionGroups();
  const canApply = hasUserGroup(groups, 'eventOrganizer');
  const { data: applications, error, mutate } = useSWR<EventApplication[]>(canApply ? endpoints.event.applications : null, apiFetcher, swrOptions);
  // 已上线的活动：选要修改的活动、提前发现重复的 ID、列出修改申请的改动。
  const { data: events } = useSWR<Event[]>(canApply ? endpoints.event.list : null, apiFetcher, swrOptions);
  const [status, setStatus] = useState<EventApplicationStatus | 'all'>('all');
  // 弹窗的对象和显隐分开存：关闭时先播退出动画，期间内容不能变空。
  const [editing, setEditing] = useState<Editing | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [withdrawTarget, setWithdrawTarget] = useState<EventApplication | null>(null);
  const [confirmingWithdraw, setConfirmingWithdraw] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const existingIds = useMemo(() => new Set((events ?? []).map((event) => event.id)), [events]);

  const openEditor = (next: Editing) => {
    setEditing(next);
    setEditorOpen(true);
  };

  /** 把表单里的活动作为申请提交，并用后端返回的申请更新列表。 */
  const submit = async (event: Event): Promise<Event> => {
    if (!editing) throw new Error('no application is being edited');
    const saved = editing.mode === 'edit'
      ? await apiRequest<EventApplication>(endpoints.event.application(editing.application.id), jsonRequest('PUT', event))
      : await apiRequest<EventApplication>(endpoints.event.applications, jsonRequest('POST', { kind: editing.mode, event }));
    void mutate((current) => [saved, ...(current ?? []).filter((item) => item.id !== saved.id)], { revalidate: true });
    return saved.event;
  };

  const withdraw = async () => {
    if (!withdrawTarget) return;
    setWithdrawing(true);
    try {
      const withdrawn = await apiRequest<EventApplication>(endpoints.event.application(withdrawTarget.id), { method: 'DELETE' });
      toast.success(t('event/EventApplications.Withdrawn'));
      setConfirmingWithdraw(false);
      void mutate((current) => (current ?? []).map((item) => (item.id === withdrawn.id ? withdrawn : item)), { revalidate: true });
    } catch (e) {
      toast.error(t('event/EventApplications.RequestFailed', { message: e instanceof Error ? e.message : String(e) }));
      // 多半是申请刚被审核了：关掉确认框，重新拉取最新状态
      setConfirmingWithdraw(false);
      void mutate();
    } finally {
      setWithdrawing(false);
    }
  };

  const visible = applicationsOfStatus(applications ?? [], status);
  return (
    <PageLayout>
      <h1 className="m-0 py-5 sm:py-8 font-semibold text-white! text-2xl! sm:text-3xl! text-left! tracking-tight">
        {t('event/EventApplications.Title')}
      </h1>
      {isGroupsLoading ? (
        <SectionLoading />
      ) : !canApply ? (
        <p className={`${ADMIN_PANEL_CLASS} m-0 text-[#e5e5e5] text-center`}>{t('event/EventApplications.NoPermission')}</p>
      ) : (
        <section className={ADMIN_PANEL_CLASS}>
          <p className="m-0 mb-4 text-[#a0a0a0] text-sm">{t('event/EventApplications.Intro')}</p>
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <div className="flex-1 min-w-0">
              <EventApplicationStatusFilter active={status} counts={countByStatus(applications ?? [])} includeAll onSelect={setStatus} />
            </div>
            <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => setPickerOpen(true)}>{t('event/EventApplications.ApplyUpdate')}</button>
            <button type="button" className={ADMIN_PRIMARY_BUTTON_CLASS} onClick={() => openEditor({ mode: 'create' })}>{t('event/EventApplications.ApplyCreate')}</button>
          </div>
          {error ? (
            <div className="flex flex-col items-center gap-3 py-10 text-[#e5e5e5]">
              <p className="m-0">{t('event/EventApplications.LoadFailed')}</p>
              <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => void mutate()}>{t('event/EventApplications.Retry')}</button>
            </div>
          ) : !applications ? (
            <SectionLoading className="py-10" />
          ) : visible.length === 0 ? (
            <p className="m-0 py-10 text-[#a0a0a0] text-center">{t('event/EventApplications.NoApplications')}</p>
          ) : (
            <ul className="flex flex-col gap-3 m-0 p-0 list-none">
              {visible.map((application) => (
                <EventApplicationCard key={application.id} application={application}
                  currentEvent={events?.find((event) => event.id === application.event.id)}>
                  {application.status === 'pending' && (
                    <>
                      <button type="button" className={ADMIN_SMALL_BUTTON_CLASS} onClick={() => openEditor({ mode: 'edit', application })}>
                        {t('event/EventApplications.EditApplication')}
                      </button>
                      <button type="button" className={ADMIN_DANGER_SMALL_BUTTON_CLASS}
                        onClick={() => { setWithdrawTarget(application); setConfirmingWithdraw(true); }}>
                        {t('event/EventApplications.Withdraw')}
                      </button>
                    </>
                  )}
                </EventApplicationCard>
              ))}
            </ul>
          )}
        </section>
      )}

      <EventPicker open={pickerOpen} events={events} onClose={() => setPickerOpen(false)}
        onPick={(event) => { setPickerOpen(false); openEditor({ mode: 'update', event }); }} />
      {editing && (
        <EventEditorModal
          open={editorOpen}
          event={editing.mode === 'create' ? undefined : editing.mode === 'update' ? editing.event : editing.application.event}
          // 只有新建活动的申请才需要查重；修改时 ID 是锁定的
          existingIds={editing.mode === 'create' ? existingIds : noIds}
          title={t(editing.mode === 'create' ? 'event/EventApplications.ApplyCreate'
            : editing.mode === 'update' ? 'event/EventApplications.ApplyUpdateTitle' : 'event/EventApplications.EditApplication')}
          submitLabel={t('event/EventApplications.Submit')}
          onSubmit={submit}
          onClose={() => setEditorOpen(false)}
          onExited={() => setEditing(null)}
          onSaved={() => {
            setEditorOpen(false);
            toast.success(t('event/EventApplications.Submitted'));
          }}
        />
      )}
      <ConfirmDialog
        open={confirmingWithdraw}
        danger
        busy={withdrawing}
        title={t('event/EventApplications.WithdrawTitle')}
        message={t('event/EventApplications.ConfirmWithdraw', { title: withdrawTarget?.event.title ?? '' })}
        confirmLabel={t('event/EventApplications.Withdraw')}
        onConfirm={() => void withdraw()}
        onCancel={() => setConfirmingWithdraw(false)}
      />
    </PageLayout>
  );
}
