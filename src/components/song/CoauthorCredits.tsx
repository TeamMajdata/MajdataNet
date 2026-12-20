import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import MarqueeText from '@/components/ui/MarqueeText';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import UserAvatar from '@/components/user/UserAvatar';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { endpoints } from '@/config/api';
import { useUserContext } from '@/hooks';
import type { UserBrief } from '@/types';
import { apiFetcher } from '@/utils/apiClient';
import { changeCredit, refreshCredit, type CreditList } from '@/utils/coauthor';

/** Public profiles omit invitation IDs. Resolve the caller's event only when leaving. */
export default function CoauthorCredits({ chart, authors }: { chart: string; authors: UserBrief[] }) {
  const { user } = useUserContext();
  const touch = useMediaQuery('(hover: none)');
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  async function leave() {
    if (!user || busy) return;
    setBusy(true);
    try {
      const data = await apiFetcher<CreditList>(endpoints.coauthor.list(chart));
      const entry = data.entries.find(item => item.userId === user.id && item.status === 'Accepted');
      if (entry) {
        await changeCredit(endpoints.coauthor.item(chart, entry.eventId) + '?status=Accepted', data.csrfToken, undefined, 'DELETE');
      }
      setConfirming(false);
      refreshCredit(chart);
    } catch {
      toast.error(t('user/Coauthors.ChangeError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <dt>{t('user/Coauthors.Credits')}</dt>
      <dd className={'flex-col items-stretch! max-md:pr-12' + (touch ? ' marquee-auto' : '')}>
        {authors.map(author => (
          <span key={author.id} className="marquee-host flex w-full min-w-0 items-center gap-1.5">
            <Link className="marquee-host max-w-full" to={'/space?id=' + encodeURIComponent(author.username)} title={'@' + author.username}>
              <UserAvatar username={author.username} avatarId={author.avatarId} alt="" className="size-5 shrink-0 rounded-full" />
              <MarqueeText className="min-w-0">{author.username}</MarqueeText>
            </Link>
            {author.id === user?.id && (
              <button type="button" onClick={() => setConfirming(true)} className="shrink-0 cursor-pointer border-none bg-transparent text-xs text-white/55 hover:text-white">
                {t('user/Coauthors.Leave')}
              </button>
            )}
          </span>
        ))}
        <ConfirmDialog open={confirming} title={t('user/Coauthors.Leave')} message={t('user/Coauthors.LeaveHint')}
          confirmLabel={t('user/Coauthors.Leave')} danger busy={busy} onConfirm={() => void leave()} onCancel={() => setConfirming(false)} />
      </dd>
    </div>
  );
}
