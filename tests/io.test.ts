import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze, DEFAULT_PARAMS } from '../src/engine';
import { aoaToXlsxBuffer, parseCsvText, parseEvent, parseNumber, parseXlsx, rowsToAoa } from '../src/lib/io';

const fx = (f: string) => join(__dirname, 'fixtures', f);

describe('parser angka & kategori', () => {
  it('desimal koma dan ribuan titik', () => {
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('1.234,5')).toBe(1234.5);
    expect(parseNumber('1,234.5')).toBe(1234.5);
    expect(parseNumber('3100')).toBe(3100);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });
  it('jenis kejadian', () => {
    expect(parseEvent('Stuck Pipe').event).toBe('stuck_pipe');
    expect(parseEvent('lost_circulation').event).toBe('lost_circulation');
    expect(parseEvent('Kegagalan peralatan').event).toBe('equipment_failure');
    expect(parseEvent('NPT lainnya').event).toBe('npt_other');
    expect(parseEvent('pemulihan').event).toBe('recovery');
    expect(parseEvent('xyz').unknown).toBe(true);
  });
});

describe('impor CSV', () => {
  it('titik koma + desimal koma', () => {
    const text =
      'mulai;selesai;aktivitas;kedalaman_m;rop_m_per_jam;wob_klbf;rpm;torsi_kftlbf;tekanan_pompa_psi;laju_alir_gpm;kejadian;status_manual\n' +
      '2026-03-01 06:00;2026-03-01 07:00;Drilling;1850,5;18,2;25;120;12,1;3100;650;;\n' +
      '01/03/2026 07:00;01/03/2026 08:30;Jarring;1851;0;0;0;0;0;0;stuck pipe;S3\n';
    const r = parseCsvText(text, 'w');
    expect(r.missingColumns).toEqual([]);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].depth).toBe(1850.5);
    expect(r.rows[0].rop).toBe(18.2);
    expect(r.rows[1].start).toBe('2026-03-01T07:00');
    expect(r.rows[1].event).toBe('stuck_pipe');
    expect(r.rows[1].manualState).toBe(2);
  });
  it('pemisah koma', () => {
    const r = parseCsvText('mulai,selesai,aktivitas,rop_m_per_jam\n2026-03-01 06:00,2026-03-01 06:30,Drilling,"18,5"\n', 'w');
    expect(r.rows[0].rop).toBe(18.5);
    expect(r.missingColumns.length).toBeGreaterThan(0);
  });
  it('fixture sintetis CSV dapat dianalisis penuh', () => {
    const r = parseCsvText(readFileSync(fx('contoh_log_sintetis.csv'), 'utf8'), 'w');
    expect(r.warnings).toEqual([]);
    const a = analyze(r.rows, DEFAULT_PARAMS, 'w');
    expect(a.intervals.length).toBeGreaterThan(40);
    expect(a.validation.ok).toBe(true);
    for (const row of a.model.P) expect(Math.abs(row.reduce((x, y) => x + y, 0) - 1)).toBeLessThan(1e-9);
  });
});

describe('data simulasi terkalibrasi literatur (seksi 8-1/2")', () => {
  const r = parseCsvText(readFileSync(fx('data_literatur_8half.csv'), 'utf8'), 'w');
  const a = analyze(r.rows, DEFAULT_PARAMS, 'w');
  it('terbaca tanpa peringatan dan memenuhi syarat validasi', () => {
    expect(r.warnings).toEqual([]);
    expect(r.missingColumns).toEqual([]);
    expect(a.validation.ok).toBe(true);
  });
  it('porsi NPT ≈ 825/2661,5 jam (Ariyon et al., 2024) dan lost circulation dominan', () => {
    const npt = a.intervals.filter((i) => i.state === 2);
    expect(npt.length / a.intervals.length).toBeGreaterThan(0.27);
    expect(npt.length / a.intervals.length).toBeLessThan(0.35);
    const lc = npt.filter((i) => i.event === 'lost_circulation').length / npt.length;
    expect(lc).toBeGreaterThan(0.7);
    expect(a.dominant.event).toBe('lost_circulation');
  });
  it('XLSX identik dengan CSV', async () => {
    const buf = readFileSync(fx('data_literatur_8half.xlsx'));
    const x = await parseXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'w');
    expect(x.rows.map((q) => [q.start, q.event, q.rop])).toEqual(r.rows.map((q) => [q.start, q.event, q.rop]));
  });
});

describe('impor XLSX', () => {
  it('fixture sintetis XLSX sama dengan CSV', async () => {
    const buf = readFileSync(fx('contoh_log_sintetis.xlsx'));
    const x = await parseXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, 'w');
    const c = parseCsvText(readFileSync(fx('contoh_log_sintetis.csv'), 'utf8'), 'w');
    expect(x.rows.length).toBe(c.rows.length);
    expect(x.rows[3].start).toBe(c.rows[3].start);
    expect(x.rows[3].rop).toBe(c.rows[3].rop);
  });
  it('round-trip ekspor → impor', async () => {
    const c = parseCsvText(readFileSync(fx('contoh_log_sintetis.csv'), 'utf8'), 'w');
    const x = await parseXlsx(await aoaToXlsxBuffer(rowsToAoa(c.rows)), 'w');
    expect(x.rows.map((r) => [r.start, r.event, r.manualState, r.torque])).toEqual(
      c.rows.map((r) => [r.start, r.event, r.manualState, r.torque]),
    );
  });
});
