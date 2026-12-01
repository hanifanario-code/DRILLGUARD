import { describe, expect, it } from 'vitest';
import {
  analyze,
  zoneOf,
  geoToLocal,
  DEFAULT_ZONES,
  zoneCounts,
  bearingLabel,
  confusionMetrics,
  invert,
  scenarioOutcome,
  hsseRisk,
  hsseRecommendations,
  availableDays,
  dailySummary,
  applyMitigation,
  classify,
  countTransitions,
  DEFAULT_PARAMS,
  DEFAULT_THRESHOLDS,
  dominantPattern,
  evaluateHsse,
  expandToIntervals,
  forecast,
  generateAlerts,
  markovReward,
  meanFirstPassage,
  nptRates,
  nptRewardVector,
  riskCategory,
  riskWithinHorizon,
  suggestThresholds,
  transitionMatrix,
  validateChronological,
  type IrPoint,
  type LogRow,
  type StateId,
} from '../src/engine';

const seq = (s: string): StateId[] => s.split(',').map((x) => (Number(x.trim().replace('S', '')) - 1) as StateId);
const HAND = seq('S1,S1,S2,S3,S4,S1,S2,S1');

describe('kasus hitung tangan S1,S1,S2,S3,S4,S1,S2,S1', () => {
  const m = transitionMatrix(countTransitions(HAND));

  it('menghitung n_ij', () => {
    expect(m.counts).toEqual([
      [1, 2, 0, 0],
      [1, 0, 1, 0],
      [0, 0, 0, 1],
      [1, 0, 0, 0],
    ]);
  });

  it('p_ij = n_ij / Σ_j n_ij', () => {
    const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12));
    close(m.P[0], [1 / 3, 2 / 3, 0, 0]);
    close(m.P[1], [0.5, 0, 0.5, 0]);
    close(m.P[2], [0, 0, 0, 1]);
    close(m.P[3], [1, 0, 0, 0]);
    expect(m.insufficient).toEqual([false, false, false, false]);
  });

  it('setiap baris P berjumlah 1 (toleransi 1e-9)', () => {
    for (const row of m.P) expect(Math.abs(row.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9);
  });

  it('MFPT S1 = 5, S2 = 3.5, S4 = 6 interval', () => {
    const t = meanFirstPassage(m.P).steps;
    expect(t[0]).toBeCloseTo(5, 9);
    expect(t[1]).toBeCloseTo(3.5, 9);
    expect(t[3]).toBeCloseTo(6, 9);
  });

  it('risiko dari S2: H=1 → 0.5, H=2 → 0.5, H=3 → 0.6667', () => {
    expect(riskWithinHorizon(m.P, 1, 1).risk).toBeCloseTo(0.5, 9);
    expect(riskWithinHorizon(m.P, 1, 2).risk).toBeCloseTo(0.5, 9);
    expect(riskWithinHorizon(m.P, 1, 3).risk).toBeCloseTo(2 / 3, 4);
    expect(riskWithinHorizon(m.P, 1, 3).curve.map((v) => +v.toFixed(4))).toEqual([0, 0.5, 0.5, 0.6667]);
  });

  it('π(k) = π₀·Pᵏ tetap distribusi peluang', () => {
    const pi = forecast(m.P, [1, 0, 0, 0], 5);
    expect(pi.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    // π(1) dari S1 = baris S1
    forecast(m.P, [1, 0, 0, 0], 1).forEach((v, i) => expect(v).toBeCloseTo(m.P[0][i], 12));
  });
});

describe('transitionMatrix', () => {
  it('baris tanpa perpindahan ditandai "data belum cukup" dan tetap berjumlah 1', () => {
    const m = transitionMatrix(countTransitions(seq('S1,S1,S2,S1')));
    expect(m.insufficient).toEqual([false, false, true, true]);
    for (const row of m.P) expect(Math.abs(row.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9);
  });
});

describe('meanFirstPassage', () => {
  it('NPT tidak tercapai → Infinity', () => {
    const m = transitionMatrix(countTransitions(seq('S1,S1,S2,S1,S1')));
    const t = meanFirstPassage(m.P).steps;
    expect(t[0]).toBe(Infinity);
    expect(t[1]).toBe(Infinity);
  });
  it('status yang bisa terjebak (peluang mencapai S3 < 1) → Infinity', () => {
    const P = [
      [0.5, 0.5, 0, 0],
      [0, 0.5, 0.5, 0],
      [0, 0, 0, 1],
      [0, 0, 0, 1], // S4 terjebak
    ];
    const t = meanFirstPassage(P).steps;
    expect(t[0]).toBeCloseTo(4, 9);
    expect(t[1]).toBeCloseTo(2, 9);
    expect(t[3]).toBe(Infinity);
  });
});

const row = (p: Partial<LogRow>): LogRow => ({
  id: Math.random().toString(36).slice(2),
  wellId: 'w',
  start: '2026-01-01T00:00',
  end: '2026-01-01T00:15',
  activity: 'drilling',
  depth: null,
  rop: null,
  wob: null,
  rpm: null,
  torque: null,
  pumpPressure: null,
  flowRate: null,
  event: '',
  manualState: null,
  ...p,
});

const t = (m: number) => {
  const h = Math.floor(m / 60);
  return `2026-01-01T${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

describe('classify', () => {
  it('mengikuti urutan prioritas aturan', () => {
    const rows: LogRow[] = [
      row({ start: t(0), end: t(15), rop: 20, torque: 10, pumpPressure: 3000, flowRate: 600 }),
      row({ start: t(15), end: t(30), rop: 21, torque: 10, pumpPressure: 3000, flowRate: 600 }),
      row({ start: t(30), end: t(45), rop: 12, torque: 10, pumpPressure: 3000, flowRate: 600 }), // ROP turun ~41%
      row({ start: t(45), end: t(60), rop: 20, torque: 12.5, pumpPressure: 3000, flowRate: 600 }), // torsi +25%
      row({ start: t(60), end: t(75), rop: 20, torque: 10, pumpPressure: 2500, flowRate: 600 }), // tekanan -16,7%
      row({ start: t(75), end: t(90), rop: 20, torque: 10, pumpPressure: 3000, flowRate: 700 }), // laju alir +16,7%
      row({ start: t(90), end: t(105), event: 'stuck_pipe', rop: 1 }),
      row({ start: t(105), end: t(120), event: 'recovery' }),
      row({ start: t(120), end: t(135), event: 'lost_circulation', manualState: 0 }), // manual menang
      row({ start: t(135), end: t(150), rop: 20 }), // kolom lain kosong diabaikan
    ];
    const c = classify(rows, DEFAULT_THRESHOLDS);
    expect(c.map((r) => r.state)).toEqual([0, 0, 1, 1, 1, 1, 2, 3, 0, 0]);
    expect(c.map((r) => r.rule)).toEqual([
      'normal',
      'normal',
      'deviation',
      'deviation',
      'deviation',
      'deviation',
      'event_npt',
      'event_recovery',
      'manual',
      'normal',
    ]);
    expect(c[2].reasons[0]).toContain('ROP turun');
    expect(c[2].baseline?.rop).toBeCloseTo(20.5, 9);
  });

  it('baseline = median 8 baris S1 terakhir', () => {
    const rows: LogRow[] = [];
    for (let i = 0; i < 10; i++) rows.push(row({ start: t(i * 15), end: t(i * 15 + 15), rop: 10 + i }));
    rows.push(row({ start: t(150), end: t(165), rop: 11 }));
    const c = classify(rows);
    // 8 S1 terakhir sebelum baris ke-10: rop 12..19 → median 15,5; 11 turun 29% → masih S1
    expect(c[10].baseline?.rop).toBeCloseTo(15.5, 9);
    expect(c[10].state).toBe(0);
  });

  it('mengurutkan berdasarkan waktu mulai dan menandai waktu tidak valid', () => {
    const c = classify([
      row({ start: t(30), end: t(45) }),
      row({ start: t(0), end: t(15) }),
      row({ start: t(60), end: t(50) }),
    ]);
    expect(c.map((r) => r.start)).toEqual([t(0), t(30), t(60)]);
    expect(c[2].valid).toBe(false);
  });
});

describe('expandToIntervals', () => {
  it('round(durasi/interval), minimal 1', () => {
    const c = classify([
      row({ start: t(0), end: t(60) }), // 4
      row({ start: t(60), end: t(67) }), // round(0.47)=0 → 1
      row({ start: t(67), end: t(90) }), // round(1.53)=2
    ]);
    const { intervals, rows } = expandToIntervals(c, 15);
    expect(rows.map((r) => r.nIntervals)).toEqual([4, 1, 2]);
    expect(intervals.length).toBe(7);
  });
});

describe('mitigasi', () => {
  const P = [
    [0.8, 0.2, 0, 0],
    [0.5, 0.3, 0.2, 0],
    [0, 0, 0.75, 0.25],
    [0.9, 0, 0, 0.1],
  ];
  it('p23 turun r% dan dipindah ke S2→S1', () => {
    const M = applyMitigation(P, 0.1, 0);
    expect(M[1][2]).toBeCloseTo(0.18, 12);
    expect(M[1][0]).toBeCloseTo(0.52, 12);
    expect(M[2]).toEqual(P[2]);
  });
  it('lama tinggal S3 dipersingkat d%', () => {
    const M = applyMitigation(P, 0, 0.2);
    // s = 4 → s' = 3,2 → p33' = 1 − 1/3,2 = 0,6875
    expect(M[2][2]).toBeCloseTo(0.6875, 12);
    expect(M[2][3]).toBeCloseTo(0.3125, 12);
  });
  it('baris tetap berjumlah 1', () => {
    const M = applyMitigation(P, 0.15, 0.5);
    for (const r of M) expect(Math.abs(r.reduce((a, b) => a + b, 0) - 1)).toBeLessThan(1e-9);
  });
});

describe('Markov Reward Model', () => {
  it('biaya, diesel, CO₂ per interval S3', () => {
    const r = nptRates({ rigRate: 94000, nptPaidFraction: 1, dieselM3PerDay: 20, emissionFactor: 2.44 }, 15);
    expect(r.costPerInterval).toBeCloseTo(94000 * (0.25 / 24), 9);
    expect(r.dieselLPerInterval).toBeCloseTo(20000 * (0.25 / 24), 9);
    expect(r.co2KgPerInterval).toBeCloseTo(20000 * (0.25 / 24) * 2.44, 9);
  });
  it('E[R_t] = Σ π_t(i)·r_i dijumlahkan', () => {
    const P = [
      [0, 0, 1, 0],
      [0, 1, 0, 0],
      [1, 0, 0, 0],
      [0, 0, 0, 1],
    ];
    // S1 → S3 → S1 → S3: π_t[S3] = 0,1,0,1
    const res = markovReward(P, [1, 0, 0, 0], 4, nptRewardVector(10));
    expect(res.perStep).toEqual([0, 10, 0, 10]);
    expect(res.total).toBe(20);
  });
});

describe('peringatan dini', () => {
  const pt = (index: number, state: StateId, ir: number): IrPoint => ({
    index,
    timeMs: index,
    state,
    ir,
    category: riskCategory(ir, { medium: 25, high: 50, critical: 75 }),
    ttnIntervals: 3,
  });
  it('kategori naik ATAU IR naik ≥5 saat status berpindah', () => {
    const a = generateAlerts(
      [pt(0, 0, 10), pt(1, 0, 30), pt(2, 1, 36), pt(3, 1, 45), pt(4, 0, 10), pt(5, 1, 14), pt(6, 0, 5), pt(7, 1, 17)],
      { risePoints: 5 },
      'w',
      null,
    );
    // 1: Low→Medium; 2: S1→S2 dan +6; 3: +9 tanpa pindah status (tidak); 5: pindah status +4 (tidak); 7: pindah +12
    expect(a.map((x) => [x.index, x.trigger])).toEqual([
      [1, 'category'],
      [2, 'rise'],
      [7, 'rise'],
    ]);
  });
});

describe('validasi kronologis', () => {
  it('kurang dari 40 interval → pesan, bukan angka', () => {
    const v = validateChronological(seq('S1,S2,S3,S4,S1'), 15, 2, { medium: 25, high: 50, critical: 75 });
    expect(v.ok).toBe(false);
    expect(v.message).toMatch(/minimal 40/);
    expect(v.precision).toBeNull();
  });
  it('menghitung metrik dari matriks data latih saja', () => {
    const states: StateId[] = [];
    for (let i = 0; i < 10; i++) states.push(...seq('S1,S1,S2,S3,S4,S1'));
    const v = validateChronological(states, 15, 2, { medium: 25, high: 50, critical: 75 });
    expect(v.ok).toBe(true);
    expect(v.nTrain).toBe(48);
    expect(v.nTest).toBe(12);
    const { tp, fp, fn, tn } = v.confusion;
    expect(tp + fp + fn + tn).toBe(v.points.length);
    expect(v.recall).not.toBeNull();
    expect(v.brier).toBeGreaterThanOrEqual(0);
    const s = suggestThresholds(v.points);
    expect(s.curve.length).toBe(99);
  });
});

describe('pola dominan & HSSE', () => {
  it('jenis S3 yang paling sering didahului S2', () => {
    const c = classify([
      row({ start: t(0), end: t(15), rop: 20 }),
      row({ start: t(15), end: t(30), manualState: 1 }),
      row({ start: t(30), end: t(45), event: 'lost_circulation' }),
      row({ start: t(45), end: t(60), event: 'recovery' }),
      row({ start: t(60), end: t(75), event: 'stuck_pipe' }),
      row({ start: t(75), end: t(90), event: 'recovery' }),
      row({ start: t(90), end: t(105), event: 'stuck_pipe' }),
    ]);
    const d = dominantPattern(expandToIntervals(c, 15).intervals);
    expect(d.event).toBe('lost_circulation');
    expect(d.basis).toBe('after_s2');
  });
  it('H₂S 10/20/100 ppm', () => {
    const base = {
      lelPct: null,
      lelSetpoint: null,
      redZonePersons: null,
      ptwActive: false,
      windSpeed: null,
      craneWindLimit: null,
    };
    expect(evaluateHsse({ ...base, h2sPpm: 5 }).level).toBe(0);
    expect(evaluateHsse({ ...base, h2sPpm: 10 }).level).toBe(1);
    expect(evaluateHsse({ ...base, h2sPpm: 20 }).level).toBe(2);
    expect(evaluateHsse({ ...base, h2sPpm: 100 }).checks[0].reason).toContain('IDLH');
  });
});

describe('analyze (pipeline)', () => {
  it('tanpa data → hasData false, tanpa NaN', () => {
    const a = analyze([], DEFAULT_PARAMS, 'w');
    expect(a.hasData).toBe(false);
    expect(a.irSeries).toEqual([]);
    expect(a.validation.ok).toBe(false);
  });
  it('IR expanding-window berada di 0–100', () => {
    const rows = HAND.map((s, i) => row({ start: t(i * 15), end: t(i * 15 + 15), manualState: s }));
    const a = analyze(rows, DEFAULT_PARAMS, 'w');
    expect(a.intervals.length).toBe(8);
    for (const p of a.irSeries) {
      expect(p.ir).toBeGreaterThanOrEqual(0);
      expect(p.ir).toBeLessThanOrEqual(100);
      expect(Number.isNaN(p.ir)).toBe(false);
    }
  });
});

describe('ringkasan harian', () => {
  const at = (d: number, m: number) => {
    const h = Math.floor(m / 60);
    return `2026-01-0${d}T${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  const rows: LogRow[] = [
    row({ start: at(5, 22 * 60), end: at(5, 23 * 60), rop: 20, depth: 1000 }),
    row({ start: at(5, 23 * 60), end: at(6, 0), event: 'lost_circulation', depth: 1020 }),
    row({ start: at(6, 0), end: at(6, 60), event: 'recovery', depth: 1020 }),
    row({ start: at(6, 60), end: at(6, 120), rop: 18, depth: 1038 }),
  ];
  const a = analyze(rows, DEFAULT_PARAMS, 'w');
  it('membagi interval per hari kalender', () => {
    const days = availableDays(a);
    expect(days.length).toBe(2);
    const d5 = dailySummary(a, days[0]);
    const d6 = dailySummary(a, days[1]);
    expect(d5.minutes + d6.minutes).toBe(a.intervals.length * 15);
    expect(d5.nptMinutes).toBe(60);
    expect(d5.nptByType[0].event).toBe('lost_circulation');
    expect(d6.nptMinutes).toBe(0);
    expect(d6.stateMinutes[3]).toBe(60);
    expect(d6.depthEnd).toBe(1038);
  });
  it('biaya NPT harian = interval S3 × biaya per interval', () => {
    const d5 = dailySummary(a, availableDays(a)[0]);
    expect(d5.lossUsd).toBeCloseTo(4 * a.rates.costPerInterval, 6);
  });
  it('hari tanpa data → nol, tanpa NaN', () => {
    const s = dailySummary(a, Date.UTC(2026, 10, 28));
    expect(s.intervals).toBe(0);
    expect(s.irMax).toBeNull();
    expect(s.ropAvg).toBeNull();
    expect(Number.isNaN(s.lossUsd)).toBe(false);
  });
});

describe('tambahan: accuracy, invers, skenario, HSSE', () => {
  it('accuracy = (TP+TN)/total', () => {
    expect(confusionMetrics({ tp: 3, fp: 4, fn: 5, tn: 99 }).accuracy).toBeCloseTo(102 / 111, 12);
    expect(confusionMetrics({ tp: 0, fp: 0, fn: 0, tn: 0 }).accuracy).toBeNull();
  });
  it('(I−Q)⁻¹·1 memberi MFPT hitung tangan', () => {
    const m = transitionMatrix(countTransitions(HAND));
    const Q = [0, 1, 3].map((i) => [0, 1, 3].map((j) => (i === j ? 1 : 0) - m.P[i][j]));
    const N = invert(Q)!;
    const t = N.map((row) => row.reduce((a, b) => a + b, 0));
    expect(t[0]).toBeCloseTo(5, 9);
    expect(t[1]).toBeCloseTo(3.5, 9);
    expect(t[2]).toBeCloseTo(6, 9);
  });
  it('skenario menurunkan p23 → IR dari S2 turun dan biaya NPT turun', () => {
    const m = transitionMatrix(countTransitions(HAND));
    const rates = nptRates({ rigRate: 94000, nptPaidFraction: 1, dieselM3PerDay: 20, emissionFactor: 2.44 }, 15);
    const base = scenarioOutcome(m.P, 0, 0, 3, 50, rates);
    const mit = scenarioOutcome(m.P, 0.15, 0.2, 3, 50, rates);
    expect(mit.irFromS2).toBeLessThan(base.irFromS2);
    expect(mit.costUsd).toBeLessThan(base.costUsd);
    expect(base.mfptS2).toBeCloseTo(3.5, 9);
  });
  it('risiko HSSE gabungan memakai kejadian terbuka, bukan IR NPT', () => {
    const input = { h2sPpm: 5, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: false, windSpeed: null, craneWindLimit: null };
    const inc = (severity: 'rendah' | 'tinggi', status: 'terbuka' | 'ditutup') => ({
      id: severity + status, time: '2026-01-05T08:00', kind: 'near_miss' as const, severity, location: '', description: '', action: '', status,
    });
    expect(hsseRisk(input, []).level).toBe(0);
    expect(hsseRisk(input, [inc('rendah', 'terbuka')]).level).toBe(1);
    expect(hsseRisk(input, [inc('tinggi', 'terbuka')]).level).toBe(2);
    expect(hsseRisk(input, [inc('tinggi', 'ditutup')]).level).toBe(0);
    expect(hsseRecommendations(hsseRisk(input, [inc('tinggi', 'terbuka')]).checks).length).toBe(1);
  });
});

describe('zona personel HSSE', () => {
  const z = { red: 10, yellow: 25, range: 50 };
  it('menentukan zona dari jarak ke pusat', () => {
    expect(zoneOf({ x: 3, y: 4 }, z)).toBe('merah'); // 5 m
    expect(zoneOf({ x: 0, y: 10 }, z)).toBe('merah'); // tepat batas
    expect(zoneOf({ x: 12, y: 16 }, z)).toBe('kuning'); // 20 m
    expect(zoneOf({ x: -30, y: 0 }, z)).toBe('hijau');
    expect(zoneOf({ x: 60, y: 0 }, z)).toBe('luar');
    expect(bearingLabel({ x: 0, y: 5 })).toBe('utara');
    expect(bearingLabel({ x: -5, y: -5 })).toBe('barat daya');
  });
  it('menghitung personel per zona dan memengaruhi risiko HSSE', () => {
    const people = [
      { id: 'a', name: 'A', role: '', x: 2, y: 2 },
      { id: 'b', name: 'B', role: '', x: 15, y: 0 },
      { id: 'c', name: 'C', role: '', x: 0, y: -40 },
    ];
    const c = zoneCounts(people, z);
    expect(c).toEqual({ merah: 1, kuning: 1, hijau: 1, luar: 0 });
    const base = { h2sPpm: null, lelPct: null, lelSetpoint: null, windSpeed: null, craneWindLimit: null };
    expect(evaluateHsse({ ...base, redZonePersons: c.merah, yellowZonePersons: c.kuning, ptwActive: false }).level).toBe(2);
    expect(evaluateHsse({ ...base, redZonePersons: 0, yellowZonePersons: c.kuning, ptwActive: false }).level).toBe(1);
    expect(evaluateHsse({ ...base, redZonePersons: 0, yellowZonePersons: c.kuning, ptwActive: true }).level).toBe(0);
  });
  it('angin: aman < 80% batas crane, waspada ≥ 80%, bahaya ≥ batas', () => {
    const base = { h2sPpm: null, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: true, craneWindLimit: 50 };
    expect(evaluateHsse({ ...base, windSpeed: 15 }).level).toBe(0);
    expect(evaluateHsse({ ...base, windSpeed: 39.9 }).level).toBe(0);
    expect(evaluateHsse({ ...base, windSpeed: 40 }).level).toBe(1);
    expect(evaluateHsse({ ...base, windSpeed: 49.9 }).level).toBe(1);
    expect(evaluateHsse({ ...base, windSpeed: 50 }).level).toBe(2);
  });
  it('GPS → koordinat lokal: 0,0001° lintang ≈ 11,1 m ke utara; bujur ke timur', () => {
    const o = { lat: -6.2, lon: 106.8 };
    const n = geoToLocal(o, { lat: -6.1999, lon: 106.8 });
    expect(n.x).toBeCloseTo(0, 6);
    expect(n.y).toBeCloseTo(11.12, 1);
    const e = geoToLocal(o, { lat: -6.2, lon: 106.8001 });
    expect(e.y).toBeCloseTo(0, 6);
    expect(e.x).toBeCloseTo(11.06, 1);
    expect(zoneOf(n, DEFAULT_ZONES)).toBe('kuning');
  });
  it('zona merah & kuning yang kosong tampil sebagai Aman, label memakai istilah paper', () => {
    const base = { h2sPpm: null, lelPct: null, lelSetpoint: null, ptwActive: false, windSpeed: null, craneWindLimit: null };
    const r = evaluateHsse({ ...base, redZonePersons: 0, yellowZonePersons: 0 });
    expect(r.level).toBe(0);
    expect(r.checks.map((c) => [c.label, c.level])).toEqual([['Zona merah', 0], ['Zona kuning', 0]]);
    expect(r.checks[1].reason).toBe('Tidak ada personel di zona kuning');
  });
  it('rekomendasi angin waspada berbeda dari batas crane yang belum diisi', () => {
    const base = { h2sPpm: null, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: true };
    const caution = hsseRecommendations(evaluateHsse({ ...base, windSpeed: 30, craneWindLimit: 36 }).checks);
    const missing = hsseRecommendations(evaluateHsse({ ...base, windSpeed: 30, craneWindLimit: null }).checks);
    expect(caution[0].text).toMatch(/Siapkan penghentian/);
    expect(missing[0].text).toMatch(/Lengkapi batas angin crane/);
  });
});
