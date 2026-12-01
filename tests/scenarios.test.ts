import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_PARAMS, DEFAULT_WELL, snapshotAt, type HsseInput, type Incident } from '../src/engine';
import type { Person } from '../src/engine/zones';
import { answer, type AssistantContext } from '../src/lib/assistant';
import { parseCsvText, parseXlsx } from '../src/lib/io';

const fx = (f: string) => join(__dirname, 'fixtures', f);
const load = (name: string) => {
  const r = parseCsvText(readFileSync(fx(`${name}.csv`), 'utf8'), 'w');
  return { r, a: analyze(r.rows, DEFAULT_PARAMS, 'w') };
};
const HSSE0: HsseInput = { h2sPpm: null, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: false, windSpeed: null, craneWindLimit: null };
const ctxOf = (a: ReturnType<typeof analyze>, extra: Partial<AssistantContext> = {}): AssistantContext => ({
  a,
  well: { ...DEFAULT_WELL, name: 'UJI' },
  params: DEFAULT_PARAMS,
  alertStatus: {},
  actions: [],
  hsse: HSSE0,
  incidents: [],
  personnel: [],
  todayMs: Date.UTC(2026, 10, 29),
  ...extra,
});
const say = (q: string, ctx: AssistantContext) => answer(q, ctx).lines.join('\n');
const person = (id: string, x: number, y: number): Person => ({ id, name: id, role: '', x, y });
const incident = (severity: Incident['severity']): Incident => ({ id: severity, time: '2026-01-01T08:00', kind: 'near_miss', severity, location: 'rig floor', description: 'uji', action: '', status: 'terbuka' });

describe('semua skenario: impor bersih', () => {
  it.each(['skenario1_stuck_pipe', 'skenario2_operasi_lancar', 'skenario3_peralatan_mendadak', 'skenario4_kritis_sedang_npt'])('%s: CSV = XLSX, tanpa peringatan impor', async (name) => {
    const { r, a } = load(name);
    expect(r.warnings).toEqual([]);
    expect(r.missingColumns).toEqual([]);
    expect(a.intervals.length).toBeGreaterThan(40);
    const buf = readFileSync(fx(`${name}.xlsx`));
    const x = await parseXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'w');
    expect(x.rows.map((q) => [q.start, q.event, q.manualState])).toEqual(r.rows.map((q) => [q.start, q.event, q.manualState]));
    for (const row of a.model.P) expect(Math.abs(row.reduce((s, v) => s + v, 0) - 1)).toBeLessThan(1e-9);
  });
});

describe('Skenario 1: stuck pipe dominan', () => {
  const { a } = load('skenario1_stuck_pipe');
  const ctx = ctxOf(a, { hsse: { ...HSSE0, h2sPpm: 5, ptwActive: true }, personnel: [person('Budi', 4, 3), person('Sari', 0, -30)] });
  it('pola dominan stuck pipe yang didahului S2', () => {
    expect(a.dominant.event).toBe('stuck_pipe');
    expect(a.dominant.basis).toBe('after_s2');
    expect(a.classified.some((r) => r.reasons.some((x) => x.startsWith('Torsi naik')))).toBe(true);
  });
  it('RBES: rekomendasi menyebut WOB, RPM, torsi', () => {
    const t = say('apa yang harus dilakukan?', ctx);
    expect(t).toContain('stuck pipe');
    expect(t).toContain('WOB, RPM, dan torsi');
  });
  it('RBES HSSE: zona merah dengan PTW → Waspada', () => {
    expect(say('bagaimana kondisi HSSE?', ctx)).toContain('Tingkat risiko HSSE: Waspada');
    expect(say('siapa di zona merah?', ctx)).toContain('PTW aktif');
  });
});

describe('Skenario 2: operasi lancar tanpa NPT', () => {
  const { a } = load('skenario2_operasi_lancar');
  const ctx = ctxOf(a, { hsse: { ...HSSE0, h2sPpm: 0 }, personnel: [person('A', 30, 0), person('B', -35, 10)] });
  it('tidak ada S3, MFPT ∞, baris S3/S4 data belum cukup, tanpa peringatan', () => {
    expect(a.states.includes(2)).toBe(false);
    expect(a.model.insufficient).toEqual([false, false, true, true]);
    expect(a.mfptSteps[0]).toBe(Infinity);
    expect(a.alerts).toHaveLength(0);
    expect(a.dominant.event).toBeNull();
  });
  it('RBES: waktu ke NPT ∞ dan rekomendasi tanpa pola NPT', () => {
    expect(say('kapan NPT berikutnya?', ctx)).toContain('∞');
    expect(say('peluang s3 ke s4', ctx)).toContain('0 dari 0');
    expect(say('berapa recall?', ctx)).toContain('Recall —');
  });
  it('RBES HSSE: semua aman', () => {
    expect(say('kondisi HSSE?', ctx)).toContain('Tingkat risiko HSSE: Aman');
    expect(say('berapa orang di zona merah?', ctx)).toContain('Tidak ada personel di zona merah');
  });
});

describe('Skenario 3: kegagalan peralatan mendadak', () => {
  const { a } = load('skenario3_peralatan_mendadak');
  const ctx = ctxOf(a, { hsse: { ...HSSE0, windSpeed: 40, craneWindLimit: 35 }, incidents: [incident('sedang')] });
  it('S2 tidak pernah berlanjut ke S3; pola dominan dari keseluruhan NPT', () => {
    expect(a.model.P[1][2]).toBe(0);
    expect(a.dominant.event).toBe('equipment_failure');
    expect(a.dominant.basis).toBe('overall');
  });
  it('validasi menunjukkan batas model: NPT tanpa gejala tidak tertangkap', () => {
    expect(a.validation.ok).toBe(true);
    expect(a.validation.recall).toBe(0);
  });
  it('RBES: menyebut pemeriksaan peralatan dan angin melebihi batas crane', () => {
    expect(say('rekomendasi?', ctx)).toContain('pemeriksaan peralatan');
    const h = say('kondisi HSSE', ctx);
    expect(h).toContain('Tingkat risiko HSSE: Bahaya');
    expect(h).toContain('operasi angkat crane');
    expect(say('ada insiden?', ctx)).toContain('1 masih terbuka');
  });
});

describe('Skenario 4: kritis, data tidak rapi, sedang NPT', () => {
  const { a } = load('skenario4_kritis_sedang_npt');
  const ctx = ctxOf(a, {
    hsse: { ...HSSE0, h2sPpm: 25 },
    personnel: [person('X', 2, 2), person('Y', -3, 5), person('Z', 15, 0)],
    incidents: [incident('tinggi')],
  });
  it('format tanggal DD/MM/YYYY, status manual, dan kolom kosong terbaca', () => {
    expect(a.classified.some((r) => r.rule === 'manual' && r.state === 1)).toBe(true);
    expect(a.classified.some((r) => r.rule === 'manual' && r.state === 2)).toBe(true);
    expect(a.classified.some((r) => r.wob === null && r.rule === 'deviation')).toBe(true);
  });
  it('berakhir saat NPT: IR 100, waktu ke NPT 0', () => {
    const s = snapshotAt(a, a.intervals.length - 1);
    expect(s.state).toBe(2);
    expect(s.ir).toBe(100);
    expect(s.ttnMin).toBe(0);
  });
  it('RBES: status "sedang NPT" dan saran prosedur penanganan', () => {
    expect(say('bagaimana kondisi sekarang?', ctx)).toContain('Sedang NPT');
    expect(say('apa yang harus dilakukan?', ctx)).toContain('Operasi sedang NPT');
  });
  it('RBES HSSE: H₂S ≥ 20 ppm, 2 orang di zona merah tanpa PTW, insiden tinggi → Bahaya', () => {
    const h = say('kondisi HSSE?', ctx);
    expect(h).toContain('Tingkat risiko HSSE: Bahaya');
    expect(h).toContain('25 ppm');
    expect(say('berapa orang di zona merah?', ctx)).toContain('2 di zona merah');
  });
});
