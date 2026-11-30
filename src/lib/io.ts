import Papa from 'papaparse';
import { normalizeDateTime, toLocalString } from '../engine/time';
import type { EventType, LogRow, StateId } from '../engine/types';

export const COLUMNS = [
  'mulai',
  'selesai',
  'aktivitas',
  'kedalaman_m',
  'rop_m_per_jam',
  'wob_klbf',
  'rpm',
  'torsi_kftlbf',
  'tekanan_pompa_psi',
  'laju_alir_gpm',
  'kejadian',
  'status_manual',
] as const;

export const EVENT_INPUTS = 'stuck pipe, lost circulation, kegagalan peralatan, NPT lainnya, pemulihan (atau kosong)';

import { newId } from './id';
export { newId };

/** SheetJS dimuat saat dibutuhkan saja agar bundel awal lebih ringan. */
const loadXlsx = () => import('xlsx');

/** Angka format Indonesia/internasional: "1.234,5", "12,5", "12.5". Kosong → null. */
export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v).trim().replace(/\s/g, '');
  if (s === '' || s === '-') return null;
  if (s.includes(',') && s.includes('.')) {
    // titik sebagai pemisah ribuan, koma sebagai desimal
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function parseEvent(v: unknown): { event: EventType; unknown: boolean } {
  const s = String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (s === '' || s === 'tidak ada' || s === 'none') return { event: '', unknown: false };
  if (s.includes('stuck') || s.includes('terjepit')) return { event: 'stuck_pipe', unknown: false };
  if (s.includes('lost') || s.includes('hilang sirkulasi') || s.includes('loss')) return { event: 'lost_circulation', unknown: false };
  if (s.includes('peralatan') || s.includes('equipment')) return { event: 'equipment_failure', unknown: false };
  if (s.includes('pemulihan') || s.includes('pulih') || s.includes('recovery')) return { event: 'recovery', unknown: false };
  if (s.includes('npt') || s.includes('lain') || s.includes('other')) return { event: 'npt_other', unknown: false };
  return { event: '', unknown: true };
}

export function parseState(v: unknown): StateId | null {
  const s = String(v ?? '').trim().toUpperCase();
  const m = s.match(/^S?([1-4])$/);
  return m ? ((Number(m[1]) - 1) as StateId) : null;
}

/** Serial tanggal Excel → string waktu naif. */
function excelSerialToLocal(n: number): string {
  return toLocalString(Math.round((n - 25569) * 86400000));
}

function parseDate(v: unknown): string {
  if (typeof v === 'number' && Number.isFinite(v)) return excelSerialToLocal(v);
  return normalizeDateTime(String(v ?? ''));
}

const normKey = (k: string) =>
  k
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

export interface ImportResult {
  rows: LogRow[];
  warnings: string[];
  missingColumns: string[];
}

export function recordsToRows(records: Record<string, unknown>[], wellId: string): ImportResult {
  const warnings: string[] = [];
  const keys = new Set<string>();
  records.forEach((r) => Object.keys(r).forEach((k) => keys.add(normKey(k))));
  const missingColumns = COLUMNS.filter((c) => !keys.has(c));
  const rows: LogRow[] = [];
  records.forEach((raw, i) => {
    const r: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) r[normKey(k)] = v;
    const allEmpty = COLUMNS.every((c) => r[c] === undefined || String(r[c]).trim() === '');
    if (allEmpty) return;
    const line = i + 2;
    const start = parseDate(r.mulai);
    const end = parseDate(r.selesai);
    if (!start) warnings.push(`Baris ${line}: kolom "mulai" tidak terbaca`);
    const ev = parseEvent(r.kejadian);
    if (ev.unknown) warnings.push(`Baris ${line}: kejadian "${String(r.kejadian)}" tidak dikenal, dianggap kosong`);
    const st = String(r.status_manual ?? '').trim();
    const manualState = parseState(st);
    if (st && manualState === null) warnings.push(`Baris ${line}: status_manual "${st}" harus S1–S4, diabaikan`);
    rows.push({
      id: newId(),
      wellId,
      start,
      end,
      activity: String(r.aktivitas ?? '').trim(),
      depth: parseNumber(r.kedalaman_m),
      rop: parseNumber(r.rop_m_per_jam),
      wob: parseNumber(r.wob_klbf),
      rpm: parseNumber(r.rpm),
      torque: parseNumber(r.torsi_kftlbf),
      pumpPressure: parseNumber(r.tekanan_pompa_psi),
      flowRate: parseNumber(r.laju_alir_gpm),
      event: ev.event,
      manualState,
    });
  });
  return { rows, warnings, missingColumns };
}

/** CSV dengan pemisah koma atau titik koma; desimal koma didukung. */
export function parseCsvText(text: string, wellId: string): ImportResult {
  const res = Papa.parse<Record<string, unknown>>(text.replace(/^﻿/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [';', ',', '\t', '|'],
  });
  const out = recordsToRows(res.data, wellId);
  res.errors.slice(0, 5).forEach((e) => out.warnings.push(`CSV baris ${(e.row ?? 0) + 2}: ${e.message}`));
  return out;
}

export async function parseXlsx(buf: ArrayBuffer, wellId: string): Promise<ImportResult> {
  const XLSX = await loadXlsx();
  const wb = XLSX.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
  return recordsToRows(records, wellId);
}

export async function parseFile(file: File, wellId: string): Promise<ImportResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) return parseXlsx(await file.arrayBuffer(), wellId);
  return parseCsvText(await file.text(), wellId);
}

const stateOut = (s: StateId | null) => (s === null ? '' : `S${s + 1}`);
const EVENT_OUT: Record<EventType, string> = {
  stuck_pipe: 'stuck pipe',
  lost_circulation: 'lost circulation',
  equipment_failure: 'kegagalan peralatan',
  npt_other: 'NPT lainnya',
  recovery: 'pemulihan',
  '': '',
};

export function rowsToAoa(rows: LogRow[]): (string | number)[][] {
  const n = (v: number | null) => (v === null ? '' : v);
  return [
    [...COLUMNS],
    ...rows.map((r) => [
      r.start.replace('T', ' '),
      r.end.replace('T', ' '),
      r.activity,
      n(r.depth),
      n(r.rop),
      n(r.wob),
      n(r.rpm),
      n(r.torque),
      n(r.pumpPressure),
      n(r.flowRate),
      EVENT_OUT[r.event],
      stateOut(r.manualState),
    ]),
  ];
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Template hanya berisi header (tanpa data contoh). */
export function downloadTemplateCsv() {
  downloadBlob(new Blob([`﻿${COLUMNS.join(';')}\n`], { type: 'text/csv;charset=utf-8' }), 'template_log_drillguard.csv');
}

export async function downloadTemplateXlsx() {
  const XLSX = await loadXlsx();
  const ws = XLSX.utils.aoa_to_sheet([[...COLUMNS]]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'log_operasi');
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'template_log_drillguard.xlsx',
  );
}

export async function aoaToXlsxBuffer(aoa: (string | number)[][]): Promise<ArrayBuffer> {
  const XLSX = await loadXlsx();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'log_operasi');
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}
