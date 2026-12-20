import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuArrowRightLeft, LuChevronRight, LuExternalLink, LuSearch, LuUsersRound, LuX } from 'react-icons/lu';
import { useDebounce } from 'use-debounce';
import useSWR from 'swr';
import { Link } from 'react-router-dom';
import MarqueeText from '@/components/ui/MarqueeText';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import Modal from '@/components/ui/Modal';
import UserAvatar from '@/components/user/UserAvatar';
import { endpoints } from '@/config/api';
import { apiFetcher } from '@/utils/apiClient';
import type { UserBrief } from '@/types';

export interface ManagementProps {
  chart: string;
  title: string;
  onClose: () => void;
  onSwitch: () => void;
}

const icon = 'grid size-9 shrink-0 cursor-pointer place-items-center rounded-full border-none bg-transparent text-white/65 hover:bg-white/10 hover:text-white';

export function ManagementFrame({ chart, title, onClose, onSwitch, transfer = false, busy, back, children }: ManagementProps & {
  transfer?: boolean;
  busy: boolean;
  back?: { label: string; action: () => void };
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const heading = useId();
  const touch = useMediaQuery('(hover: none)');
  const tab = 'inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border-none bg-transparent px-2 py-2 text-sm font-medium text-white/60 hover:text-white cursor-pointer disabled:cursor-default disabled:opacity-60';
  return (
    <Modal open onClose={onClose} dismissible={!busy} labelledBy={heading} scrollable className={'flex max-h-[calc(100dvh-2rem)] max-w-md flex-col overflow-y-auto p-5 sm:p-6' + (touch ? ' marquee-auto' : '')}>
      <header className="mb-4 flex shrink-0 items-center gap-2">
        {back && <button className={icon} disabled={busy} onClick={back.action} aria-label={t('user/Coauthors.Back')}><LuArrowLeft size={18} /></button>}
        <h2 id={heading} className="m-0 flex-1 text-left! text-lg! font-semibold text-white!">{back?.label ?? t('user/Coauthors.Manage')}</h2>
        <button type="button" disabled={busy} onClick={onClose} className={icon} aria-label={t('user/Coauthors.Close')}><LuX size={20} /></button>
      </header>
      <div className="mb-4 flex shrink-0 items-center gap-3 rounded-xl border border-white/10 bg-white/4 p-3">
        <img className="size-12 shrink-0 rounded-lg object-cover" alt="" src={endpoints.maichart.image(chart)} />
        <span className="line-clamp-2 text-left text-sm font-semibold wrap-anywhere text-white">{title}</span>
      </div>
      {!back && (
        <div className="mb-4 flex shrink-0 gap-1 rounded-xl bg-black/35 p-1">
          <button type="button" aria-pressed={!transfer} disabled={busy} onClick={transfer ? onSwitch : undefined}
            className={tab + ' aria-pressed:bg-blue-500/20 aria-pressed:text-blue-200'}>
            <LuUsersRound size={16} />{t('user/Transfer.Credits')}
          </button>
          <button type="button" aria-pressed={transfer} disabled={busy} onClick={transfer ? undefined : onSwitch}
            className={tab + ' aria-pressed:bg-amber-400/15 aria-pressed:text-amber-200'}>
            <LuArrowRightLeft size={16} />{t('user/Transfer.Title')}
          </button>
        </div>
      )}
      {children}
    </Modal>
  );
}

export function Person({ user }: { user: UserBrief }) {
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

export function RecipientCard({ person }: { person: UserBrief }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-3">
      <Person user={person} />
      <Link target="_blank" rel="noopener noreferrer" to={'/space?id=' + encodeURIComponent(person.username)}
        className="flex shrink-0 items-center gap-1 text-xs text-blue-300">
        {t('user/Coauthors.Profile')} <LuExternalLink size={13} />
      </Link>
    </div>
  );
}

/** Select by immutable account ID. A search response already contains all three public identity fields. */
export function RecipientPicker({ search, placeholder, full, disabledReason, onSelect, children }: {
  search: (query: string) => string;
  placeholder: string;
  full?: boolean;
  disabledReason?: (person: UserBrief) => string | undefined;
  onSelect: (person: UserBrief) => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [query] = useDebounce(text.trim(), 300);
  const searching = !full && text.trim() !== '';
  const results = useSWR<UserBrief[]>(searching && query === text.trim() ? search(query) : null,
    apiFetcher, { shouldRetryOnError: false });
  const label = full ? t('user/Coauthors.Full') : placeholder;
  return (
    <>
      <label className="relative block shrink-0">
        <LuSearch className="absolute top-3.5 left-3.5 text-white/50" size={17} />
        <input autoFocus={!full} disabled={full} value={full ? '' : text} maxLength={24} placeholder={label} aria-label={label}
          onChange={e => setText(e.target.value)} type="search" autoComplete="off"
          className="h-11 w-full rounded-xl border border-white/15 bg-black/20 pr-3 pl-10 text-base text-white outline-none placeholder:text-white/40 focus:border-blue-400 disabled:text-sm disabled:placeholder:text-amber-200/90" />
      </label>
      {!searching ? children : (
        <div className="mt-3 min-h-20 max-h-72 overflow-auto overscroll-contain" aria-live="polite">
          {results.error ? <p>{t('user/Coauthors.ChangeError')}</p>
            : !results.data || query !== text.trim() ? <p>{t('user/Coauthors.Loading')}</p>
              : !results.data.length ? <p className="my-5 text-center text-sm text-white/55!">{t('user/Coauthors.NoMatch')}</p>
                : results.data.map(person => {
                  const reason = disabledReason?.(person);
                  return (
                    <button key={person.id} type="button" disabled={!!reason} onClick={() => onSelect(person)}
                      className="marquee-host flex w-full cursor-pointer items-center gap-3 rounded-xl border-none bg-transparent p-2 text-white/65 hover:bg-white/8 disabled:cursor-default disabled:opacity-55">
                      <Person user={person} />
                      {reason ? <span className="text-xs">{reason}</span> : <LuChevronRight size={17} />}
                    </button>
                  );
                })}
        </div>
      )}
    </>
  );
}
