import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuCheck, LuChevronRight, LuExternalLink, LuMail, LuSearch, LuX } from 'react-icons/lu';
import { useDebounce } from 'use-debounce';
import { toast } from 'react-toastify';
import useSWR from 'swr';
import { Link } from 'react-router-dom';
import MarqueeText from '@/components/ui/MarqueeText';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import Modal from '@/components/ui/Modal';
import UserAvatar from '@/components/user/UserAvatar';
import { useUserContext } from '@/hooks';
import { getLocale, useLanguage } from '@/i18n';
import { endpoints } from '@/config/api';
import { ApiError, apiFetcher } from '@/utils/apiClient';
import { changeCredit, refreshCredit, type Credit, type CreditList } from '@/utils/coauthor';
import type { UserBrief, UserInfo } from '@/types';

const secondary = 'cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/80 hover:bg-white/10 disabled:opacity-50';
const primary = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border-none bg-blue-500 px-3 text-sm font-semibold text-white hover:bg-blue-400 disabled:opacity-50 cursor-pointer';
const icon = 'grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border-none bg-transparent text-white/65 hover:bg-white/10 hover:text-white';

type Step = { kind: 'list' } | { kind: 'invite'; person: UserBrief } | { kind: 'remove'; entry: Credit };

function Person({ user }: { user: UserBrief }) {
  return (
    <>
      <UserAvatar username={user.username} avatarId={user.avatarId} alt="" className="size-10 shrink-0 rounded-full object-cover" />
      <span className="marquee-host min-w-0 flex-1 text-left" title={'@' + user.username}>
        <MarqueeText className="text-sm font-medium text-white">{user.nickname || user.username}</MarqueeText>
        <MarqueeText className="text-xs text-white/60">@{user.username}</MarqueeText>
      </span>
    </>
  );
}

/** Only mounted for the selected card. Opening the list never sends an invitation. */
export default function CoauthorDialog({ chart, title, onClose }: { chart: string; title: string; onClose: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const heading = useId();
  const touch = useMediaQuery('(hover: none)');
  const { user } = useUserContext();
  const [step, setStep] = useState<Step>({ kind: 'list' });
  const [text, setText] = useState('');
  const [query] = useDebounce(text.trim(), 300);
  const [busy, setBusy] = useState(false);
  const list = endpoints.coauthor.list(chart);
  const { data, error, mutate } = useSWR<CreditList>(['credits', chart, user?.id], () => apiFetcher(list), {
    revalidateOnFocus: false, shouldRetryOnError: false, dedupingInterval: 0,
  });
  const full = !!data && data.entries.length >= data.maxCredits;
  const searching = !full && text.trim() !== '';
  const results = useSWR<UserBrief[]>(data?.isUploader && !full && query && query === text.trim() && step.kind === 'list'
    ? endpoints.coauthor.search(chart, query) : null, apiFetcher, { shouldRetryOnError: false });
  const selected = step.kind === 'invite' ? step.person : null;
  const profile = useSWR<UserInfo>(selected ? endpoints.account.profile(selected.username) : null, apiFetcher, { shouldRetryOnError: false });
  const verified = selected && profile.data?.id === selected.id ? profile.data : null;
  const entries = data?.entries ?? [];
  const back = () => setStep({ kind: 'list' });

  async function perform(action: 'invite' | 'resend' | 'remove', entry?: Credit) {
    if (!data || busy) return;
    setBusy(true);
    try {
      if (action === 'invite' && verified) {
        await changeCredit(list, data.csrfToken, { userId: verified.id });
      } else if (entry && action === 'resend') {
        await changeCredit(endpoints.coauthor.item(chart, entry.eventId) + '/resend', data.csrfToken);
      } else if (entry && action === 'remove') {
        await changeCredit(endpoints.coauthor.item(chart, entry.eventId) + '?status=' + entry.status, data.csrfToken, undefined, 'DELETE');
      } else return;
      toast.success(action === 'remove' ? t('user/Coauthors.Removed') : t('user/Coauthors.Sent'));
      setText('');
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
    <Modal open onClose={onClose} dismissible={!busy} labelledBy={heading} scrollable className={'flex max-h-[calc(100dvh-2rem)] max-w-md flex-col overflow-y-auto p-5 sm:p-6' + (touch ? ' marquee-auto' : '')}>
      <header className="mb-4 flex shrink-0 items-center gap-2">
        {step.kind !== 'list' && <button className={icon} disabled={busy} onClick={back} aria-label={t('user/Coauthors.Back')}><LuArrowLeft size={18} /></button>}
        <h2 id={heading} className="m-0 flex-1 text-left! text-lg! font-semibold text-white!">
          {step.kind === 'invite' ? t('user/Coauthors.Confirm') : step.kind === 'remove'
            ? (step.entry.status === 'Pending' ? t('user/Coauthors.CancelInvite') : t('user/Coauthors.Remove'))
            : t('user/Coauthors.Manage')}
        </h2>
        <button type="button" disabled={busy} onClick={onClose} className={icon} aria-label={t('user/Coauthors.Close')}><LuX size={20} /></button>
      </header>
      <div className="mb-5 flex shrink-0 items-center gap-3 rounded-xl border border-white/10 bg-white/4 p-3">
        <img className="size-12 shrink-0 rounded-lg object-cover" alt="" src={endpoints.maichart.image(chart)} />
        <span className="line-clamp-2 text-left text-sm font-semibold break-words text-white">{title}</span>
      </div>
      {error || (data && !data.isUploader) ? <p role="alert">{t('user/Coauthors.ChangeError')}</p> : !data ? <p>{t('user/Coauthors.Loading')}</p> : (
        step.kind === 'list' ? (
          <>
            <label className="relative block shrink-0">
              <LuSearch className="absolute top-3.5 left-3.5 text-white/50" size={17} />
              <input autoFocus={!full} disabled={full} value={full ? '' : text} maxLength={24} placeholder={full ? t('user/Coauthors.Full') : t('user/Coauthors.Search')} aria-label={full ? t('user/Coauthors.Full') : t('user/Coauthors.Search')}
                onChange={e => setText(e.target.value)} type="search" autoComplete="off"
                className="h-11 w-full rounded-xl border border-white/15 bg-black/20 pr-3 pl-10 text-base text-white outline-none placeholder:text-white/40 focus:border-blue-400 disabled:text-sm disabled:placeholder:text-amber-200/90" />
            </label>
            {searching ? (
              <div className="mt-3 min-h-20 max-h-72 overflow-auto overscroll-contain" aria-live="polite">
                {results.error ? <p>{t('user/Coauthors.ChangeError')}</p>
                  : !results.data || query !== text.trim() ? <p>{t('user/Coauthors.Loading')}</p>
                    : !results.data.length ? <p className="my-5 text-center text-sm text-white/55!">{t('user/Coauthors.NoMatch')}</p>
                      : results.data.map(person => {
                        const existing = entries.find(item => item.userId === person.id);
                        return (
                          <button key={person.id} type="button" disabled={!!existing || busy} onClick={() => setStep({ kind: 'invite', person })}
                            className="marquee-host flex w-full cursor-pointer items-center gap-3 rounded-xl border-none bg-transparent p-2 text-white/65 hover:bg-white/8 disabled:cursor-default disabled:opacity-55">
                            <Person user={person} />
                            {existing ? <span className="text-xs">{existing.status === 'Accepted' ? t('user/Coauthors.Accepted') : t('user/Coauthors.Pending')}</span> : <LuChevronRight size={17} />}
                          </button>
                        );
                      })}
              </div>
            ) : (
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
            )}
          </>
        ) : (
          <>
            {selected ? (
              <>
                <div className="flex items-center gap-3">
                  <Person user={selected} />
                  <Link target="_blank" rel="noopener noreferrer" to={'/space?id=' + encodeURIComponent(selected.username)} className="flex items-center gap-1 text-xs text-blue-300">
                    {t('user/Coauthors.Profile')} <LuExternalLink size={13} />
                  </Link>
                </div>
                {verified ? (
                  <div className="mt-3 text-left">
                    {verified.joinDate && <span className="text-xs text-white/55">{t('space/SpacePage.JoinAt', { date: new Date(verified.joinDate).toLocaleDateString(getLocale(language)) })}</span>}
                    {verified.introduction && <p className="mt-2 max-h-24 overflow-auto text-sm whitespace-pre-wrap break-words text-white/75!">{verified.introduction}</p>}
                  </div>
                ) : <p>{profile.isLoading ? t('user/Coauthors.Loading') : t('user/Coauthors.ChangeError')}</p>}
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
                <button className={primary} disabled={busy || !verified} onClick={() => void perform('invite')}><LuMail size={16} />{t('user/Coauthors.Send')}</button>
              ) : (
                <button className={primary + ' bg-red-500! hover:bg-red-400!'} disabled={busy} onClick={() => void perform('remove', step.entry)}>
                  {step.entry.status === 'Pending' ? t('user/Coauthors.Withdraw') : t('user/Coauthors.RemoveShort')}
                </button>
              )}
            </footer>
          </>
        )
      )}
    </Modal>
  );
}
