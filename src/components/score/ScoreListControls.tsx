import { useTranslation } from 'react-i18next';
import Pager from '@/components/ui/Pager';

export function ReplayFilter({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" aria-pressed={checked} onClick={onChange}
      className="ml-auto inline-flex gap-2 items-center min-h-9 cursor-pointer text-xs sm:text-sm text-white/70 hover:text-white aria-pressed:text-blue-200">
      {t('score/ScorePage.ReplaysOnly')}
      <span aria-hidden="true" className={`rounded-full p-0.5 h-5 w-9 transition-colors ${checked ? 'bg-blue-500' : 'bg-white/20'}`}>
        <span className={`block size-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

export function ScorePager({ page, totalPages, onPageChange }: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages < 2) return null;
  return (
    <div className="mt-5 flex justify-center max-sm:[&_nav]:gap-1 max-sm:[&_nav>button]:w-8 max-sm:[&_nav>div]:gap-1 max-sm:[&_nav>div]:text-xs max-sm:[&_input]:w-10">
      <Pager page={page} totalPages={totalPages} hasNext={page + 1 < totalPages} onPageChange={onPageChange} />
    </div>
  );
}
