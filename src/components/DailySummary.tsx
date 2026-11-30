import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Minus } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { EVENT_LABEL } from '../engine/classify';
import { availableDays, dailySummary } from '../engine/daily';
import type { Analysis } from '../engine/pipeline';
import { formatClock } from '../engine/time';
import type { StateId } from '../engine/types';
import { co2, duration, liters, num, pct, usd } from '../lib/format';
import { RISK_META, STATE_META } from '../lib/meta';
import { Card, cx, Explain, RiskBadge, StateBadge } from './ui';

const DAY = 86400000;
const pad = (n: number) => String(n).padStart(2, '0');
const toInput = (ms: number) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const fromInput = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
};
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const longDate = (ms: number) => {
  const d = new Date(ms);
  return `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const shortDate = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
};
/** Tanggal hari ini menurut jam perangkat, sebagai waktu naif 00:00. */
const todayMs = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

export function DailySummaryCard({ a }: { a: Analysis }) {
  const days = useMemo(() => availableDays(a), [a]);
  const [day, setDay] = useState<number>(() => days[days.length - 1] ?? todayMs());
  const s = useMemo(() => dailySummary(a, day), [a, day]);
  const prev = useMemo(() => (days.includes(day - DAY) ? dailySummary(a, day - DAY) : null), [a, day, days]);
  const today = todayMs();
  const first = days[0];
  const last = days[days.length - 1];
  const idx = days.indexOf(day);
  const prevDay = idx > 0 ? days[idx - 1] : days.filter((d) => d < day).pop();
  const nextDay = idx >= 0 && idx < days.length - 1 ? days[idx + 1] : days.find((d) => d > day);
  const has = s.intervals > 0;
  const dominant = s.nptByType[0];

  const finding = !has
    ? `Tidak ada data operasi pada ${shortDate(day)}`
    : s.nptMinutes > 0
      ? `${shortDate(day)}: NPT ${duration(s.nptMinutes)} (${pct((100 * s.nptMinutes) / s.minutes, 0)} waktu), terbesar ${EVENT_LABEL[dominant.event].toLowerCase()}`
      : `${shortDate(day)}: tanpa NPT, ${pct((100 * s.stateMinutes[0]) / s.minutes, 0)} waktu produktif`;

  return (
    <Card id="db-harian" title="Ringkasan harian" finding={finding}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button className="btn !px-2" disabled={prevDay === undefined} onClick={() => prevDay !== undefined && setDay(prevDay)} aria-label="Hari data sebelumnya">
            <ChevronLeft size={16} />
          </button>
          <label className="relative">
            <span className="sr-only">Pilih tanggal</span>
            <input
              type="date"
              className="font-mono text-sm"
              value={toInput(day)}
              min={first !== undefined ? toInput(first) : undefined}
              max={last !== undefined ? toInput(Math.max(last, today)) : undefined}
              onChange={(e) => {
                const v = fromInput(e.target.value);
                if (Number.isFinite(v)) setDay(v);
              }}
            />
          </label>
          <button className="btn !px-2" disabled={nextDay === undefined} onClick={() => nextDay !== undefined && setDay(nextDay)} aria-label="Hari data berikutnya">
            <ChevronRight size={16} />
          </button>
        </div>
        <button className={cx('btn !px-3 text-sm', day === today && 'border-accent2 bg-accent/20')} onClick={() => setDay(today)}>
          <CalendarDays size={15} /> Hari ini
        </button>
        {last !== undefined && (
          <button className={cx('btn !px-3 text-sm', day === last && 'border-accent2 bg-accent/20')} onClick={() => setDay(last)}>
            Hari terakhir data
          </button>
        )}
        <span className="text-sm text-muted">{longDate(day)}</span>
      </div>

      {!has ? (
        <div className="mt-4 rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm">
          <p className="font-medium">Belum ada log operasi untuk {longDate(day)}.</p>
          {first !== undefined && last !== undefined && (
            <p className="mt-1 text-muted">
              Data yang tersedia: {shortDate(first)} – {shortDate(last)} ({days.length} hari).
            </p>
          )}
          {last !== undefined && (
            <button className="btn btn-primary mt-3" onClick={() => setDay(last)}>
              Lihat hari terakhir data
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div>
            <div className="flex h-4 w-full overflow-hidden rounded" role="img" aria-label="Porsi waktu per status pada hari ini">
              {s.stateMinutes.map((m, i) =>
                m > 0 ? (
                  <div
                    key={i}
                    title={`${STATE_META[i as StateId].code} ${STATE_META[i as StateId].name}: ${duration(m)}`}
                    style={{ width: `${(100 * m) / s.minutes}%`, background: STATE_META[i as StateId].color, transition: 'width 0.4s ease' }}
                  />
                ) : null,
              )}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {s.stateMinutes.map((m, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATE_META[i as StateId].color }} aria-hidden />
                  {STATE_META[i as StateId].code} {STATE_META[i as StateId].plain}:{' '}
                  <span className="num font-mono text-ink">{duration(m)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
            <Tile label="Waktu tercatat" value={duration(s.minutes)} sub={`${s.intervals} interval × ${a.intervalMin} menit`} />
            <Tile
              label="NPT"
              value={duration(s.nptMinutes)}
              sub={<Delta now={s.nptMinutes} before={prev?.nptMinutes} fmt={(v) => duration(Math.abs(v))} worseWhenUp />}
            />
            <Tile label="Estimasi kerugian" value={usd(s.lossUsd)} sub={`Diesel ${liters(s.dieselL)} · ${co2(s.co2Kg)}`} />
            <Tile
              label="IR tertinggi"
              value={
                s.irMax ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {num(s.irMax.ir, 1)} <RiskBadge c={s.irMax.category} />
                  </span>
                ) : (
                  '—'
                )
              }
              sub={s.irMax ? `pukul ${formatClock(s.irMax.timeMs)}` : undefined}
            />
            <Tile
              label="Peringatan terbit"
              value={String(s.alerts.length)}
              sub={
                s.alerts.length ? (
                  <span className="flex flex-wrap gap-1">
                    {s.alertsByCategory.map((n, k) =>
                      n ? (
                        <span key={k} className="rounded-full border px-1.5 text-[11px] text-ink" style={{ borderColor: `${RISK_META[k as 0].color}99` }}>
                          {RISK_META[k as 0].name} {n}
                        </span>
                      ) : null,
                    )}
                  </span>
                ) : (
                  'Tidak ada'
                )
              }
            />
            <Tile
              label="Kemajuan kedalaman"
              value={s.depthStart !== null && s.depthEnd !== null ? `${num(s.depthEnd - s.depthStart, 1)} m` : '—'}
              sub={
                s.depthStart !== null && s.depthEnd !== null
                  ? `${num(s.depthStart, 0)} → ${num(s.depthEnd, 0)} m · ROP rata-rata ${s.ropAvg === null ? '—' : `${num(s.ropAvg, 1)} m/jam`}`
                  : undefined
              }
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">NPT per jenis</h3>
              {s.nptByType.length === 0 ? (
                <p className="text-sm text-muted">Tidak ada NPT pada hari ini.</p>
              ) : (
                <ul className="space-y-2">
                  {s.nptByType.map((t) => (
                    <li key={t.event} className="text-sm">
                      <div className="flex justify-between gap-2">
                        <span>{EVENT_LABEL[t.event]}</span>
                        <span className="num font-mono">{duration(t.minutes)}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded bg-line">
                        <div className="h-full rounded bg-s3" style={{ width: `${(100 * t.minutes) / s.nptMinutes}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Peringatan hari ini</h3>
              {s.alerts.length === 0 ? (
                <p className="text-sm text-muted">Tidak ada peringatan yang terbit.</p>
              ) : (
                <ol className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {s.alerts.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-surface2 px-2 py-1.5 text-xs">
                      <span className="num font-mono text-muted">{formatClock(x.timeMs)}</span>
                      <RiskBadge c={x.category} />
                      <span className="flex items-center gap-1">
                        <StateBadge s={x.prevState} /> → <StateBadge s={x.state} />
                      </span>
                      <span className="num ml-auto font-mono">IR {num(x.ir, 1)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
          {s.irEnd && (
            <p className="text-sm text-muted">
              Akhir hari: status <StateBadge s={s.irEnd.state} />, IR {num(s.irEnd.ir, 1)} ({RISK_META[s.irEnd.category].name}).
            </p>
          )}
          <Explain>
            Rekap ini merangkum log yang sudah tercatat untuk satu hari kalender (00:00–24:00). Rekap ini pelengkap, bukan pengganti
            daily drilling report resmi operator.
          </Explain>
        </div>
      )}
    </Card>
  );
}

function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface2 p-3">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 break-words font-mono text-lg font-semibold">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

function Delta({
  now,
  before,
  fmt,
  worseWhenUp,
}: {
  now: number;
  before: number | undefined;
  fmt: (v: number) => string;
  worseWhenUp?: boolean;
}) {
  if (before === undefined) return <>Tidak ada data kemarin</>;
  const d = now - before;
  if (Math.abs(d) < 1e-9)
    return (
      <span className="inline-flex items-center gap-1">
        <Minus size={12} aria-hidden /> sama dengan kemarin
      </span>
    );
  const up = d > 0;
  const bad = worseWhenUp ? up : !up;
  return (
    <span className="inline-flex items-center gap-1" style={{ color: bad ? '#EF4444' : '#2FBF71' }}>
      {up ? <ArrowUpRight size={12} aria-hidden /> : <ArrowDownRight size={12} aria-hidden />}
      <span className="text-ink">
        {up ? 'naik' : 'turun'} {fmt(d)} dari kemarin
      </span>
    </span>
  );
}
