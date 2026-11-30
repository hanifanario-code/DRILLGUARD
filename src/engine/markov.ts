import { cloneMatrix, identity, solve, vecMat } from './linalg';
import type { Matrix, RiskCategory, RiskLimits, StateId, TransitionModel } from './types';
import { S3 } from './types';

const N = 4;

export function emptyCounts(): Matrix {
  return Array.from({ length: N }, () => new Array<number>(N).fill(0));
}

/** n_ij: jumlah perpindahan dari status i ke status j pada urutan status berurutan. */
export function countTransitions(states: StateId[]): Matrix {
  const c = emptyCounts();
  for (let t = 1; t < states.length; t++) c[states[t - 1]][states[t]] += 1;
  return c;
}

/**
 * p_ij = n_ij / Σ_j n_ij (penyebut = total perpindahan dari status i).
 * Baris tanpa perpindahan keluar ditandai `insufficient` ("data belum cukup")
 * dan diisi self-loop (p_ii = 1) agar matriks tetap stokastik.
 */
export function transitionMatrix(counts: Matrix): TransitionModel {
  const rowTotals = counts.map((r) => r.reduce((a, b) => a + b, 0));
  const insufficient = rowTotals.map((t) => t === 0);
  const P = counts.map((row, i) =>
    rowTotals[i] === 0 ? row.map((_, j) => (i === j ? 1 : 0)) : row.map((n) => n / rowTotals[i]),
  );
  return { counts: counts.map((r) => r.slice()), P, insufficient, rowTotals };
}

export function oneHot(state: StateId): number[] {
  const v = new Array<number>(N).fill(0);
  v[state] = 1;
  return v;
}

/** π(k) = π₀ · Pᵏ */
export function forecast(P: Matrix, pi0: number[], k: number): number[] {
  let pi = pi0.slice();
  for (let i = 0; i < k; i++) pi = vecMat(pi, P);
  return pi;
}

/** Deret π(0..k) */
export function forecastSeries(P: Matrix, pi0: number[], k: number): number[][] {
  const out = [pi0.slice()];
  let pi = pi0.slice();
  for (let i = 0; i < k; i++) {
    pi = vecMat(pi, P);
    out.push(pi);
  }
  return out;
}

/** Matriks dengan baris S3 dibuat absorbing (p_33 = 1). */
export function absorbingNpt(P: Matrix): Matrix {
  const A = cloneMatrix(P);
  A[S3] = [0, 0, 0, 0];
  A[S3][S3] = 1;
  return A;
}

/**
 * P(NPT terjadi setidaknya sekali dalam H interval), dihitung dengan S3 absorbing.
 * `curve[k]` = P(NPT ≤ k) untuk k = 0..H.
 */
export function riskWithinHorizon(
  P: Matrix,
  start: StateId | number[],
  H: number,
): { risk: number; curve: number[] } {
  const A = absorbingNpt(P);
  let pi = Array.isArray(start) ? start.slice() : oneHot(start);
  const curve = [pi[S3]];
  for (let k = 0; k < H; k++) {
    pi = vecMat(pi, A);
    curve.push(pi[S3]);
  }
  return { risk: curve[curve.length - 1], curve };
}

/** Indeks Risiko = 100 × P(NPT ≤ H) */
export function riskIndex(P: Matrix, start: StateId, H: number): number {
  return 100 * riskWithinHorizon(P, start, H).risk;
}

export interface MfptResult {
  /** jumlah interval menuju S3 pertama untuk status 0..3 (S3 = 0). Infinity = NPT tidak tercapai. */
  steps: number[];
}

/**
 * Mean first passage time menuju S3: t = (I − Q)⁻¹·1,
 * Q = P tanpa baris/kolom S3. Status yang tidak pasti mencapai S3 → Infinity.
 * Matriks singular atau hasil negatif → Infinity.
 */
export function meanFirstPassage(P: Matrix): MfptResult {
  const others = [0, 1, 3];
  // Status "buruk" = tidak dapat mencapai S3, atau dapat berpindah ke status buruk
  // (peluang mencapai S3 < 1 sehingga waktu harapan tak hingga).
  const canReach = new Set<number>([S3]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const i of others) {
      if (canReach.has(i)) continue;
      if (P[i].some((p, j) => p > 0 && canReach.has(j))) {
        canReach.add(i);
        changed = true;
      }
    }
  }
  const bad = new Set<number>(others.filter((i) => !canReach.has(i)));
  changed = true;
  while (changed) {
    changed = false;
    for (const i of others) {
      if (bad.has(i)) continue;
      if (P[i].some((p, j) => p > 0 && bad.has(j))) {
        bad.add(i);
        changed = true;
      }
    }
  }
  const good = others.filter((i) => !bad.has(i));
  const steps = [Infinity, Infinity, 0, Infinity];
  if (good.length > 0) {
    const I = identity(good.length);
    const A = good.map((i, r) => good.map((j, c) => I[r][c] - P[i][j]));
    const x = solve(A, good.map(() => 1));
    if (x) {
      good.forEach((i, r) => {
        const v = x[r];
        steps[i] = Number.isFinite(v) && v >= 0 ? v : Infinity;
      });
    }
  }
  return { steps };
}

export function riskCategory(ir: number, limits: RiskLimits): RiskCategory {
  if (ir >= limits.critical) return 3;
  if (ir >= limits.high) return 2;
  if (ir >= limits.medium) return 1;
  return 0;
}
