import type { Alert } from './alerts';
import type { Analysis } from './pipeline';
import type { NptEvent, RiskCategory, StateId } from './types';
import { NPT_EVENTS, S1, S3 } from './types';

const DAY = 86400000;

/** Awal hari (00:00, waktu naif) dari sebuah waktu. */
export function dayStart(ms: number): number {
  return Math.floor(ms / DAY) * DAY;
}

/** Daftar hari (00:00) yang memiliki interval data, urut naik. */
export function availableDays(a: Analysis): number[] {
  const set = new Set<number>();
  for (const iv of a.intervals) set.add(dayStart(iv.timeMs));
  return [...set].sort((x, y) => x - y);
}

export interface DailySummary {
  dayMs: number;
  intervals: number;
  minutes: number;
  stateMinutes: number[];
  nptMinutes: number;
  nptByType: { event: NptEvent; minutes: number }[];
  lossUsd: number;
  dieselL: number;
  co2Kg: number;
  irMax: { ir: number; timeMs: number; category: RiskCategory } | null;
  irEnd: { ir: number; category: RiskCategory; state: StateId } | null;
  alerts: Alert[];
  alertsByCategory: number[];
  ropAvg: number | null;
  depthStart: number | null;
  depthEnd: number | null;
}

/**
 * Rekap satu hari kalender (00:00–24:00). Interval dihitung ke hari tempat interval dimulai.
 * Biaya/diesel/CO₂ = jumlah interval S3 × nilai per interval (sama dengan KPI Estimated Loss).
 */
export function dailySummary(a: Analysis, dayMs: number): DailySummary {
  const start = dayStart(dayMs);
  const end = start + DAY;
  const idx: number[] = [];
  a.intervals.forEach((iv, i) => {
    if (iv.timeMs >= start && iv.timeMs < end) idx.push(i);
  });

  const stateMinutes = [0, 0, 0, 0];
  const byType = new Map<NptEvent, number>();
  let ropSum = 0;
  let ropN = 0;
  let depthStart: number | null = null;
  let depthEnd: number | null = null;
  let irMax: DailySummary['irMax'] = null;

  for (const i of idx) {
    const iv = a.intervals[i];
    stateMinutes[iv.state] += a.intervalMin;
    if (iv.state === S3) {
      const ev: NptEvent = (NPT_EVENTS as string[]).includes(iv.event) ? (iv.event as NptEvent) : 'npt_other';
      byType.set(ev, (byType.get(ev) ?? 0) + a.intervalMin);
    }
    if (iv.state === S1 && iv.rop !== null) {
      ropSum += iv.rop;
      ropN++;
    }
    if (iv.depth !== null) {
      if (depthStart === null) depthStart = iv.depth;
      depthEnd = iv.depth;
    }
    const p = a.irSeries[i];
    if (p && (irMax === null || p.ir > irMax.ir)) irMax = { ir: p.ir, timeMs: p.timeMs, category: p.category };
  }

  const last = idx.length ? a.irSeries[idx[idx.length - 1]] : undefined;
  const alerts = a.alerts.filter((x) => x.timeMs >= start && x.timeMs < end);
  const alertsByCategory = [0, 0, 0, 0];
  for (const x of alerts) alertsByCategory[x.category]++;
  const nptIntervals = stateMinutes[S3] / a.intervalMin;

  return {
    dayMs: start,
    intervals: idx.length,
    minutes: idx.length * a.intervalMin,
    stateMinutes,
    nptMinutes: stateMinutes[S3],
    nptByType: [...byType.entries()].map(([event, minutes]) => ({ event, minutes })).sort((x, y) => y.minutes - x.minutes),
    lossUsd: nptIntervals * a.rates.costPerInterval,
    dieselL: nptIntervals * a.rates.dieselLPerInterval,
    co2Kg: nptIntervals * a.rates.co2KgPerInterval,
    irMax,
    irEnd: last ? { ir: last.ir, category: last.category, state: last.state } : null,
    alerts,
    alertsByCategory,
    ropAvg: ropN ? ropSum / ropN : null,
    depthStart,
    depthEnd,
  };
}
