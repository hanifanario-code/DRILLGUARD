import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_PARAMS, DEFAULT_WELL } from '../src/engine';
import { answer, parseDateFromText, type AssistantContext } from '../src/lib/assistant';
import { parseCsvText } from '../src/lib/io';

const rows = parseCsvText(readFileSync(join(__dirname, 'fixtures', 'data_literatur_8half.csv'), 'utf8'), 'w').rows;
const a = analyze(rows, DEFAULT_PARAMS, 'w');
const base: AssistantContext = {
  a,
  well: { ...DEFAULT_WELL, name: 'SIM' },
  params: DEFAULT_PARAMS,
  alertStatus: {},
  actions: [],
  hsse: { h2sPpm: null, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: false, windSpeed: null, craneWindLimit: null },
  incidents: [],
  personnel: [
    { id: 'a', name: 'Budi', role: 'roughneck', x: 3, y: 4 },
    { id: 'b', name: 'Sari', role: '', x: 0, y: -20 },
  ],
  todayMs: Date.UTC(2026, 10, 29),
};
const ask = (q: string, ctx = base) => answer(q, ctx);
const text = (q: string, ctx = base) => ask(q, ctx).lines.join('\n');

describe('asisten berbasis aturan: pemilihan niat', () => {
  it.each([
    ['halo', 'help'],
    ['Bagaimana kondisi sekarang?', 'status'],
    ['kenapa risikonya tinggi?', 'why'],
    ['apa yang harus dilakukan?', 'advice'],
    ['peringatan apa saja yang aktif?', 'alerts'],
    ['berapa total kerugian NPT?', 'npt'],
    ['ringkasan 11/01/2026', 'daily'],
    ['ringkasan hari terakhir', 'daily'],
    ['kalau p23 turun 15%, hemat berapa?', 'scenario'],
    ['berapa orang di zona merah?', 'zones'],
    ['bagaimana kondisi HSSE?', 'hsse'],
    ['berapa recall modelnya?', 'validation'],
    ['berapa peluang s2 ke s3?', 'transition'],
    ['apa itu MFPT?', 'define'],
    ['apa itu markov chain?', 'define'],
    ['kapan NPT berikutnya?', 'ttn'],
    ['xyzzy', 'unknown'],
  ])('"%s" → %s', (q, intent) => {
    expect(ask(q).intent).toBe(intent);
  });
});

describe('asisten berbasis aturan: isi jawaban dari data', () => {
  it('peluang S2 → S3 sama dengan matriks', () => {
    const p = a.model.P[1][2];
    expect(text('peluang s2 ke s3')).toContain(`${a.model.counts[1][2]} dari ${a.model.rowTotals[1]}`);
    expect(p).toBeGreaterThan(0);
  });
  it('zona: menyebut nama, jarak, dan arah', () => {
    const t = text('siapa saja personel di zona merah?');
    expect(t).toContain('Budi');
    expect(t).toContain('5 m');
    expect(t).toContain('timur laut');
    expect(t).toContain('1 di zona merah');
  });
  it('tanggal tanpa data → beri tahu dan pakai hari terakhir', () => {
    expect(text('ringkasan hari ini')).toContain('Tidak ada log');
  });
  it('skenario memakai persentase dari pertanyaan', () => {
    expect(text('kalau durasi npt turun 20%')).toContain('durasi NPT dipersingkat 20%');
    expect(text('kalau p23 turun 15%')).toContain('S2 → S3 turun 15%');
  });
  it('tanpa log: pertanyaan data dijawab dengan petunjuk, HSSE tetap jalan', () => {
    const empty = { ...base, a: analyze([], DEFAULT_PARAMS, 'w') };
    expect(ask('bagaimana kondisi sekarang', empty).intent).toBe('no_data');
    expect(ask('berapa orang di zona merah', empty).intent).toBe('zones');
    expect(ask('apa itu ROP', empty).intent).toBe('define');
  });
  it('tidak ada NaN/undefined di jawaban', () => {
    for (const q of ['kondisi', 'kenapa', 'rekomendasi', 'peringatan', 'kerugian', 'ringkasan 07/01', 'skenario', 'hsse', 'zona', 'recall', 'matriks', 'kapan npt']) {
      expect(text(q)).not.toMatch(/NaN|undefined/);
    }
  });
  it('parse tanggal', () => {
    expect(parseDateFromText('11/01/2026', 2026)).toBe(Date.UTC(2026, 0, 11));
    expect(parseDateFromText('tanggal 7 januari', 2026)).toBe(Date.UTC(2026, 0, 7));
  });
});
