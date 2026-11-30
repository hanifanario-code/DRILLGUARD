import { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Alert, IrPoint } from '../../engine/alerts';
import { EVENT_LABEL } from '../../engine/classify';
import { formatDateTime, formatShort } from '../../engine/time';
import type { Interval, NptEvent, RiskCategory, RiskLimits, StateId } from '../../engine/types';
import { duration, num, pct } from '../../lib/format';
import { RISK_META, STATE_META } from '../../lib/meta';
import { LegendRow } from '../ui';
import { axisProps, TipBox, useChartTheme } from './theme';

/** Tren Indeks Risiko dengan pita kategori dan titik peringatan. */
export function IrTrendChart({
  points,
  alerts,
  limits,
  height = 260,
  animate = true,
  domain,
}: {
  points: IrPoint[];
  alerts: Alert[];
  limits: RiskLimits;
  height?: number;
  animate?: boolean;
  domain?: [number, number];
}) {
  const c = useChartTheme();
  const data = useMemo(
    () => points.map((p) => ({ i: p.index, t: p.timeMs, ir: +p.ir.toFixed(2), state: p.state, cat: p.category })),
    [points],
  );
  const alertPts = useMemo(() => alerts.map((a) => ({ i: a.index, ir: +a.ir.toFixed(2), a })), [alerts]);
  const bands: [number, number, RiskCategory][] = [
    [0, limits.medium, 0],
    [limits.medium, limits.high, 1],
    [limits.high, limits.critical, 2],
    [limits.critical, 100, 3],
  ];
  return (
    <>
      <div style={{ height }}>
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
            {bands.map(([y1, y2, k]) => (
              <ReferenceArea key={k} y1={y1} y2={y2} fill={RISK_META[k].color} fillOpacity={0.08} stroke="none" ifOverflow="hidden" />
            ))}
            <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="i"
              type="number"
              domain={domain ?? ['dataMin', 'dataMax']}
              allowDataOverflow
              {...axisProps(c)}
              tickFormatter={(i: number) => {
                const d = data[i - (data[0]?.i ?? 0)];
                return d ? formatShort(d.t) : '';
              }}
              minTickGap={24}
              label={{ value: 'Waktu', position: 'insideBottom', offset: -8, fill: c.axis, fontSize: 11 }}
            />
            <YAxis domain={[0, 100]} {...axisProps(c)} width={40} label={{ value: 'IR', angle: -90, position: 'insideLeft', fill: c.axis, fontSize: 11 }} />
            <Line dataKey="ir" stroke={c.ir} strokeWidth={1.8} dot={false} isAnimationActive={animate} animationDuration={900} />
            <Scatter data={alertPts} dataKey="ir" fill="#EF4444" stroke={c.bg} isAnimationActive={animate} animationBegin={600} />
            <Tooltip
              cursor={{ stroke: c.cursor, strokeOpacity: 0.35 }}
              content={({ payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!d || d.t === undefined) return null;
                const al = alerts.find((a) => a.index === d.i);
                return (
                  <TipBox
                    title={formatDateTime(d.t)}
                    rows={[
                      { label: 'Indeks Risiko', value: num(d.ir, 1) },
                      { label: 'Kategori', value: RISK_META[d.cat as RiskCategory].name, color: RISK_META[d.cat as RiskCategory].color },
                      { label: 'Status', value: STATE_META[d.state as StateId].code, color: STATE_META[d.state as StateId].color },
                      ...(al ? [{ label: 'Peringatan', value: al.trigger === 'category' ? 'kategori naik' : 'IR naik', color: '#EF4444' }] : []),
                    ]}
                  />
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <LegendRow
        items={[
          { label: 'Indeks Risiko', color: c.ir },
          { label: 'Peringatan terbit', color: '#EF4444', dot: true },
          ...([0, 1, 2, 3] as RiskCategory[]).map((k) => ({ label: `Pita ${RISK_META[k].name}`, color: `${RISK_META[k].color}66` })),
        ]}
      />
    </>
  );
}

/** Timeline status S1–S4 sebagai pita berwarna (dirangkum per episode). */
export function StateTimeline({ intervals, intervalMin }: { intervals: Interval[]; intervalMin: number }) {
  const runs = useMemo(() => {
    const out: { state: StateId; start: number; n: number; t0: number }[] = [];
    for (const iv of intervals) {
      const last = out[out.length - 1];
      if (last && last.state === iv.state) last.n++;
      else out.push({ state: iv.state, start: iv.index, n: 1, t0: iv.timeMs });
    }
    return out;
  }, [intervals]);
  const [hover, setHover] = useState<number | null>(null);
  const total = intervals.length || 1;
  const h = hover !== null ? runs[hover] : null;
  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${total} 10`} preserveAspectRatio="none" className="h-10 w-full rounded" role="img" aria-label="Timeline status operasi">
          {runs.map((r, k) => (
            <rect
              key={k}
              x={r.start}
              y={0}
              width={r.n}
              height={10}
              fill={STATE_META[r.state].color}
              opacity={hover === null || hover === k ? 1 : 0.45}
              style={{ transition: 'opacity 0.15s ease', cursor: 'pointer' }}
              onMouseEnter={() => setHover(k)}
              onMouseLeave={() => setHover(null)}
            >
              <title>
                {STATE_META[r.state].code} {STATE_META[r.state].name} · {formatDateTime(r.t0)} · {duration(r.n * intervalMin)}
              </title>
            </rect>
          ))}
        </svg>
      </div>
      <div className="mt-1 flex justify-between font-mono text-[11px] text-muted">
        <span>{intervals[0] ? formatDateTime(intervals[0].timeMs) : ''}</span>
        <span>{intervals.length ? formatDateTime(intervals[intervals.length - 1].timeMs + intervalMin * 60000) : ''}</span>
      </div>
      <p className="mt-1 min-h-[20px] text-xs" aria-live="polite">
        {h
          ? `${STATE_META[h.state].code} ${STATE_META[h.state].name} mulai ${formatDateTime(h.t0)} selama ${duration(h.n * intervalMin)}`
          : 'Arahkan kursor ke pita untuk detail episode.'}
      </p>
      <LegendRow items={([0, 1, 2, 3] as StateId[]).map((s) => ({ label: `${STATE_META[s].code} ${STATE_META[s].name}`, color: STATE_META[s].color }))} />
    </div>
  );
}

/** Donut porsi waktu per status. */
export function StateDonut({ minutes }: { minutes: number[] }) {
  const c = useChartTheme();
  const total = minutes.reduce((a, b) => a + b, 0) || 1;
  const labels = ['Produktif (S1)', 'Abnormal (S2)', 'NPT (S3)', 'Recovery (S4)'];
  const data = minutes.map((m, i) => ({ name: labels[i], value: m, color: STATE_META[i as StateId].color }));
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row 2xl:gap-6">
      <div className="h-[180px] w-[180px] shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={55} outerRadius={82} paddingAngle={1} stroke={c.bg} animationDuration={800}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!d) return null;
                return <TipBox title={d.name} rows={[{ label: 'Durasi', value: duration(d.value) }, { label: 'Porsi', value: pct((100 * d.value) / total) }]} />;
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-start justify-between gap-3 border-b border-line pb-1.5 last:border-0">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: d.color }} aria-hidden />
              {d.name}
            </span>
            <span className="text-right">
              <span className="num block font-mono font-semibold">{pct((100 * d.value) / total)}</span>
              <span className="block text-xs text-muted">{duration(d.value)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pareto riwayat NPT per jenis (durasi + kumulatif %). */
export function ParetoChart({ data }: { data: { event: NptEvent; minutes: number; episodes: number }[] }) {
  const c = useChartTheme();
  const total = data.reduce((a, d) => a + d.minutes, 0) || 1;
  let cum = 0;
  const rows = data.map((d) => {
    cum += d.minutes;
    return { name: EVENT_LABEL[d.event], hours: +(d.minutes / 60).toFixed(2), cum: +((100 * cum) / total).toFixed(1), episodes: d.episodes };
  });
  return (
    <>
      <div className="h-[240px]">
        <ResponsiveContainer>
          <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" {...axisProps(c)} interval={0} height={40} tick={<WrapTick fill={c.axis} />} />
            <YAxis yAxisId="h" {...axisProps(c)} width={40} label={{ value: 'Jam', angle: -90, position: 'insideLeft', fill: c.axis, fontSize: 11 }} />
            <YAxis yAxisId="p" orientation="right" domain={[0, 100]} {...axisProps(c)} width={36} tickFormatter={(v: number) => `${v}%`} />
            <Bar yAxisId="h" dataKey="hours" fill="#EF4444" radius={[4, 4, 0, 0]} animationDuration={700} />
            <Line yAxisId="p" dataKey="cum" stroke={c.ink} strokeWidth={1.5} dot={{ r: 3, fill: c.ink }} animationDuration={700} animationBegin={500} />
            <Tooltip
              cursor={{ fill: c.grid, fillOpacity: 0.3 }}
              content={({ payload }) => {
                const d = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                if (!d) return null;
                return <TipBox title={d.name} rows={[{ label: 'Durasi NPT', value: `${num(d.hours, 2)} jam` }, { label: 'Episode', value: d.episodes }, { label: 'Kumulatif', value: pct(d.cum) }]} />;
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <LegendRow items={[{ label: 'Durasi NPT (jam)', color: '#EF4444' }, { label: 'Kumulatif (%)', color: c.ink }]} />
    </>
  );
}


/** Label sumbu kategori yang dipecah per kata agar tidak bertumpuk. */
export function WrapTick({ x, y, payload, fill }: { x?: number; y?: number; payload?: { value: string }; fill: string }) {
  const words = String(payload?.value ?? '').split(' ');
  return (
    <text x={x} y={y} textAnchor="middle" fill={fill} fontSize={11}>
      {words.map((w, i) => (
        <tspan key={i} x={x} dy={i === 0 ? 12 : 13}>
          {w}
        </tspan>
      ))}
    </text>
  );
}
