import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { LuArrowRightLeft, LuCheck, LuCircleCheck, LuTriangleAlert } from 'react-icons/lu';
import useSWR from 'swr';
import { PageLayout } from '@/components';
import { CARD_SURFACE_CLASS } from '@/components/ui/surface';
import SectionLoading from '@/components/ui/SectionLoading';
import UserAvatar from '@/components/user/UserAvatar';
import { endpoints } from '@/config/api';
import { useUserContext } from '@/hooks';
import { apiFetcher } from '@/utils/apiClient';
import { changeInvitation, forgetTicket, invitationKey, ticketFor } from '@/utils/chartInvitation';
import { creditLimitReached, refreshOwnership, type TransferPreview } from '@/utils/transfer';
import { stripTmpTags } from '@/utils/richTextUtils';

export default function TransferPage() {
  const [params] = useSearchParams();
  const { user } = useUserContext();
  const chart = params.get('chartId') ?? '';
  const event = params.get('eventId') ?? '';
  return (
    <PageLayout centered>
      <div className="mx-auto w-full max-w-md px-2 py-10">
        <article className={CARD_SURFACE_CLASS + ' bg-black/15 p-6 text-center sm:p-8'}>
          <Decision key={chart + event + user?.id} chart={chart} event={event} />
        </article>
      </div>
    </PageLayout>
  );
}

function Decision({ chart, event }: { chart: string; event: string }) {
  const { t } = useTranslation();
  const { user } = useUserContext();
  const key = invitationKey('transfer', chart, event);
  const ticket = ticketFor('transfer', chart, event);
  const { data, isLoading, error, mutate } = useSWR<TransferPreview>(
    key ? [key, user?.id] : null, ([path]) => apiFetcher(path), { shouldRetryOnError: false, revalidateOnFocus: false, dedupingInterval: 0 });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'accepted' | 'declined' | null>(null);
  const [failure, setFailure] = useState('');

  async function decide(accept: boolean) {
    if (busy || !key || !ticket || !data) return;
    setBusy(true);
    setFailure('');
    try {
      await changeInvitation(key + '/decision', data.csrfToken, { ticket, accept });
      forgetTicket();
      setResult(accept ? 'accepted' : 'declined');
      await mutate(undefined, false);
      if (accept) refreshOwnership(chart);
    } catch (err) {
      setFailure(creditLimitReached(err) ? t('user/Transfer.Full') : t('user/Transfer.Error'));
      await mutate().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  if (result) return (
    <div role="status">
      <LuCircleCheck size={38} className="mx-auto mb-4 text-emerald-300" />
      <h1 className="m-0 text-xl! font-semibold text-white!">{result === 'accepted' ? t('user/Transfer.Accepted') : t('user/Transfer.Declined')}</h1>
      <Link to={result === 'accepted' ? '/user/charts' : '/song?id=' + chart}
        className="mt-5 block rounded-xl bg-white/10 py-3 text-sm text-white">
        {result === 'accepted' ? t('user/charts/ChartsPage.ChartsManagement') : t('user/Coauthors.ViewChart')}
      </Link>
    </div>
  );
  if (isLoading) return <SectionLoading />;
  if (error || !data || !ticket) return (
    <div role="alert">
      <LuTriangleAlert size={32} className="mx-auto mb-4 text-amber-200" />
      <h1 className="m-0 text-xl! text-white!">{t('user/Transfer.Unavailable')}</h1>
      <p className="mt-3 text-sm leading-relaxed text-white/65!">{t('user/Transfer.InvalidHint')}</p>
    </div>
  );

  return (
    <>
      <span className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-amber-400/15 text-amber-200"><LuArrowRightLeft size={22} /></span>
      <h1 className="m-0 text-center! text-xl! font-semibold text-white!">{t('user/Transfer.Invitation')}</h1>
      <div className="my-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/4 p-3 text-left">
        <img src={endpoints.maichart.image(chart)} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
        <div className="min-w-0">
          <Link to={'/song?id=' + chart} className="font-semibold wrap-anywhere text-white hover:underline">{stripTmpTags(data.title)}</Link>
          <p className="m-0 mt-1 truncate text-sm text-white/60!">{data.artist}</p>
          <p className="m-0 mt-1 truncate text-xs text-white/55!">{t('song/SongPage.Designer')} · {data.designer}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="shrink-0 text-white/55">{t('user/Transfer.From')}</span>
        <Link className="flex min-w-0 items-center gap-2 text-white hover:underline" to={'/space?id=' + encodeURIComponent(data.uploader)}>
          <UserAvatar username={data.uploader} className="size-7 rounded-full" alt="" />
          <span className="truncate">@{data.uploader}</span>
        </Link>
      </div>
      <div className="my-5 border-t border-white/10 pt-4 text-left text-sm leading-relaxed">
        <p className="m-0 font-medium text-white!">{t('user/Transfer.Consent')}</p>
        <p className="m-0 mt-2 text-white/70!">{data.keepOriginalOwnerAsCoauthor ? t('user/Transfer.Preserved') : t('user/Transfer.NotPreserved')} {t('user/Transfer.OtherCredits')}</p>
      </div>
      {failure && <p role="alert" className="mb-3 text-sm text-red-300!">{failure}</p>}
      <div className="flex gap-3">
        <button disabled={busy} className="min-h-11 cursor-pointer rounded-xl border border-white/10 bg-white/5 px-5 text-sm text-white/75 hover:bg-white/10 disabled:opacity-50" onClick={() => void decide(false)}>{t('user/Coauthors.Decline')}</button>
        <button disabled={busy} className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-amber-400 px-3 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50" onClick={() => void decide(true)}>
          <LuCheck size={18} />{t('user/Transfer.Accept')}
        </button>
      </div>
    </>
  );
}
