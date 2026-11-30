import { cloneMatrix } from './linalg';
import type { Matrix } from './types';
import { S1, S2, S3, S4 } from './types';

/**
 * Skenario mitigasi (asumsi, bukan hasil ukur):
 * - p₂₃ diturunkan sebesar fraksi r; peluang yang dikurangi dipindah ke S2→S1.
 * - Durasi NPT dipersingkat fraksi d: lama tinggal s = 1/(1−p₃₃) → s' = s(1−d),
 *   p₃₃' = 1 − 1/s' (minimal 0); sisa peluang dipindah ke S3→S4.
 */
export function applyMitigation(P: Matrix, r: number, d: number): Matrix {
  const M = cloneMatrix(P);
  const rr = Math.min(Math.max(r, 0), 1);
  const dd = Math.min(Math.max(d, 0), 1);

  const p23 = M[S2][S3];
  const newP23 = p23 * (1 - rr);
  M[S2][S3] = newP23;
  M[S2][S1] += p23 - newP23;

  const p33 = M[S3][S3];
  if (p33 < 1 && dd > 0) {
    const s = 1 / (1 - p33);
    const s2 = s * (1 - dd);
    const newP33 = s2 <= 1 ? 0 : 1 - 1 / s2;
    M[S3][S3] = newP33;
    M[S3][S4] += p33 - newP33;
  }
  return M;
}
