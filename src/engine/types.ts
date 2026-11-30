/** Indeks status: 0 = S1 Normal Drilling, 1 = S2 Abnormal, 2 = S3 NPT, 3 = S4 Recovery */
export type StateId = 0 | 1 | 2 | 3;
export const S1: StateId = 0;
export const S2: StateId = 1;
export const S3: StateId = 2;
export const S4: StateId = 3;
export const STATES: StateId[] = [0, 1, 2, 3];

export type Matrix = number[][];

export type NptEvent = 'stuck_pipe' | 'lost_circulation' | 'equipment_failure' | 'npt_other';
export type EventType = NptEvent | 'recovery' | '';
export const NPT_EVENTS: NptEvent[] = ['stuck_pipe', 'lost_circulation', 'equipment_failure', 'npt_other'];

export type RiskCategory = 0 | 1 | 2 | 3; // Low, Medium, High, Critical

/** Satu baris blok aktivitas DDR / drilling log. Angka null = kolom kosong. */
export interface LogRow {
  id: string;
  wellId: string;
  /** Waktu lokal "YYYY-MM-DDTHH:mm" */
  start: string;
  end: string;
  activity: string;
  depth: number | null;
  rop: number | null;
  wob: number | null;
  rpm: number | null;
  torque: number | null;
  pumpPressure: number | null;
  flowRate: number | null;
  event: EventType;
  manualState: StateId | null;
}

export interface Thresholds {
  /** fraksi, mis. 0.30 = turun ≥30% */
  ropDrop: number;
  torqueRise: number;
  pumpChange: number;
  flowChange: number;
}

export interface Baseline {
  rop: number | null;
  torque: number | null;
  pumpPressure: number | null;
  flowRate: number | null;
}

export type ClassRule = 'manual' | 'event_npt' | 'event_recovery' | 'deviation' | 'normal';

export interface ClassifiedRow extends LogRow {
  state: StateId;
  rule: ClassRule;
  reasons: string[];
  baseline: Baseline | null;
  startMs: number;
  endMs: number;
  durationMin: number;
  nIntervals: number;
  valid: boolean;
}

export interface Interval {
  index: number;
  rowIndex: number;
  timeMs: number;
  state: StateId;
  event: EventType;
  depth: number | null;
  rop: number | null;
  wob: number | null;
  rpm: number | null;
  torque: number | null;
  pumpPressure: number | null;
  flowRate: number | null;
}

export interface TransitionModel {
  counts: Matrix;
  P: Matrix;
  /** true jika baris i tidak punya perpindahan keluar sama sekali ("data belum cukup") */
  insufficient: boolean[];
  rowTotals: number[];
}

export interface RiskLimits {
  /** batas bawah Medium, High, Critical (skala 0–100) */
  medium: number;
  high: number;
  critical: number;
}
