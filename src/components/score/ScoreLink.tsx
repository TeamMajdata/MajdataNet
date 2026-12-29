import { useTranslation } from 'react-i18next';
import { LuClipboardList, LuHistory, LuPlay } from 'react-icons/lu';
import { Link } from 'react-router-dom';
import { isScoreId } from '@/utils/scoreLookup';

const ACTIONS = {
  history: { Icon: LuHistory, label: 'score/ScorePage.History', short: 'score/ScorePage.HistoryShort' },
  replay: { Icon: LuPlay, label: 'score/ScorePage.Replay', short: 'score/ScorePage.ReplayShort' },
  details: { Icon: LuClipboardList, label: 'score/ScorePage.Details', short: 'score/ScorePage.DetailsShort' },
} as const;

interface ScoreLinkProps {
  id?: string;
  action: keyof typeof ACTIONS;
  subject: string;
  placement: 'ranking' | 'cover' | 'best';
}

/** 最佳成绩只进历史，最近游玩用单次成绩 ID。旧列表没有 ID 时保留原来的歌曲和玩家链接。 */
export default function ScoreLink({ id, action, subject, placement }: ScoreLinkProps) {
  const { t } = useTranslation();
  if (!isScoreId(id)) return null;

  const { Icon, label, short } = ACTIONS[action];
  const title = t(label);
  const style = placement === 'cover'
    ? `score-card-action absolute bottom-1.5 left-1.5 px-2 border border-white/20 backdrop-blur-sm ${action === 'replay' ? 'bg-blue-600/95 hover:bg-blue-500 text-white' : 'bg-slate-950/80 hover:bg-slate-800 text-sky-100'}`
    : 'min-w-8 bg-sky-400/10 hover:bg-sky-400/20 text-sky-200 hover:text-white';

  return (
    <Link
      to={`/score?id=${id}`}
      state={{ fromScoreList: true }}
      aria-label={subject ? `${title} · ${subject}` : title}
      title={title}
      className={`inline-flex shrink-0 items-center justify-center gap-1 h-8 rounded-lg font-medium text-xs whitespace-nowrap no-underline transition-colors focus-visible:outline-2 focus-visible:outline-sky-300 ${style}`}
    >
      <Icon aria-hidden="true" className="size-4" fill={action === 'replay' ? 'currentColor' : 'none'} />
      {placement !== 'best' && <span className={placement === 'ranking' ? 'hidden @lg:inline' : ''}>{t(short)}</span>}
    </Link>
  );
}
