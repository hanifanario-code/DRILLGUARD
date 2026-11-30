import { vecMat } from './linalg';
import type { Matrix } from './types';
import { S3 } from './types';

export interface CostParams {
  /** tarif rig, US$/hari */
  rigRate: number;
  /** fraksi tarif yang tetap dibayar saat NPT (0–1) */
  nptPaidFraction: number;
  /** laju konsumsi diesel, m³/hari */
  dieselM3PerDay: number;
  /** faktor emisi, kg CO₂ per liter diesel */
  emissionFactor: number;
}

export interface NptRates {
  costPerInterval: number; // US$
  dieselLPerInterval: number; // L
  co2KgPerInterval: number; // kg
}

/**
 * Konsekuensi per interval di S3:
 * biaya = tarif rig/hari × (Δt/24) × %tarif dibayar; diesel = laju diesel × (Δt/24); CO₂ = diesel(L) × faktor emisi.
 */
export function nptRates(p: CostParams, intervalMin: number): NptRates {
  const dayFrac = intervalMin / 60 / 24;
  const dieselL = p.dieselM3PerDay * 1000 * dayFrac;
  return {
    costPerInterval: p.rigRate * dayFrac * p.nptPaidFraction,
    dieselLPerInterval: dieselL,
    co2KgPerInterval: dieselL * p.emissionFactor,
  };
}

/** Vektor imbalan r_i: hanya S3 yang menanggung konsekuensi. */
export function nptRewardVector(valuePerInterval: number): number[] {
  const r = [0, 0, 0, 0];
  r[S3] = valuePerInterval;
  return r;
}

/**
 * Markov Reward Model: E[R_t] = Σ_i π_t(i)·r_i, dijumlahkan untuk t = 0..steps−1
 * (π_0 = distribusi awal, π_{t+1} = π_t·P).
 */
export function markovReward(
  P: Matrix,
  pi0: number[],
  steps: number,
  rewards: number[],
): { perStep: number[]; total: number } {
  const perStep: number[] = [];
  let pi = pi0.slice();
  let total = 0;
  for (let t = 0; t < steps; t++) {
    const e = pi.reduce((acc, p, i) => acc + p * rewards[i], 0);
    perStep.push(e);
    total += e;
    pi = vecMat(pi, P);
  }
  return { perStep, total };
}
