import { memo, useMemo, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReplayTiming } from '@majdata/majview';
import { formatDuration } from '@/utils/simai';

const deltas = [150, 100, 50, 33, 16, 0, -16, -33, -50, -100, -150];
const height = 360;
const y = (delta: number) => 12 + (150 - Math.max(-150, Math.min(150, delta))) * height / 300;
const signed = (value: number) => (value > 0 ? '+' : '') + value;
type Point = ReplayTiming['points'][number];
type IndexedPoint = [index: number, point: Point];

function chartTime(seconds: number, precise = false) {
  const ms = Math.round(Math.abs(seconds) * 1000);
  const clock = formatDuration(Math.floor(ms / 1000)).padStart(5, '0');
  const fraction = precise ? '.' + String(ms % 1000).padStart(3, '0') : '';
  return (seconds < 0 && ms ? '-' : '') + clock + fraction;
}

function DeltaAxis() {
  return (
    <svg width="36" height={height + 44} aria-hidden="true">
      {deltas.map(delta => (
        <text key={delta} x="32" y={y(delta)} textAnchor="end" dominantBaseline="central"
          className={delta === 0 ? 'is-origin' : undefined}>{signed(delta)}</text>
      ))}
    </svg>
  );
}

// Keep the point layer stable while inspecting an individual hit.
const Points = memo(function Points({ points, start, duration }: { points: IndexedPoint[]; start: number; duration: number }) {
  return (
    <g className="score-scatter-points">
      {points.map(([index, { time, deltaMs, band }]) => (
        <circle key={index} cx={(time - start) / duration * 100 + '%'} cy={y(deltaMs)} r="2.75" className={'grade-' + band} />
      ))}
    </g>
  );
});

export default function ScoreScatter({ timing, hiddenBands }: { timing: ReplayTiming; hiddenBands: readonly Point['band'][] }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Point>();
  const { start, end } = timing;
  // Keep the original keys so a remaining circle never transitions from a hidden note's position or color.
  const points = useMemo(() => Array.from(timing.points.entries())
    .filter(([, point]) => !hiddenBands.includes(point.band)), [timing.points, hiddenBands]);
  if (selected && hiddenBands.includes(selected.band)) setSelected(undefined);
  if (!timing.points.length) return <p className="score-note px-4 sm:px-5 pb-5">{t('score/ScorePage.ScatterEmpty')}</p>;

  const duration = end - start || 1;
  const x = (time: number) => (time - start) / duration * 100 + '%';
  // Anchor the grid to chart zero, including when the first note precedes it.
  // Bound the number of grid lines for exceptionally long or malformed charts.
  const step = 30 * Math.max(1, Math.ceil(duration / (30 * 600)));
  const first = Math.ceil(start / step);
  const ticks = Array.from({ length: Math.floor(end / step) - first + 1 }, (_, i) => (first + i) * step);
  if (ticks.length === 1 && Math.max(-start, end) >= 1) ticks.push(Math.trunc(end >= -start ? end : start));

  function inspect(event: PointerEvent<SVGSVGElement>) {
    const { left, top, width } = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - left, py = event.clientY - top;
    let nearest: Point | undefined;
    let distance = (event.pointerType === 'touch' ? 18 : 9) ** 2;
    for (const [, point] of points) {
      const dx = (point.time - start) / duration * width - px;
      const squared = dx * dx + (y(point.deltaMs) - py) ** 2;
      if (squared <= distance) {
        nearest = point;
        distance = squared;
      }
    }
    setSelected(nearest);
  }

  return (
    <figure className="score-scatter">
      <figcaption>
        <span>Δ (ms)</span>
        {selected && (
          <span className={'grade-' + selected.band}>
            {`t = ${chartTime(selected.time, true)} · Δ = ${signed(Number(selected.deltaMs.toFixed(2)))} ms`}
          </span>
        )}
      </figcaption>
      <div className="score-scatter-grid">
        <DeltaAxis />
        <div className="score-scatter-scroll" onScroll={() => setSelected(undefined)}>
          <svg
            role="img" aria-label={t('score/ScorePage.Scatter')} width="100%" height={height + 44}
            style={{ minWidth: duration / step * (start <= -step ? 3.75 : 3.125) + 'em' }}
            onPointerDown={inspect} onPointerMove={inspect}
            onPointerLeave={event => { if (event.pointerType !== 'touch') setSelected(undefined); }}
            onPointerCancel={() => setSelected(undefined)}
          >
            {deltas.map(delta => (
              <line key={delta} className={delta === 0 ? 'is-origin' : undefined}
                x1="-16" x2="100%" y1={y(delta)} y2={y(delta)} />
            ))}
            {ticks.map(time => (
              <g key={time} className={time === 0 && start < 0 ? 'is-origin' : undefined}>
                <line x1={x(time)} x2={x(time)} y1={y(150)} y2={y(-150)} />
                <text x={x(time)} y={y(-150) + 23} textAnchor="middle">{chartTime(time)}</text>
              </g>
            ))}
            <Points points={points} start={start} duration={duration} />
            {selected && <circle cx={x(selected.time)} cy={y(selected.deltaMs)} r="5" fill="none" stroke="white" strokeWidth="1.5" />}
          </svg>
        </div>
        <span>t</span>
      </div>
    </figure>
  );
}
