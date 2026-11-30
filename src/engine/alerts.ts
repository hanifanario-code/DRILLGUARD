import type { NptEvent, RiskCategory, StateId } from './types';

export interface IrPoint {
  index: number;
  timeMs: number;
  state: StateId;
  ir: number;
  category: RiskCategory;
  /** estimasi interval menuju NPT dari status saat ini (Infinity = tidak tercapai, 0 = sedang NPT) */
  ttnIntervals: number;
}

export interface Alert {
  id: string;
  wellId: string;
  index: number;
  timeMs: number;
  state: StateId;
  prevState: StateId;
  ir: number;
  prevIr: number;
  category: RiskCategory;
  prevCategory: RiskCategory;
  ttnIntervals: number;
  trigger: 'category' | 'rise';
  potential: NptEvent | null;
}

export interface AlertRules {
  /** kenaikan IR minimum (poin) saat status berpindah */
  risePoints: number;
}

/**
 * Peringatan terbit jika kategori risiko naik dibanding interval sebelumnya,
 * ATAU status berpindah dan IR naik ≥ risePoints.
 */
export function generateAlerts(
  points: IrPoint[],
  rules: AlertRules,
  wellId: string,
  potential: NptEvent | null,
): Alert[] {
  const out: Alert[] = [];
  for (let t = 1; t < points.length; t++) {
    const a = points[t - 1];
    const b = points[t];
    const catUp = b.category > a.category;
    const rise = b.state !== a.state && b.ir - a.ir >= rules.risePoints - 1e-9;
    if (!catUp && !rise) continue;
    out.push({
      id: `${wellId}:${b.index}`,
      wellId,
      index: b.index,
      timeMs: b.timeMs,
      state: b.state,
      prevState: a.state,
      ir: b.ir,
      prevIr: a.ir,
      category: b.category,
      prevCategory: a.category,
      ttnIntervals: b.ttnIntervals,
      trigger: catUp ? 'category' : 'rise',
      potential,
    });
  }
  return out;
}
