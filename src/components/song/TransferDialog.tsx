import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowRightLeft, LuClock3, LuMail, LuTriangleAlert } from 'react-icons/lu';
import { toast } from 'react-toastify';
import useSWR from 'swr';
import { useUserContext } from '@/hooks';
import { endpoints } from '@/config/api';
import type { UserBrief } from '@/types';
import { ApiError, apiFetcher } from '@/utils/apiClient';
import { changeInvitation } from '@/utils/chartInvitation';
import { creditLimitReached, type TransferManagement } from '@/utils/transfer';
import { ManagementFrame, RecipientCard, RecipientPicker, type ManagementProps } from './ChartInvitationUI';

const secondary = 'min-h-11 cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50';
const primary = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-none bg-amber-400 px-3 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50 cursor-pointer';

export default function TransferDialog(props: ManagementProps) {
  const { t } = useTranslation();
  const { chart } = props;
  const { user } = useUserContext();
  const [selected, setSelected] = useState<UserBrief | null>(null);
  const [keep, setKeep] = useState(false);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = endpoints.transfer.list(chart);
  const { data, error, mutate } = useSWR<TransferManagement>(['ownership', chart, user?.id], () => apiFetcher(url), {
    revalidateOnFocus: true, shouldRetryOnError: false, dedupingInterval: 0,
  });
  const pending = data?.pending;
  const withdrawing = pending?.eventId === withdrawId;
  const back = () => {
    setSelected(null);
    setKeep(false);
    setWithdrawId(null);
  };

  async function submit(action: 'start' | 'resend' | 'withdraw') {
    if (busy || !data) return;
    setBusy(true);
    try {
      if (action === 'start' && selected && !pending) {
        await changeInvitation(url, data.csrfToken, { userId: selected.id, keepOriginalOwnerAsCoauthor: keep });
      } else if (pending && action === 'resend') {
        await changeInvitation(endpoints.transfer.item(chart, pending.eventId) + '/resend', data.csrfToken);
      } else if (pending && action === 'withdraw' && withdrawing) {
        await changeInvitation(endpoints.transfer.item(chart, pending.eventId), data.csrfToken, undefined, 'DELETE');
      } else return;
      toast.success(action === 'withdraw' ? t('user/Transfer.Withdrawn') : t('user/Transfer.Sent'));
      back();
      await mutate();
    } catch (err) {
      if (creditLimitReached(err)) {
        toast.error(t('user/Transfer.Full'));
      } else {
        toast.error(err instanceof ApiError && err.status === 429 ? t('user/Coauthors.SlowDown') : t('user/Transfer.Error'));
        back();
        await mutate().catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  }

  const label = pending && withdrawing ? t('user/Transfer.Withdraw') : selected && !pending ? t('user/Transfer.Confirm') : null;
  return (
    <ManagementFrame {...props} transfer busy={busy} back={label ? { label, action: back } : undefined}>
      {error ? <p role="alert">{t('user/Transfer.Error')}</p> : !data ? <p>{t('user/Coauthors.Loading')}</p> : pending ? (
        <>
          <div className="mb-4 flex items-center gap-2 text-sm text-amber-200"><LuClock3 size={16} />{t('user/Transfer.Pending')}</div>
          {pending.user ? <RecipientCard person={pending.user} /> : <p className="wrap-anywhere">{pending.recipientId}</p>}
          <p className="my-4 text-left text-sm leading-relaxed text-white/70!">{withdrawing ? t('user/Transfer.WithdrawHint')
            : pending.keepOriginalOwnerAsCoauthor ? t('user/Transfer.Kept') : t('user/Transfer.Gone')}</p>
          <footer className="flex gap-3">
            {withdrawing ? (
              <>
                <button type="button" disabled={busy} className={secondary} onClick={back}>{t('shared/ConfirmDialog.Cancel')}</button>
                <button type="button" disabled={busy} className={primary} onClick={() => void submit('withdraw')}>{t('user/Transfer.Withdraw')}</button>
              </>
            ) : (
              <>
                <button type="button" disabled={busy} className={secondary} onClick={() => setWithdrawId(pending.eventId)}>{t('user/Transfer.Withdraw')}</button>
                <button type="button" disabled={busy} className={secondary + ' inline-flex flex-1 items-center justify-center gap-2'} onClick={() => void submit('resend')}>
                  <LuMail size={16} />{t('user/Coauthors.Resend')}
                </button>
              </>
            )}
          </footer>
        </>
      ) : selected ? (
        <>
          <RecipientCard person={selected} />
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/4 p-3 text-left">
            <input type="checkbox" checked={keep} disabled={busy} onChange={e => setKeep(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-amber-400" />
            <span>
              <span className="block text-sm font-medium text-white">{t('user/Transfer.Keep')}</span>
              <span className="mt-1 block text-xs leading-relaxed text-white/60">{keep ? t('user/Transfer.Kept') : t('user/Transfer.Gone')}</span>
            </span>
          </label>
          <div className="my-4 flex items-start gap-2 text-left text-sm leading-relaxed wrap-anywhere text-amber-200">
            <LuTriangleAlert className="mt-0.5 shrink-0" size={17} />
            <span>{t('user/Transfer.Warning', { name: selected.username })} {t('user/Transfer.OtherCredits')}</span>
          </div>
          <footer className="flex gap-3">
            <button type="button" className={secondary} disabled={busy} onClick={back}>{t('shared/ConfirmDialog.Cancel')}</button>
            <button type="button" className={primary} disabled={busy} onClick={() => void submit('start')}><LuMail size={16} />{t('user/Transfer.Send')}</button>
          </footer>
        </>
      ) : (
        <RecipientPicker placeholder={t('user/Transfer.Search')} search={query => endpoints.transfer.search(chart, query)} onSelect={setSelected}>
          <div className="mt-4 flex items-start gap-2 text-left text-sm leading-relaxed text-white/65">
            <LuArrowRightLeft size={16} className="mt-1 shrink-0 text-amber-200" />
            <span>{t('user/Transfer.Hint')}</span>
          </div>
        </RecipientPicker>
      )}
    </ManagementFrame>
  );
}
