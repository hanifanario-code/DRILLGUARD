import { meanFirstPassage, riskWithinHorizon } from './markov';
import { applyMitigation } from './mitigation';
import { markovReward, nptRewardVector, type NptRates } from './reward';
import type { Matrix } from './types';

export interface ScenarioOutcome {
  P: Matrix;
  /** IR (0–100) dalam horizon H dari S1 dan S2 */
  irFromS1: number;
  irFromS2: number;
  /** MFPT (interval) dari S1 dan S2 */
  mfptS1: number;
  mfptS2: number;
  /** jumlah harapan interval S3 sepanjang rencana durasi (MRM) */
  nptIntervals: number;
  costUsd: number;
  dieselL: number;
  co2Kg: number;
}

/** Hitung satu skenario: matriks dimodifikasi (r, d) → IR, MFPT (Markov Chain) dan biaya/diesel/CO₂ (MRM). */
export function scenarioOutcome(
  P0: Matrix,
  r: number,
  d: number,
  H: number,
  steps: number,
  rates: NptRates,
  pi0: number[] = [1, 0, 0, 0],
): ScenarioOutcome {
  const P = applyMitigation(P0, r, d);
  const mf = meanFirstPassage(P).steps;
  const npt = markovReward(P, pi0, steps, nptRewardVector(1)).total;
  return {
    P,
    irFromS1: 100 * riskWithinHorizon(P, 0, H).risk,
    irFromS2: 100 * riskWithinHorizon(P, 1, H).risk,
    mfptS1: mf[0],
    mfptS2: mf[1],
    nptIntervals: npt,
    costUsd: npt * rates.costPerInterval,
    dieselL: npt * rates.dieselLPerInterval,
    co2Kg: npt * rates.co2KgPerInterval,
  };
}
