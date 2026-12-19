import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSWR from 'swr';
import { LuCheck, LuCircleCheck, LuTriangleAlert, LuUsersRound } from 'react-icons/lu';
import { PageLayout } from '@/components';
import UserAvatar from '@/components/user/UserAvatar';
import SectionLoading from '@/components/ui/SectionLoading';
import { CARD_SURFACE_CLASS } from '@/components/ui/surface';
import { endpoints } from '@/config/api';
import { useUserContext } from '@/hooks';
import { apiFetcher } from '@/utils/apiClient';
import { changeCredit, refreshCredit, type Invitation } from '@/utils/coauthor';
import { forgetTicket, invitationKey, ticketFor } from '@/utils/chartInvitation';
import { stripTmpTags } from '@/utils/richTextUtils';

/** Opening the email only previews the credit. The two buttons are the only decision triggers. */
export default function CoauthorPage() {
  const [params] = useSearchParams();
  const { user } = useUserContext();
  const chart = params.get('chartId') ?? '';
  const event = params.get('eventId') ?? '';
  return (
    <PageLayout centered>
      <div className="mx-auto w-full max-w-md px-2 py-10">
        <article className={CARD_SURFACE_CLASS + ' bg-black/15 p-6 sm:p-8'}>
          <Decision key={chart + event + user?.id} chart={chart} event={event} />
        </article>
      </div>
    </PageLayout>
  );
}

function Decision({ chart, event }: { chart: string; event: string }) {
  const { t } = useTranslation();
  const { user } = useUserContext();
  const key = invitationKey('coauthor', chart, event);
  const { data: preview, error, isLoading, mutate } = useSWR<Invitation>(key ? [key, user?.id] : null, ([path]) => apiFetcher(path), {
    shouldRetryOnError: false, revalidateOnFocus: false, dedupingInterval: 0,
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A decline removes the event. Keep the receipt only until the user leaves this page.
  const [declined, setDeclined] = useState<Invitation | null>(null);
  const data = declined ?? preview;
  const ticket = ticketFor('coauthor', chart, event);
  if (isLoading) return <SectionLoading />;
  const accepted = data?.status === 'Accepted';
  const closed = declined !== null;
  const unavailable = !data || error || (!ticket && !closed && !accepted);

  async function decide(accept: boolean) {
    if (!key || !ticket || !data || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await changeCredit(key + '/decision', data.csrfToken, { ticket, accept });
      forgetTicket();
      if (accept) {
        await mutate({ ...data, status: 'Accepted' }, false);
      } else {
        setDeclined(data);
        await mutate(undefined, false);
      }
      refreshCredit(chart);
    } catch {
      setFailed(true);
      await mutate().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  const Icon = unavailable || closed ? LuTriangleAlert : accepted ? LuCircleCheck : LuUsersRound;
  const tone = unavailable || closed ? 'bg-amber-400/10 text-amber-300'
    : accepted ? 'bg-emerald-500/15 text-emerald-300' : 'bg-blue-500/15 text-blue-300';
  return (
    <div className="text-center" role="status">
      <span className={'mx-auto mb-4 grid size-12 place-items-center rounded-full ' + tone}><Icon size={24} /></span>
      <h1 className="m-0 text-center! text-xl! font-semibold text-white!">
        {unavailable ? t('user/Coauthors.Invalid') : accepted ? t('user/Coauthors.AcceptedTitle')
          : closed ? t('user/Coauthors.Closed') : t('user/Coauthors.Invitation')}
      </h1>
      {unavailable ? <p className="mt-3 text-sm text-white/65!">{t('user/Coauthors.InvalidHint')}</p> : data && (
        <>
          <div className="my-5 flex items-center gap-3 rounded-xl border border-white/10 bg-white/4 p-3 text-left">
            <img src={endpoints.maichart.image(chart)} alt="" className="size-16 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0">
              <Link to={'/song?id=' + chart} className="font-semibold break-words text-white hover:underline">{stripTmpTags(data.title)}</Link>
              <p className="m-0 mt-1 truncate text-sm text-white/60!">{data.artist}</p>
              <p className="m-0 mt-1 truncate text-xs text-white/55!">{t('song/SongPage.Designer')} · {data.designer}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="shrink-0 text-white/55">{t('song/SongComments.Uploader')}</span>
            <Link className="flex min-w-0 items-center gap-2 text-white hover:underline" to={'/space?id=' + encodeURIComponent(data.uploader)}>
              <UserAvatar username={data.uploader} className="size-7 rounded-full" alt="" />
              <span className="truncate">@{data.uploader}</span>
            </Link>
          </div>
          {closed || accepted ? (
            <Link to={'/song?id=' + chart} className="mt-6 block rounded-xl bg-white/10 py-3 text-sm font-medium text-white">{t('user/Coauthors.ViewChart')}</Link>
          ) : (
            <>
              <p className="my-5 border-t border-white/10 pt-4 text-left text-sm leading-relaxed text-white/65!">{t('user/Coauthors.Consent')}</p>
              {failed && <p role="alert" className="mb-3 text-sm text-red-300!">{t('user/Coauthors.DecisionError')}</p>}
              <div className="flex gap-3">
                <button disabled={busy} className="h-11 cursor-pointer rounded-xl border border-white/10 bg-white/5 px-5 text-sm text-white/75 hover:bg-white/10 disabled:opacity-50" onClick={() => void decide(false)}>{t('user/Coauthors.Decline')}</button>
                <button disabled={busy} className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-blue-500 px-3 text-sm font-semibold text-white hover:bg-blue-400 disabled:opacity-50" onClick={() => void decide(true)}>
                  <LuCheck size={18} />{t('user/Coauthors.Accept')}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
