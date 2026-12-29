import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuChevronRight } from 'react-icons/lu';
import type { ReplayResult } from '@majdata/majview';
import { scoreCategories, type JudgeInfo, type ReplayBreakdown } from '@majdata/majview/replay';
import SegmentedTabs from '@/components/ui/SegmentedTabs';
import type { PlayScoreDetails } from '@/types/score';
import { recordedJudgements, type ScoreJudgements as Judgements } from '@/utils/scoreJudgements';
import ScoreScatter from './ScoreScatter';

type Kind = keyof ReplayBreakdown;
type Row = ReplayBreakdown[Kind];
type Source = 'recorded' | 'computed';
type View = 'details' | 'scatter';

const bands = [
  ['critical', 'Critical', 'C'],
  ['perfect', 'Perfect', 'P'],
  ['great', 'Great', 'GR'],
  ['good', 'Good', 'GD'],
  ['miss', 'Miss', 'MS'],
] as const;

type Band = typeof bands[number][0];
const scatterGroups: { label: string; bands: Band[] }[] = [
  { label: 'Critical / Perfect', bands: ['critical', 'perfect'] },
  { label: 'Great', bands: ['great'] },
  { label: 'Good', bands: ['good'] },
];

const timingGrades = [
  ['Perfect 2nd', 'fastPerfect2nd', 'latePerfect2nd'],
  ['Perfect 3rd', 'fastPerfect3rd', 'latePerfect3rd'],
  ['Great', 'fastGreat', 'lateGreat'],
  ['Great 2nd', 'fastGreat2nd', 'lateGreat2nd'],
  ['Great 3rd', 'fastGreat3rd', 'lateGreat3rd'],
  ['Good', 'fastGood', 'lateGood'],
] as const;

function GradeDetail({ row }: { row: JudgeInfo }) {
  return (
    <div className="score-grade-detail">
      {(['Fast', 'Late'] as const).map(timing => (
        <dl key={timing} data-timing={timing}>
          {timingGrades.map(([grade, fast, late]) => (
            <div key={grade}>
              <dt><span>{timing}</span> {grade}</dt>
              <dd>{row[timing === 'Fast' ? fast : late]}</dd>
            </div>
          ))}
        </dl>
      ))}
      <dl className="score-grade-misses">
        <div><dt>Miss</dt><dd>{row.miss}</dd></div>
        <div><dt>Too Fast</dt><dd>{row.tooFast}</dd></div>
      </dl>
    </div>
  );
}

function Counts({ row }: { row: Row }) {
  return (
    <>
      <td>{bands.reduce((sum, [key]) => sum + row[key], 0)}</td>
      {bands.map(([key]) => <td key={key} className={row[key] ? undefined : 'is-zero'}>{row[key]}</td>)}
      <td>{row.dxScore}</td>
    </>
  );
}

function JudgementTable({ data, dxScore, expanded, onToggle }: {
  data: Judgements;
  dxScore: number;
  expanded: Kind | null;
  onToggle: (kind: Kind) => void;
}) {
  const { t } = useTranslation();
  const { byType, detail } = data;
  const total = (key: keyof Row) => scoreCategories.reduce((sum, kind) => sum + byType[kind][key], 0);
  const totals = {
    critical: total('critical'), perfect: total('perfect'), great: total('great'),
    good: total('good'), miss: total('miss'), dxScore: total('dxScore'),
  };
  return (
    <>
      <div className="score-judgement-scroll">
        <table aria-label={t('score/ScorePage.Judgements')}>
          <thead>
            <tr>
              <th scope="col">Note</th>
              <th scope="col">{t('score/ScorePage.NoteCount')}</th>
              {bands.map(([key, name, short]) => (
                <th key={key} scope="col" className={'grade-' + key} aria-label={name}>
                  <span className="max-sm:hidden">{name}</span>
                  <abbr className="sm:hidden" title={name}>{short}</abbr>
                </th>
              ))}
              <th scope="col" aria-label={t('score/ScorePage.DxScore')}>
                <span className="max-sm:hidden">{t('score/ScorePage.DxScore')}</span>
                <span className="sm:hidden">DX</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {scoreCategories.map(kind => {
              const open = expanded === kind;
              const label = kind[0].toUpperCase() + kind.slice(1);
              return (
                <Fragment key={kind}>
                  <tr className="score-note-row">
                    <th scope="row">
                      <button type="button" aria-expanded={open} onClick={() => onToggle(kind)}>
                        <LuChevronRight aria-hidden="true" />{label}
                      </button>
                    </th>
                    <Counts row={byType[kind]} />
                  </tr>
                  {open && (
                    <tr><td colSpan={8} className="score-grade-cell"><GradeDetail row={detail[kind]} /></td></tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr><th scope="row">{t('score/ScorePage.Total')}</th><Counts row={totals} /></tr>
          </tfoot>
        </table>
      </div>
      <div className="score-dx-formula">
        <span>{t('score/ScorePage.DxScore')}</span>
        <span>{totals.critical} × 3 + {totals.perfect} × 2 + {totals.great} = <strong>{totals.dxScore}</strong></span>
      </div>
      {totals.dxScore !== dxScore && (
        <p className="score-note px-4 pb-4">{t('score/ScorePage.JudgementMismatch', { score: dxScore })}</p>
      )}
    </>
  );
}

export default function ScoreJudgements({ score, result }: {
  score: PlayScoreDetails;
  result?: Pick<ReplayResult, 'detail' | 'byType' | 'dxScore' | 'timing'>;
}) {
  const { t } = useTranslation();
  const recorded = useMemo(() => recordedJudgements(score.detail), [score.detail]);
  const [view, setView] = useState<View>('details');
  const [hiddenBands, setHiddenBands] = useState<Band[]>([]);
  const [source, setSource] = useState<Source>();
  const [expanded, setExpanded] = useState<Kind | null>(null);
  const active = result ? source ?? (recorded ? 'recorded' : 'computed') : 'recorded';
  const title = t('score/ScorePage.Judgements');
  const views = [
    { key: 'details', label: title },
    { key: 'scatter', label: t('score/ScorePage.Scatter') },
  ] as const;
  const tabs = [
    { key: 'recorded', label: t('score/ScorePage.Recorded') },
    { key: 'computed', label: t('score/ScorePage.ReplayComputed') },
  ] as const;
  const data = active === 'computed' && result ? result : recorded;
  const content = data ? (
    <JudgementTable
      data={data} dxScore={active === 'computed' && result ? result.dxScore : score.dxScore}
      expanded={expanded} onToggle={kind => setExpanded(expanded === kind ? null : kind)}
    />
  ) : (
    <p className="score-note px-4 sm:px-5 pb-5">{t('score/ScorePage.NoJudgements')}</p>
  );
  return (
    <section className="score-judgements" aria-label={title}>
      <header>
        {result ? (
          <SegmentedTabs<View>
            tabs={views} active={view} label={t('score/ScorePage.Details')} idPrefix="score-view"
            className="score-view-tabs" onSelect={setView}
          />
        ) : <h2>{title}</h2>}
        {result && view === 'details' && (
          <SegmentedTabs<Source> tabs={tabs} active={active} label={title} idPrefix="judgements" onSelect={setSource} />
        )}
        {result && view === 'scatter' && result.timing.points.length > 0 && (
          <div className="score-scatter-legend">
            {scatterGroups.map(({ label, bands: group }) => (
              <button
                key={group[0]} type="button" className={'grade-' + group[0]}
                aria-pressed={!hiddenBands.includes(group[0])}
                onClick={() => setHiddenBands(hidden => hidden.includes(group[0])
                  ? hidden.filter(band => !group.includes(band)) : [...hidden, ...group])}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>
      {result ? (
        <>
          <div id="score-view-panel-details" role="tabpanel" aria-labelledby="score-view-tab-details" hidden={view !== 'details'}>
            {view === 'details' && tabs.map(({ key }) => (
              <div key={key} id={'judgements-panel-' + key} role="tabpanel" aria-labelledby={'judgements-tab-' + key} hidden={active !== key}>
                {active === key && content}
              </div>
            ))}
          </div>
          <div id="score-view-panel-scatter" role="tabpanel" aria-labelledby="score-view-tab-scatter" hidden={view !== 'scatter'}>
            {view === 'scatter' && <ScoreScatter timing={result.timing} hiddenBands={hiddenBands} />}
          </div>
        </>
      ) : content}
    </section>
  );
}
