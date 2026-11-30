import { countTransitions, meanFirstPassage, riskCategory, riskWithinHorizon, transitionMatrix } from './markov';
import type { RiskCategory, RiskLimits, StateId, TransitionModel } from './types';
import { S3 } from './types';

export const MIN_INTERVALS = 40;

export interface ValidationPoint {
  index: number;
  state: StateId;
  /** probabilitas prediksi P(NPT ≤ H), 0–1 */
  prob: number;
  ir: number;
  category: RiskCategory;
  warn: boolean;
  actual: boolean;
  predTtnMin: number;
  actualTtnMin: number | null;
}

export interface Confusion {
  tp: number;
  fp: number;
  fn: number;
  tn: number;
}

export interface ValidationResult {
  ok: boolean;
  message: string | null;
  nTotal: number;
  nTrain: number;
  nTest: number;
  model: TransitionModel | null;
  points: ValidationPoint[];
  confusion: Confusion;
  accuracy: number | null;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  brier: number | null;
  maeMin: number | null;
  maeCount: number;
  perCategory: { category: RiskCategory; n: number; npt: number; pct: number | null }[];
  reliability: { label: string; meanPred: number; observed: number; n: number }[];
}

const empty = (nTotal: number, message: string): ValidationResult => ({
  ok: false,
  message,
  nTotal,
  nTrain: 0,
  nTest: 0,
  model: null,
  points: [],
  confusion: { tp: 0, fp: 0, fn: 0, tn: 0 },
  accuracy: null,
  precision: null,
  recall: null,
  f1: null,
  brier: null,
  maeMin: null,
  maeCount: 0,
  perCategory: [],
  reliability: [],
});

export function confusionMetrics(c: Confusion) {
  const precision = c.tp + c.fp > 0 ? c.tp / (c.tp + c.fp) : null;
  const recall = c.tp + c.fn > 0 ? c.tp / (c.tp + c.fn) : null;
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : null;
  const total = c.tp + c.fp + c.fn + c.tn;
  const accuracy = total > 0 ? (c.tp + c.tn) / total : null;
  return { accuracy, precision, recall, f1 };
}

/**
 * Validasi kronologis (paper 2.6): 80% awal = data latih (matriks hanya dari sini), 20% akhir = data uji.
 * Titik uji t: status saat ini s_t (bukan S3) dan horizon penuh t+H masih di dalam data.
 * Peringatan = IR ≥ batas Medium; aktual = S3 muncul di t+1..t+H.
 */
export function validateChronological(
  states: StateId[],
  intervalMin: number,
  H: number,
  limits: RiskLimits,
): ValidationResult {
  const n = states.length;
  if (n < MIN_INTERVALS)
    return empty(
      n,
      `Data baru ${n} interval. Validasi membutuhkan minimal ${MIN_INTERVALS} interval agar hasilnya bermakna.`,
    );
  const nTrain = Math.floor(n * 0.8);
  const nTest = n - nTrain;
  const model = transitionMatrix(countTransitions(states.slice(0, nTrain)));
  const mfpt = meanFirstPassage(model.P).steps;
  const riskBy = [0, 1, 2, 3].map((s) => riskWithinHorizon(model.P, s as StateId, H).risk);

  const points: ValidationPoint[] = [];
  for (let t = nTrain; t + H <= n - 1; t++) {
    const s = states[t];
    if (s === S3) continue;
    let actual = false;
    for (let k = 1; k <= H; k++) if (states[t + k] === S3) actual = true;
    let firstNpt: number | null = null;
    for (let j = t + 1; j < n; j++)
      if (states[j] === S3) {
        firstNpt = j;
        break;
      }
    const prob = riskBy[s];
    const ir = prob * 100;
    points.push({
      index: t,
      state: s,
      prob,
      ir,
      category: riskCategory(ir, limits),
      warn: ir >= limits.medium,
      actual,
      predTtnMin: mfpt[s] * intervalMin,
      actualTtnMin: firstNpt === null ? null : (firstNpt - t) * intervalMin,
    });
  }
  if (points.length === 0)
    return {
      ...empty(n, 'Data uji terlalu pendek terhadap horizon H, sehingga tidak ada titik yang dapat dievaluasi.'),
      nTrain,
      nTest,
      model,
    };

  const confusion: Confusion = { tp: 0, fp: 0, fn: 0, tn: 0 };
  let brierSum = 0;
  let maeSum = 0;
  let maeCount = 0;
  for (const p of points) {
    if (p.warn && p.actual) confusion.tp++;
    else if (p.warn && !p.actual) confusion.fp++;
    else if (!p.warn && p.actual) confusion.fn++;
    else confusion.tn++;
    brierSum += (p.prob - (p.actual ? 1 : 0)) ** 2;
    if (p.actualTtnMin !== null && Number.isFinite(p.predTtnMin)) {
      maeSum += Math.abs(p.predTtnMin - p.actualTtnMin);
      maeCount++;
    }
  }
  const { accuracy, precision, recall, f1 } = confusionMetrics(confusion);

  const perCategory = ([0, 1, 2, 3] as RiskCategory[]).map((category) => {
    const sel = points.filter((p) => p.category === category);
    const npt = sel.filter((p) => p.actual).length;
    return { category, n: sel.length, npt, pct: sel.length ? (100 * npt) / sel.length : null };
  });

  const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.0001];
  const reliability = bins.slice(0, -1).flatMap((lo, i) => {
    const hi = bins[i + 1];
    const sel = points.filter((p) => p.prob >= lo && p.prob < hi);
    if (sel.length === 0) return [];
    return [
      {
        label: `${Math.round(lo * 100)}–${Math.round(Math.min(hi, 1) * 100)}%`,
        meanPred: sel.reduce((a, p) => a + p.prob, 0) / sel.length,
        observed: sel.filter((p) => p.actual).length / sel.length,
        n: sel.length,
      },
    ];
  });

  return {
    ok: true,
    message: null,
    nTotal: n,
    nTrain,
    nTest,
    model,
    points,
    confusion,
    accuracy,
    precision,
    recall,
    f1,
    brier: brierSum / points.length,
    maeMin: maeCount ? maeSum / maeCount : null,
    maeCount,
    perCategory,
    reliability,
  };
}

export interface ThresholdSuggestion {
  limits: RiskLimits | null;
  /** saran batas Medium walau High/Critical belum dapat dipisahkan */
  medium: number | null;
  note: string;
  curve: { threshold: number; precision: number | null; recall: number | null; f1: number | null }[];
}

function fBeta(points: ValidationPoint[], tau: number, beta: number) {
  const c: Confusion = { tp: 0, fp: 0, fn: 0, tn: 0 };
  for (const p of points) {
    const w = p.ir >= tau;
    if (w && p.actual) c.tp++;
    else if (w) c.fp++;
    else if (p.actual) c.fn++;
    else c.tn++;
  }
  const m = confusionMetrics(c);
  const b2 = beta * beta;
  const f =
    m.precision !== null && m.recall !== null && m.precision + m.recall > 0
      ? ((1 + b2) * m.precision * m.recall) / (b2 * m.precision + m.recall)
      : 0;
  return { ...m, f };
}

/**
 * Saran batas kategori dari titik validasi:
 * Medium = ambang dengan F2 tertinggi (recall diutamakan), High = F1 tertinggi di atas Medium,
 * Critical = F0,5 tertinggi di atas High (presisi diutamakan). Kandidat ambang 1–99.
 */
export function suggestThresholds(points: ValidationPoint[]): ThresholdSuggestion {
  const curve = Array.from({ length: 99 }, (_, i) => {
    const threshold = i + 1;
    const m = fBeta(points, threshold, 1);
    return { threshold, precision: m.precision, recall: m.recall, f1: m.f1 };
  });
  if (points.length === 0) return { limits: null, medium: null, note: 'Belum ada titik validasi.', curve };
  if (!points.some((p) => p.actual))
    return { limits: null, medium: null, note: 'Data uji tidak memuat kejadian NPT, sehingga batas tidak dapat dikalibrasi.', curve };

  // Kandidat = nilai IR berbeda yang muncul (dibulatkan ke bawah) → tiap kandidat memberi partisi berbeda.
  const candidates = [...new Set(points.map((p) => Math.min(99, Math.max(1, Math.floor(p.ir)))))].sort(
    (a, b) => a - b,
  );
  const best = (beta: number, from: number) => {
    let bestT: number | null = null;
    let bestF = 0;
    for (const t of candidates) {
      if (t < from) continue;
      const f = fBeta(points, t, beta).f;
      if (f > bestF + 1e-12) {
        bestF = f;
        bestT = t;
      }
    }
    return bestT;
  };
  const medium = best(2, 1);
  if (medium === null) return { limits: null, medium: null, note: 'Tidak ada ambang yang menangkap kejadian NPT.', curve };
  const high = best(1, medium + 1);
  const critical = high !== null ? best(0.5, high + 1) : null;
  if (high === null || critical === null)
    return {
      limits: null,
      medium,
      note: `Medium disarankan ${medium}. Data uji belum cukup bervariasi untuk memisahkan High dan Critical.`,
      curve,
    };
  return {
    limits: { medium, high, critical },
    medium,
    note: 'Medium = F2 tertinggi (recall diutamakan), High = F1 tertinggi, Critical = F0,5 tertinggi.',
    curve,
  };
}
