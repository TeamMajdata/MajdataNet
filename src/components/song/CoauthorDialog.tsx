import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuCheck, LuMail } from 'react-icons/lu';
import { toast } from 'react-toastify';
import useSWR from 'swr';
import { useUserContext } from '@/hooks';
import { endpoints } from '@/config/api';
import { ApiError, apiFetcher } from '@/utils/apiClient';
import { changeCredit, refreshCredit, type Credit, type CreditList } from '@/utils/coauthor';
import type { UserBrief } from '@/types';
import { ManagementFrame, Person, RecipientCard, RecipientPicker, type ManagementProps } from './ChartInvitationUI';

const secondary = 'cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50';
const primary = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-none bg-blue-500 px-3 text-sm font-semibold text-white hover:bg-blue-400 disabled:opacity-50 cursor-pointer';

type Step = { kind: 'list' } | { kind: 'invite'; person: UserBrief } | { kind: 'remove'; entry: Credit };

export default function CoauthorDialog(props: ManagementProps) {
  const { chart } = props;
  const { t } = useTranslation();
  const { user } = useUserContext();
  const [step, setStep] = useState<Step>({ kind: 'list' });
  const [busy, setBusy] = useState(false);
  const list = endpoints.coauthor.list(chart);
  const { data, error, mutate } = useSWR<CreditList>(['credits', chart, user?.id], () => apiFetcher(list), {
    revalidateOnFocus: false, shouldRetryOnError: false, dedupingInterval: 0,
  });
  const selected = step.kind === 'invite' ? step.person : null;
  const entries = data?.entries ?? [];
  const back = () => setStep({ kind: 'list' });
  const label = step.kind === 'invite' ? t('user/Coauthors.Confirm') : step.kind === 'remove'
    ? (step.entry.status === 'Pending' ? t('user/Coauthors.CancelInvite') : t('user/Coauthors.Remove')) : null;

  function existingCredit(person: UserBrief) {
    const entry = entries.find(item => item.userId === person.id);
    if (entry) return entry.status === 'Accepted' ? t('user/Coauthors.Accepted') : t('user/Coauthors.Pending');
  }

  async function perform(action: 'invite' | 'resend' | 'remove', entry?: Credit) {
    if (!data || busy) return;
    setBusy(true);
    try {
      if (action === 'invite' && selected) {
        await changeCredit(list, data.csrfToken, { userId: selected.id });
      } else if (entry && action === 'resend') {
        await changeCredit(endpoints.coauthor.item(chart, entry.eventId) + '/resend', data.csrfToken);
      } else if (entry && action === 'remove') {
        await changeCredit(endpoints.coauthor.item(chart, entry.eventId) + '?status=' + entry.status, data.csrfToken, undefined, 'DELETE');
      } else return;
      toast.success(action === 'remove' ? t('user/Coauthors.Removed') : t('user/Coauthors.Sent'));
      back();
      refreshCredit(chart);
    } catch (err) {
      // A recipient may have accepted while the uploader was confirming a withdrawal.
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) back();
      toast.error(err instanceof ApiError && err.status === 429 ? t('user/Coauthors.SlowDown') : t('user/Coauthors.ChangeError'));
      await mutate().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ManagementFrame {...props} busy={busy} back={label ? { label, action: back } : undefined}>
      {error || (data && !data.isUploader) ? <p role="alert">{t('user/Coauthors.ChangeError')}</p> : !data ? <p>{t('user/Coauthors.Loading')}</p> : (
        step.kind === 'list' ? (
          <RecipientPicker search={query => endpoints.coauthor.search(chart, query)}
            placeholder={t('user/Coauthors.Search')} full={entries.length >= data.maxCredits}
            disabledReason={existingCredit} onSelect={person => setStep({ kind: 'invite', person })}>
            <section className="mt-5 flex min-h-24 flex-col">
              <header className="mb-2 flex shrink-0 items-center justify-between gap-2 text-xs text-white/60">
                <h3 className="m-0 text-left! text-xs! font-medium text-white/60!">{t('user/Coauthors.Members')}</h3>
                {data.maxCredits && <span className="shrink-0 tabular-nums">{entries.length} / {data.maxCredits}</span>}
              </header>
              {!entries.length && <p className="my-4 text-left text-sm leading-relaxed text-white/55!">{t('user/Coauthors.Empty')}</p>}
              <div className="max-h-[26rem] overflow-y-auto overscroll-contain">
                {entries.map(entry => (
                  <div key={entry.eventId} role="group" aria-label={'@' + (entry.user?.username ?? entry.userId)}
                    className="marquee-host flex items-center gap-2 border-t border-white/10 py-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {entry.user ? <Person user={entry.user} /> : <span className="min-w-0 flex-1 wrap-anywhere text-xs">{entry.userId}</span>}
                    </div>
                    {entry.status === 'Pending'
                      ? <button type="button" disabled={busy} className="ml-auto min-h-9 shrink-0 cursor-pointer border-none bg-transparent px-0 text-xs text-blue-300" onClick={() => void perform('resend', entry)}>{t('user/Coauthors.Resend')}</button>
                      : <LuCheck className="ml-auto shrink-0 text-emerald-300" size={16} aria-label={t('user/Coauthors.Accepted')} />}
                    <button className={secondary + ' shrink-0'} type="button" disabled={busy} onClick={() => setStep({ kind: 'remove', entry })}>
                      {entry.status === 'Pending' ? t('user/Coauthors.Withdraw') : t('user/Coauthors.RemoveShort')}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </RecipientPicker>
        ) : (
          <>
            {selected ? (
              <>
                <RecipientCard person={selected} />
                <p className="my-5 border-t border-white/10 pt-4 text-left text-sm leading-relaxed text-white/65!">{t('user/Coauthors.Hint')}</p>
              </>
            ) : step.kind === 'remove' && (
              <p className="mb-5 text-left text-sm wrap-anywhere text-white/75!">{step.entry.status === 'Pending'
                ? t('user/Coauthors.WithdrawHint', { name: step.entry.user?.username ?? step.entry.userId })
                : t('user/Coauthors.RemoveHint', { name: step.entry.user?.username ?? step.entry.userId })}</p>
            )}
            <footer className="flex gap-3">
              <button className={secondary + ' px-5!'} disabled={busy} onClick={back}>{t('shared/ConfirmDialog.Cancel')}</button>
              {step.kind === 'invite' ? (
                <button className={primary} disabled={busy} onClick={() => void perform('invite')}><LuMail size={16} />{t('user/Coauthors.Send')}</button>
              ) : (
                <button className={primary + ' bg-red-500! hover:bg-red-400!'} disabled={busy} onClick={() => void perform('remove', step.entry)}>
                  {step.entry.status === 'Pending' ? t('user/Coauthors.Withdraw') : t('user/Coauthors.RemoveShort')}
                </button>
              )}
            </footer>
          </>
        )
      )}
    </ManagementFrame>
  );
}
