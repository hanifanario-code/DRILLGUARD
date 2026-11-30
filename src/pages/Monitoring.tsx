import { BellRing, ChevronLeft, ChevronRight, Keyboard, Pause, Play, Radio, SkipBack, SkipForward, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { IrTrendChart } from '../components/charts/Charts';
import { axisProps, TipBox, useChartTheme } from '../components/charts/theme';
import { Card, cx, EmptyState, Explain, InfoTip, LegendRow, PageHeader, RiskBadge, StateBadge } from '../components/ui';
import type { Alert } from '../engine/alerts';
import { EVENT_LABEL } from '../engine/classify';
import { snapshotAt } from '../engine/pipeline';
import { formatDateTime, formatShort } from '../engine/time';
import type { Interval, RiskCategory, StateId } from '../engine/types';
import { duration, num, ttn, usd } from '../lib/format';
import { RISK_META, STATE_META } from '../lib/meta';
import { useAnalysis, useWorkspace } from '../store/workspace';

type Key = 'rop' | 'wob' | 'rpm' | 'torque' | 'pumpPressure' | 'flowRate' | 'depth';
const SERIES: { key: Key; label: string; unit: string; info: string; color: string; reversed?: boolean }[] = [
  { key: 'rop', label: 'ROP', unit: 'm/jam', info: 'rop', color: '#2FBF71' },
  { key: 'wob', label: 'WOB', unit: 'klbf', info: 'wob', color: '#60A5FA' },
  { key: 'rpm', label: 'RPM', unit: 'rpm', info: 'rpm', color: '#A78BFA' },
  { key: 'torque', label: 'Torsi', unit: 'kft·lbf', info: 'torque', color: '#F472B6' },
  { key: 'pumpPressure', label: 'Tekanan pompa', unit: 'psi', info: 'pump', color: '#22D3EE' },
  { key: 'flowRate', label: 'Laju alir', unit: 'gpm', info: 'flow', color: '#A3E635' },
  { key: 'depth', label: 'Kedalaman', unit: 'm', info: '', color: '#94A3B8', reversed: true },
];
const SPEEDS = [1, 10, 60];
const WINDOWS: { label: string; hours: number | null }[] = [
  { label: '6 jam', hours: 6 },
  { label: '24 jam', hours: 24 },
  { label: 'Semua', hours: null },
];

export default function MonitoringPage() {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  const c = useChartTheme();
  const n = a.intervals.length;
  const [cursor, setCursor] = useState(Math.max(0, n - 1));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [win, setWin] = useState<number | null>(24);
  const [toast, setToast] = useState<Alert | null>(null);
  const acc = useRef(0);
  const seenAlerts = useRef(0);

  useEffect(() => setCursor((cur) => Math.min(cur, Math.max(0, n - 1))), [n]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      acc.current += speed / 8;
      const step = Math.floor(acc.current);
      if (step < 1) return;
      acc.current -= step;
      setCursor((cur) => {
        const next = Math.min(n - 1, cur + step);
        if (next >= n - 1) setPlaying(false);
        return next;
      });
    }, 125);
    return () => window.clearInterval(id);
  }, [playing, speed, n]);

  const seek = useCallback(
    (to: number, stop = true) => {
      if (stop) setPlaying(false);
      setCursor(Math.min(n - 1, Math.max(0, Math.round(to))));
    },
    [n],
  );
  const togglePlay = useCallback(() => {
    setCursor((cur) => (cur >= n - 1 ? 0 : cur));
    setPlaying((p) => !p);
  }, [n]);

  // Pintasan keyboard: Spasi putar/jeda, ←/→ langkah (Shift = 10), Home/End.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, select, textarea, button, [role="dialog"]') || e.altKey || e.ctrlKey || e.metaKey) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPlaying(false);
        setCursor((cur) => Math.min(n - 1, cur + step));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPlaying(false);
        setCursor((cur) => Math.max(0, cur - step));
      } else if (e.key === 'Home') {
        e.preventDefault();
        seek(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        seek(n - 1);
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [n, seek, togglePlay]);

  const rows = useMemo(
    () =>
      a.intervals.map((iv) => ({
        i: iv.index,
        t: iv.timeMs,
        state: iv.state,
        rop: iv.rop,
        wob: iv.wob,
        rpm: iv.rpm,
        torque: iv.torque,
        pumpPressure: iv.pumpPressure,
        flowRate: iv.flowRate,
        depth: iv.depth,
      })),
    [a.intervals],
  );

  const cur = Math.min(cursor, Math.max(0, n - 1));
  const alertsSoFar = useMemo(() => a.alerts.filter((x) => x.index <= cur), [a.alerts, cur]);

  // Notifikasi singkat saat replay melewati peringatan baru.
  useEffect(() => {
    if (playing && alertsSoFar.length > seenAlerts.current) setToast(alertsSoFar[alertsSoFar.length - 1]);
    seenAlerts.current = alertsSoFar.length;
  }, [alertsSoFar, playing]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Live Monitoring" />
        <EmptyState />
      </div>
    );

  const snap = snapshotAt(a, cur);
  const winN = win === null ? null : Math.max(4, Math.round((win * 60) / a.intervalMin));
  const lo = winN === null ? 0 : Math.max(0, cur - winN);
  const domain: [number, number] = winN === null ? [0, n - 1] : [Math.max(0, cur - winN), Math.max(cur, winN)];
  const view = rows.slice(lo, cur + 1);
  const abnormal = rows.slice(0, cur + 1).filter((r) => r.state === 1 || r.state === 2).length;
  const maxDepthAll = Math.max(0, ...rows.map((r) => r.depth ?? 0));
  const holeDepth = Math.max(0, ...rows.slice(0, cur + 1).map((r) => r.depth ?? 0));
  const atEnd = cur >= n - 1;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Live Monitoring"
        desc="Putar ulang data historis seolah-olah berjalan langsung. KPI dan Indeks Risiko dihitung ulang hanya dari data sampai titik kursor."
      />

      <section className="panel z-30 space-y-3 p-3 shadow-lg shadow-black/10 md:sticky md:top-[var(--header-h)]" aria-label="Kontrol replay">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-s2/60 bg-s2/10 px-3 py-1 text-xs font-semibold">
            <Radio size={13} className={cx(playing && 'animate-pulse text-s3')} aria-hidden />
            Simulasi realtime dari data historis
          </span>
          <div className="flex gap-1" role="group" aria-label="Pemutaran">
            <IconBtn label="Ke awal (Home)" onClick={() => seek(0)}>
              <SkipBack size={16} />
            </IconBtn>
            <IconBtn label="Mundur satu interval (←)" onClick={() => seek(cur - 1)}>
              <ChevronLeft size={16} />
            </IconBtn>
            <button className="btn btn-primary min-w-[96px] !px-3" onClick={togglePlay} aria-label={playing ? 'Jeda (Spasi)' : 'Putar (Spasi)'}>
              {playing ? <Pause size={16} /> : <Play size={16} />}
              {playing ? 'Jeda' : atEnd ? 'Ulang' : 'Putar'}
            </button>
            <IconBtn label="Maju satu interval (→)" onClick={() => seek(cur + 1)}>
              <ChevronRight size={16} />
            </IconBtn>
            <IconBtn label="Ke akhir (End)" onClick={() => seek(n - 1)}>
              <SkipForward size={16} />
            </IconBtn>
          </div>
          <Segmented label="Kecepatan" options={SPEEDS.map((s) => ({ value: s, label: `${s}×` }))} value={speed} onChange={setSpeed} mono />
          <Segmented label="Jendela grafik" options={WINDOWS.map((w) => ({ value: w.hours, label: w.label }))} value={win} onChange={setWin} />
          <span className="num ml-auto font-mono text-xs text-muted">
            <span className="text-ink">{formatDateTime(a.intervals[cur].timeMs)}</span> · {cur + 1}/{n}
          </span>
        </div>
        <Scrubber intervals={a.intervals} cursor={cur} onSeek={(i) => seek(i)} alerts={a.alerts} />
        <p className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted md:flex">
          <Keyboard size={13} aria-hidden />
          <span>
            <Kbd>Spasi</Kbd> putar/jeda
          </span>
          <span>
            <Kbd>←</Kbd>
            <Kbd>→</Kbd> langkah (<Kbd>Shift</Kbd> ×10)
          </span>
          <span>
            <Kbd>Home</Kbd>
            <Kbd>End</Kbd>
          </span>
          <span className="hidden sm:inline">· 1× = satu interval ({a.intervalMin} menit data) per detik</span>
        </p>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Mini label="Status" tone={STATE_META[snap.state].color} value={<StateBadge s={snap.state} />} />
        <Mini
          label="Indeks Risiko"
          tone={RISK_META[snap.category as RiskCategory].color}
          value={
            <span className="flex flex-wrap items-center gap-2">
              {num(snap.ir, 1)} <RiskBadge c={snap.category as RiskCategory} />
            </span>
          }
        />
        <Mini label="Waktu ke NPT" value={ttn(snap.ttnMin)} />
        <Mini label="ROP" value={snap.rop === null ? '—' : `${num(snap.rop, 1)} m/jam`} />
        <Mini label="Durasi" value={duration(snap.durationMin)} />
        <Mini label="Kerugian NPT" value={usd(snap.lossUsd)} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card title="Parameter pengeboran (kursor tersinkron)" finding={`${abnormal} interval abnormal/NPT ditandai sampai titik ini`}>
          <div className="space-y-1">
            {SERIES.map((s) => (
              <div key={s.key}>
                <div className="flex items-center gap-1 text-xs font-medium text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden />
                  {s.label} ({s.unit}) {s.info && <InfoTip k={s.info} />}
                  <span className="num ml-auto font-mono text-sm text-ink">{num(view[view.length - 1]?.[s.key] ?? null, 1)}</span>
                </div>
                <div className="h-[92px]">
                  <ResponsiveContainer>
                    <LineChart data={view} syncId="live" syncMethod="value" margin={{ top: 6, right: 14, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
                      <XAxis
                        dataKey="i"
                        type="number"
                        domain={domain}
                        allowDataOverflow
                        {...axisProps(c)}
                        tickFormatter={(i: number) => (rows[i] ? formatShort(rows[i].t) : '')}
                        minTickGap={28}
                        hide={s.key !== 'depth'}
                        height={s.key === 'depth' ? 22 : 0}
                      />
                      <YAxis {...axisProps(c)} width={48} reversed={s.reversed} domain={['auto', 'auto']} tickFormatter={(v: number) => num(v, 0)} />
                      <Line
                        dataKey={s.key}
                        stroke={s.color}
                        strokeWidth={1.5}
                        connectNulls={false}
                        isAnimationActive={false}
                        dot={(p: { cx?: number; cy?: number; value?: number | null; payload?: { state: StateId; i: number }; key?: string }) => {
                          if (p.cx === undefined || p.cy === undefined || p.value === null || p.value === undefined) return <g key={p.key} />;
                          if (p.payload?.i === cur)
                            return (
                              <g key={p.key}>
                                <circle cx={p.cx} cy={p.cy} r={4} fill="none" stroke={s.color} strokeWidth={2} className="live-ping" />
                                <circle cx={p.cx} cy={p.cy} r={3.5} fill={s.color} stroke={c.bg} strokeWidth={1.5} />
                              </g>
                            );
                          const st = p.payload?.state;
                          if (st !== 1 && st !== 2) return <g key={p.key} />;
                          return <circle key={p.key} cx={p.cx} cy={p.cy} r={2.6} fill={STATE_META[st].color} stroke="none" />;
                        }}
                      />
                      <Tooltip
                        cursor={{ stroke: c.cursor, strokeOpacity: 0.4 }}
                        content={({ payload }) => {
                          const d = payload?.[0]?.payload as (typeof rows)[number] | undefined;
                          if (!d) return null;
                          return (
                            <TipBox
                              title={formatDateTime(d.t)}
                              rows={[
                                { label: s.label, value: `${num(d[s.key], 1)} ${s.unit}`, color: s.color },
                                { label: 'Status', value: STATE_META[d.state].code, color: STATE_META[d.state].color },
                              ]}
                            />
                          );
                        }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
          <LegendRow
            items={[
              { label: 'Titik S2 Abnormal', color: STATE_META[1].color, dot: true },
              { label: 'Titik S3 NPT', color: STATE_META[2].color, dot: true },
              { label: 'Titik terkini (berdenyut)', color: c.ink, dot: true },
            ]}
          />
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Posisi bit" finding={`Bit di ${num(snap.depth, 1)} m, lubang ${num(holeDepth, 1)} m`}>
            <BitPosition bit={snap.depth} hole={holeDepth} target={ws.well.targetDepth} maxAll={maxDepthAll} state={snap.state} />
          </Card>
          <Card title="Peringatan terbaru" finding={alertsSoFar.length ? `${alertsSoFar.length} terbit sampai titik ini` : 'Belum ada peringatan'}>
            {alertsSoFar.length === 0 ? (
              <p className="text-sm text-muted">Peringatan akan muncul di sini saat replay melewatinya.</p>
            ) : (
              <ol className="space-y-2" aria-live="polite">
                {alertsSoFar
                  .slice(-5)
                  .reverse()
                  .map((al) => (
                    <li key={al.id}>
                      <button
                        className="row-in flex w-full items-start gap-2 rounded-lg border border-line bg-surface2 p-2 text-left text-xs transition hover:border-accent2/60"
                        onClick={() => seek(al.index)}
                        title="Lompat ke titik ini"
                      >
                        <RiskBadge c={al.category} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium text-ink">
                            {STATE_META[al.prevState].code} → {STATE_META[al.state].code} · IR {num(al.ir, 1)}
                          </span>
                          <span className="num block font-mono text-muted">{formatDateTime(al.timeMs)}</span>
                        </span>
                      </button>
                    </li>
                  ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <Card title="Indeks Risiko sampai titik kursor" info="ir" finding={`${alertsSoFar.length} peringatan terbit sampai ${formatDateTime(a.intervals[cur].timeMs)}`}>
        <IrTrendChart points={a.irSeries.slice(lo, cur + 1)} alerts={alertsSoFar.filter((x) => x.index >= lo)} limits={ws.params.limits} height={220} animate={false} domain={domain} />
      </Card>

      {toast && (
        <div role="status" className="toast-in fixed bottom-20 left-1/2 z-50 w-[min(420px,calc(100vw-32px))] -translate-x-1/2">
          <div
            className="panel flex items-start gap-3 p-3"
            style={{ boxShadow: `inset 4px 0 0 ${RISK_META[toast.category].color}, 0 20px 40px rgb(0 0 0 / 0.35)` }}
          >
            <BellRing size={18} style={{ color: RISK_META[toast.category].color }} className="mt-0.5 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex flex-wrap items-center gap-2 font-semibold">
                Peringatan baru <RiskBadge c={toast.category} />
              </div>
              <div className="text-muted">
                {STATE_META[toast.prevState].code} → {STATE_META[toast.state].code}, IR {num(toast.ir, 1)}
                {toast.potential ? ` · potensi ${EVENT_LABEL[toast.potential].toLowerCase()}` : ''}
              </div>
            </div>
            <button className="btn btn-ghost !min-h-[32px] !px-1" onClick={() => setToast(null)} aria-label="Tutup notifikasi">
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button className="btn !px-3" onClick={onClick} aria-label={label} title={label}>
      {children}
    </button>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="mx-0.5 rounded border border-line bg-surface2 px-1.5 py-0.5 font-mono text-[11px] text-ink">{children}</kbd>;
}

function Segmented<T>({
  label,
  options,
  value,
  onChange,
  mono,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  mono?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-line bg-surface2 p-0.5">
      {options.map((o) => (
        <button
          key={o.label}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-[40px] rounded-md px-3 text-sm transition-colors',
            mono && 'font-mono',
            value === o.value ? 'bg-accent text-onaccent shadow' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Scrubber: pita status S1–S4 + penanda peringatan; klik/geser untuk berpindah waktu. */
function Scrubber({
  intervals,
  cursor,
  onSeek,
  alerts,
}: {
  intervals: Interval[];
  cursor: number;
  onSeek: (i: number) => void;
  alerts: Alert[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const n = intervals.length;
  const runs = useMemo(() => {
    const out: { state: StateId; start: number; len: number }[] = [];
    for (const iv of intervals) {
      const last = out[out.length - 1];
      if (last && last.state === iv.state) last.len++;
      else out.push({ state: iv.state, start: iv.index, len: 1 });
    }
    return out;
  }, [intervals]);
  const [hover, setHover] = useState<number | null>(null);
  const toIndex = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.min(n - 1, Math.max(0, Math.round(((clientX - r.left) / r.width) * (n - 1))));
  };
  const pct = (i: number) => `${(100 * i) / Math.max(1, n - 1)}%`;
  return (
    <div className="relative select-none">
      <div
        ref={ref}
        className="relative h-7 cursor-pointer touch-none overflow-hidden rounded-md"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          onSeek(toIndex(e.clientX));
        }}
        onPointerMove={(e) => {
          setHover(toIndex(e.clientX));
          if (e.buttons === 1) onSeek(toIndex(e.clientX));
        }}
        onPointerLeave={() => setHover(null)}
        aria-hidden
      >
        {runs.map((r, k) => (
          <div
            key={k}
            className="absolute inset-y-0 transition-opacity"
            style={{ left: pct(r.start), width: `${(100 * r.len) / n}%`, background: STATE_META[r.state].color, opacity: r.start > cursor ? 0.28 : 0.9 }}
          />
        ))}
        {alerts.map((al) => (
          <div key={al.id} className="absolute top-0 h-2 w-[2px] bg-white/90" style={{ left: pct(al.index) }} />
        ))}
        <div className="absolute inset-y-0 w-[3px] -translate-x-1/2 rounded bg-white shadow-[0_0_0_2px_rgba(11,20,38,0.6)]" style={{ left: pct(cursor) }} />
      </div>
      {hover !== null && intervals[hover] && (
        <div
          className="pointer-events-none absolute -top-7 z-10 -translate-x-1/2 whitespace-nowrap rounded border border-line bg-surface2 px-2 py-0.5 font-mono text-[11px]"
          style={{ left: `clamp(60px, ${pct(hover)}, calc(100% - 60px))` }}
        >
          {formatShort(intervals[hover].timeMs)} · {STATE_META[intervals[hover].state].code}
        </div>
      )}
      <label className="sr-only" htmlFor="replay-range">
        Posisi replay
      </label>
      <input
        id="replay-range"
        type="range"
        min={0}
        max={n - 1}
        value={cursor}
        onChange={(e) => onSeek(Number(e.target.value))}
        className="mt-1 block h-5 w-full"
      />
    </div>
  );
}

function Mini({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="panel min-w-0 p-3" style={tone ? { boxShadow: `inset 3px 0 0 ${tone}` } : undefined}>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 break-words font-mono text-base font-semibold">{value}</div>
    </div>
  );
}

function BitPosition({
  bit,
  hole,
  target,
  maxAll,
  state,
}: {
  bit: number | null;
  hole: number;
  target: number | null;
  maxAll: number;
  state: StateId;
}) {
  const c = useChartTheme();
  const scaleMax = Math.max(target ?? 0, maxAll, 1) * 1.05;
  const top = 24;
  const bottom = 400;
  const y = (d: number) => top + ((bottom - top) * d) / scaleMax;
  const holeY = y(hole);
  const bitY = bit === null ? null : y(bit);
  return (
    <div>
      <svg viewBox="0 0 260 430" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label={`Posisi bit ${bit ?? '-'} meter, lubang ${hole} meter`}>
        <line x1={20} x2={240} y1={top} y2={top} stroke={c.muted} strokeWidth={2} />
        <text x={22} y={top - 8} fill={c.muted} fontSize={11}>
          Permukaan · 0 m
        </text>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={36} x2={44} y1={y(scaleMax * f)} y2={y(scaleMax * f)} stroke={c.grid} />
            <text x={32} y={y(scaleMax * f) + 4} fill={c.muted} fontSize={10} textAnchor="end" fontFamily="IBM Plex Mono">
              {num(scaleMax * f, 0)}
            </text>
          </g>
        ))}
        <rect x={92} y={top} width={28} height={Math.max(0, holeY - top)} fill={c.grid} rx={3} />
        {bitY !== null && (
          <g>
            <line x1={106} x2={106} y1={top} y2={bitY} stroke="#F28C28" strokeWidth={4} />
            <circle cx={106} cy={bitY} r={7} fill={STATE_META[state].color} stroke={c.bg} strokeWidth={2} />
            <line x1={114} x2={150} y1={bitY} y2={bitY} stroke={c.muted} strokeDasharray="3 3" />
            <text x={154} y={bitY + 4} fill={c.ink} fontSize={12} fontFamily="IBM Plex Mono">
              Bit {num(bit, 0)} m
            </text>
          </g>
        )}
        <text x={154} y={holeY + 20} fill={c.muted} fontSize={11} fontFamily="IBM Plex Mono">
          Lubang {num(hole, 0)} m
        </text>
        {target !== null && (
          <g>
            <line x1={70} x2={240} y1={y(target)} y2={y(target)} stroke="#F5A524" strokeDasharray="6 4" />
            <polygon points={`64,${y(target)} 56,${y(target) - 5} 56,${y(target) + 5}`} fill="#F5A524" />
            <text x={154} y={y(target) - 6} fill="#F5A524" fontSize={11}>
              Target {num(target, 0)} m
            </text>
          </g>
        )}
      </svg>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
        <dt className="text-muted">Status</dt>
        <dd>
          <StateBadge s={state} />
        </dd>
        <dt className="text-muted">Sisa ke target</dt>
        <dd className="num font-mono">{target !== null ? `${num(Math.max(0, target - hole), 1)} m` : 'isi target di Data & Model'}</dd>
      </dl>
      <Explain className="mt-2 !text-xs">Skema vertikal sederhana dari kolom kedalaman_m; lintasan sumur tidak dimodelkan.</Explain>
    </div>
  );
}
