import type { Matrix } from './types';

export function identity(n: number): Matrix {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

export function cloneMatrix(m: Matrix): Matrix {
  return m.map((r) => r.slice());
}

/** Vektor baris × matriks */
export function vecMat(v: number[], m: Matrix): number[] {
  const n = m[0]?.length ?? 0;
  const out = new Array<number>(n).fill(0);
  for (let i = 0; i < v.length; i++) {
    const vi = v[i];
    if (vi === 0) continue;
    const row = m[i];
    for (let j = 0; j < n; j++) out[j] += vi * row[j];
  }
  return out;
}

export function matMul(a: Matrix, b: Matrix): Matrix {
  return a.map((row) => vecMat(row, b));
}

export function matPow(m: Matrix, k: number): Matrix {
  let result = identity(m.length);
  for (let i = 0; i < k; i++) result = matMul(result, m);
  return result;
}

/** Invers matriks (null jika singular), kolom demi kolom lewat solve(). */
export function invert(A: Matrix): Matrix | null {
  const n = A.length;
  const cols: number[][] = [];
  for (let j = 0; j < n; j++) {
    const e = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0));
    const x = solve(A, e);
    if (!x) return null;
    cols.push(x);
  }
  return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
}

/**
 * Menyelesaikan A·x = b dengan eliminasi Gauss + pivot parsial.
 * Mengembalikan null jika matriks singular (pivot ≈ 0).
 */
export function solve(A: Matrix, b: number[], eps = 1e-12): number[] | null {
  const n = A.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < eps) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}
