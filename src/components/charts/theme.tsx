import type { ReactNode } from 'react';
import { useUi } from '../../store/ui';

export function useChartTheme() {
  const theme = useUi((s) => s.theme);
  return theme === 'dark'
    ? { grid: '#1E2A44', axis: '#8A97B0', ink: '#E6EBF5', muted: '#8A97B0', cursor: '#E6EBF5', bg: '#111C33', ir: '#E6EBF5' }
    : { grid: '#D4DCE8', axis: '#526078', ink: '#0F1B2D', muted: '#526078', cursor: '#0F1B2D', bg: '#FFFFFF', ir: '#0F1B2D' };
}

export function TipBox({ title, rows }: { title?: ReactNode; rows: { label: string; value: ReactNode; color?: string }[] }) {
  return (
    <div className="rounded-lg border border-line bg-surface2 px-3 py-2 text-xs shadow-xl">
      {title && <div className="mb-1 font-semibold text-ink">{title}</div>}
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            {r.color && <span className="h-2 w-2 rounded-full" style={{ background: r.color }} aria-hidden />}
            {r.label}
          </span>
          <span className="num font-mono text-ink">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export const axisProps = (c: ReturnType<typeof useChartTheme>) => ({
  stroke: c.grid,
  tick: { fill: c.axis, fontSize: 11 },
  tickLine: false,
});
