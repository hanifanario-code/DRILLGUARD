import { parseLocal } from './time';
import type { Baseline, ClassifiedRow, Interval, LogRow, StateId, Thresholds } from './types';
import { NPT_EVENTS } from './types';

export const DEFAULT_THRESHOLDS: Thresholds = {
  ropDrop: 0.3,
  torqueRise: 0.2,
  pumpChange: 0.15,
  flowChange: 0.15,
};

export const BASELINE_WINDOW = 8;

export const EVENT_LABEL: Record<string, string> = {
  stuck_pipe: 'Stuck pipe',
  lost_circulation: 'Lost circulation',
  equipment_failure: 'Kegagalan peralatan',
  npt_other: 'NPT lainnya',
  recovery: 'Pemulihan',
  '': '—',
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function baselineFrom(rows: LogRow[]): Baseline | null {
  if (rows.length === 0) return null;
  const pick = (k: keyof Baseline) =>
    median(rows.map((r) => r[k]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)));
  return { rop: pick('rop'), torque: pick('torque'), pumpPressure: pick('pumpPressure'), flowRate: pick('flowRate') };
}

const fmt = (v: number, d = 1) => v.toLocaleString('id-ID', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const pct = (v: number) => `${fmt(Math.abs(v) * 100, 0)}%`;

/** Cek penyimpangan parameter terhadap baseline. Kolom kosong / baseline kosong diabaikan. */
export function deviations(row: LogRow, base: Baseline, th: Thresholds): string[] {
  const out: string[] = [];
  const rel = (v: number | null, b: number | null) =>
    v === null || b === null || !Number.isFinite(v) || b === 0 ? null : (v - b) / Math.abs(b);
  const rop = rel(row.rop, base.rop);
  if (rop !== null && -rop >= th.ropDrop - 1e-12)
    out.push(`ROP turun ${pct(rop)} dari baseline ${fmt(base.rop!)} m/jam (ambang ${pct(th.ropDrop)})`);
  const tq = rel(row.torque, base.torque);
  if (tq !== null && tq >= th.torqueRise - 1e-12)
    out.push(`Torsi naik ${pct(tq)} dari baseline ${fmt(base.torque!)} kft·lbf (ambang ${pct(th.torqueRise)})`);
  const pp = rel(row.pumpPressure, base.pumpPressure);
  if (pp !== null && Math.abs(pp) >= th.pumpChange - 1e-12)
    out.push(
      `Tekanan pompa ${pp > 0 ? 'naik' : 'turun'} ${pct(pp)} dari baseline ${fmt(base.pumpPressure!, 0)} psi (ambang ${pct(th.pumpChange)})`,
    );
  const fl = rel(row.flowRate, base.flowRate);
  if (fl !== null && Math.abs(fl) >= th.flowChange - 1e-12)
    out.push(
      `Laju alir ${fl > 0 ? 'naik' : 'turun'} ${pct(fl)} dari baseline ${fmt(base.flowRate!, 0)} gpm (ambang ${pct(th.flowChange)})`,
    );
  return out;
}

/**
 * Klasifikasi otomatis per baris log (urut waktu mulai), prioritas:
 * 1 status manual → 2 kejadian NPT → S3 → 3 kejadian pemulihan → S4 →
 * 4 penyimpangan parameter vs baseline (median 8 baris S1 terakhir) → S2 → 5 selain itu → S1.
 */
export function classify(rows: LogRow[], th: Thresholds = DEFAULT_THRESHOLDS): ClassifiedRow[] {
  const withMs = rows.map((r, i) => ({ r, i, s: parseLocal(r.start) }));
  withMs.sort((a, b) => (Number.isFinite(a.s) ? a.s : Infinity) - (Number.isFinite(b.s) ? b.s : Infinity) || a.i - b.i);
  const sorted = withMs.map((x) => x.r);
  const s1History: LogRow[] = [];
  const out: ClassifiedRow[] = [];

  sorted.forEach((row, idx) => {
    const startMs = parseLocal(row.start);
    let endMs = parseLocal(row.end);
    if (!Number.isFinite(endMs) && idx + 1 < sorted.length) endMs = parseLocal(sorted[idx + 1].start);
    const valid = Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs;
    const durationMin = valid ? (endMs - startMs) / 60000 : 0;

    let state: StateId;
    let rule: ClassifiedRow['rule'];
    let reasons: string[];
    let baseline: Baseline | null = null;

    if (row.manualState !== null && row.manualState !== undefined) {
      state = row.manualState;
      rule = 'manual';
      reasons = [`Status diisi manual: S${row.manualState + 1}`];
    } else if ((NPT_EVENTS as string[]).includes(row.event)) {
      state = 2;
      rule = 'event_npt';
      reasons = [`Kejadian tercatat: ${EVENT_LABEL[row.event]}`];
    } else if (row.event === 'recovery') {
      state = 3;
      rule = 'event_recovery';
      reasons = ['Kejadian tercatat: pemulihan'];
    } else {
      baseline = baselineFrom(s1History.slice(-BASELINE_WINDOW));
      const dev = baseline ? deviations(row, baseline, th) : [];
      if (dev.length > 0) {
        state = 1;
        rule = 'deviation';
        reasons = dev;
      } else {
        state = 0;
        rule = 'normal';
        reasons = [
          baseline
            ? 'Parameter dalam batas baseline; baris ini menjadi baseline'
            : 'Belum ada baseline; baris ini menjadi baseline awal',
        ];
      }
    }
    if (!valid) reasons = ['Waktu mulai/selesai tidak valid — baris diabaikan dalam perhitungan', ...reasons];
    if (state === 0 && valid) s1History.push(row);

    out.push({ ...row, state, rule, reasons, baseline, startMs, endMs, durationMin, nIntervals: 0, valid });
  });
  return out;
}

/**
 * Memecah setiap baris blok aktivitas menjadi interval tetap:
 * jumlah = round(durasi / interval), minimal 1. Baris tidak valid dilewati.
 */
export function expandToIntervals(
  rows: ClassifiedRow[],
  intervalMin: number,
): { intervals: Interval[]; rows: ClassifiedRow[] } {
  const intervals: Interval[] = [];
  const outRows = rows.map((r, rowIndex) => {
    if (!r.valid) return { ...r, nIntervals: 0 };
    const n = Math.max(1, Math.round(r.durationMin / intervalMin));
    for (let k = 0; k < n; k++) {
      intervals.push({
        index: intervals.length,
        rowIndex,
        timeMs: r.startMs + k * intervalMin * 60000,
        state: r.state,
        event: r.event,
        depth: r.depth,
        rop: r.rop,
        wob: r.wob,
        rpm: r.rpm,
        torque: r.torque,
        pumpPressure: r.pumpPressure,
        flowRate: r.flowRate,
      });
    }
    return { ...r, nIntervals: n };
  });
  return { intervals, rows: outRows };
}
