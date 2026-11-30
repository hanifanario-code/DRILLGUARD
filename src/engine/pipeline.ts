import { generateAlerts, type Alert, type IrPoint } from './alerts';
import { classify, expandToIntervals } from './classify';
import {
  countTransitions,
  emptyCounts,
  meanFirstPassage,
  riskCategory,
  riskWithinHorizon,
  transitionMatrix,
} from './markov';
import { horizonSteps, type ModelParams } from './params';
import { dominantPattern, type DominantPattern } from './recommend';
import { nptRates, type NptRates } from './reward';
import type { ClassifiedRow, Interval, LogRow, NptEvent, RiskLimits, StateId, TransitionModel } from './types';
import { NPT_EVENTS, S3 } from './types';
import { validateChronological, type ValidationResult } from './validation';

export interface Analysis {
  hasData: boolean;
  classified: ClassifiedRow[];
  intervals: Interval[];
  states: StateId[];
  H: number;
  intervalMin: number;
  model: TransitionModel;
  mfptSteps: number[];
  irSeries: IrPoint[];
  alerts: Alert[];
  dominant: DominantPattern;
  rates: NptRates;
  validation: ValidationResult;
  invalidRows: number;
}

/**
 * IR per interval dengan matriks expanding-window: pada interval t, P dibentuk dari
 * perpindahan 0..t saja (tanpa melihat masa depan). Ini juga dipakai mode replay.
 */
export function computeIrSeries(
  intervals: Interval[],
  H: number,
  limits: RiskLimits,
): IrPoint[] {
  const counts = emptyCounts();
  const out: IrPoint[] = [];
  for (let t = 0; t < intervals.length; t++) {
    if (t > 0) counts[intervals[t - 1].state][intervals[t].state] += 1;
    const s = intervals[t].state;
    const P = transitionMatrix(counts).P;
    const ir = 100 * riskWithinHorizon(P, s, H).risk;
    const ttn = s === S3 ? 0 : meanFirstPassage(P).steps[s];
    out.push({ index: t, timeMs: intervals[t].timeMs, state: s, ir, category: riskCategory(ir, limits), ttnIntervals: ttn });
  }
  return out;
}

export function analyze(rows: LogRow[], params: ModelParams, wellId: string): Analysis {
  const H = horizonSteps(params);
  const classifiedRaw = classify(rows, params.thresholds);
  const { intervals, rows: classified } = expandToIntervals(classifiedRaw, params.intervalMin);
  const states = intervals.map((i) => i.state);
  const model = transitionMatrix(countTransitions(states));
  const irSeries = computeIrSeries(intervals, H, params.limits);
  const dominant = dominantPattern(intervals);
  const alerts = generateAlerts(irSeries, { risePoints: params.alertRisePoints }, wellId, dominant.event);
  return {
    hasData: intervals.length > 0,
    classified,
    intervals,
    states,
    H,
    intervalMin: params.intervalMin,
    model,
    mfptSteps: meanFirstPassage(model.P).steps,
    irSeries,
    alerts,
    dominant,
    rates: nptRates(
      {
        rigRate: params.rigRate,
        nptPaidFraction: params.nptPaidPct / 100,
        dieselM3PerDay: params.dieselM3PerDay,
        emissionFactor: params.emissionFactor,
      },
      params.intervalMin,
    ),
    validation: validateChronological(states, params.intervalMin, H, params.limits),
    invalidRows: classified.filter((r) => !r.valid).length,
  };
}

export interface Snapshot {
  cursor: number;
  state: StateId;
  ir: number;
  category: number;
  ttnMin: number;
  rop: number | null;
  depth: number | null;
  durationMin: number;
  nptIntervals: number;
  lossUsd: number;
  dieselL: number;
  co2Kg: number;
  model: TransitionModel;
  stateMinutes: number[];
}

/** Ringkasan kondisi sampai interval `cursor` (inklusif). Matriks dibentuk ulang dari data s.d. cursor. */
export function snapshotAt(a: Analysis, cursor: number): Snapshot {
  const c = Math.min(Math.max(cursor, 0), a.intervals.length - 1);
  const states = a.states.slice(0, c + 1);
  const model = transitionMatrix(countTransitions(states));
  const p = a.irSeries[c];
  let rop: number | null = null;
  let depth: number | null = null;
  for (let i = c; i >= 0 && (rop === null || depth === null); i--) {
    if (rop === null && a.intervals[i].rop !== null) rop = a.intervals[i].rop;
    if (depth === null && a.intervals[i].depth !== null) depth = a.intervals[i].depth;
  }
  const stateMinutes = [0, 0, 0, 0];
  for (const s of states) stateMinutes[s] += a.intervalMin;
  const nptIntervals = stateMinutes[S3] / a.intervalMin;
  return {
    cursor: c,
    state: p.state,
    ir: p.ir,
    category: p.category,
    ttnMin: p.ttnIntervals * a.intervalMin,
    rop,
    depth,
    durationMin: states.length * a.intervalMin,
    nptIntervals,
    lossUsd: nptIntervals * a.rates.costPerInterval,
    dieselL: nptIntervals * a.rates.dieselLPerInterval,
    co2Kg: nptIntervals * a.rates.co2KgPerInterval,
    model,
    stateMinutes,
  };
}

/** Durasi NPT per jenis kejadian (menit), diurutkan menurun — untuk diagram Pareto. */
export function nptByType(a: Analysis, cursor?: number): { event: NptEvent; minutes: number; episodes: number }[] {
  const end = cursor === undefined ? a.intervals.length : cursor + 1;
  const acc = new Map<NptEvent, { minutes: number; episodes: number }>();
  for (const e of NPT_EVENTS) acc.set(e, { minutes: 0, episodes: 0 });
  for (let t = 0; t < end; t++) {
    const iv = a.intervals[t];
    if (iv.state !== S3) continue;
    const ev: NptEvent = (NPT_EVENTS as string[]).includes(iv.event) ? (iv.event as NptEvent) : 'npt_other';
    const r = acc.get(ev)!;
    r.minutes += a.intervalMin;
    if (t === 0 || a.intervals[t - 1].state !== S3) r.episodes++;
  }
  return [...acc.entries()]
    .map(([event, v]) => ({ event, ...v }))
    .filter((x) => x.minutes > 0)
    .sort((x, y) => y.minutes - x.minutes);
}
