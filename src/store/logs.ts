/**
 * Banyak log operasi bernama per akun. `ws.rows` selalu = baris log aktif (dipakai seluruh analisis);
 * `ws.logs` menyimpan semua log termasuk yang aktif. Fungsi di sini murni agar mudah dites.
 */
import type { LogRow } from '../engine/types';
import { newId } from '../lib/id';

export interface OpLog {
  id: string;
  name: string;
  rows: LogRow[];
  createdAt: number;
}

export interface WithLogs {
  rows: LogRow[];
  logs?: OpLog[];
  activeLogId?: string;
}

/** Nama awal dari nama file: "log_ledok-cepu.xlsx" → "Log Operasi ledok cepu". */
export function defaultLogName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) return 'Log Operasi';
  return /^log\b/i.test(base) ? base[0].toUpperCase() + base.slice(1) : `Log Operasi ${base}`;
}

/** Nama unik: tambahkan (2), (3), … bila sudah dipakai. */
export function uniqueName(name: string, logs: OpLog[], exceptId?: string): string {
  const clean = name.trim() || 'Log Operasi';
  const taken = new Set(logs.filter((l) => l.id !== exceptId).map((l) => l.name.toLowerCase()));
  if (!taken.has(clean.toLowerCase())) return clean;
  let k = 2;
  while (taken.has(`${clean} (${k})`.toLowerCase())) k++;
  return `${clean} (${k})`;
}

/** Data lama (tanpa logs) → satu log berisi baris yang ada. */
export function ensureLogs<T extends WithLogs>(w: T): T {
  if (w.logs && w.logs.length && w.activeLogId && w.logs.some((l) => l.id === w.activeLogId)) return w;
  if (w.logs && w.logs.length) {
    const first = w.logs[0];
    return { ...w, activeLogId: first.id, rows: first.rows };
  }
  const log: OpLog = { id: 'log-1', name: 'Log Operasi 1', rows: w.rows ?? [], createdAt: Date.now() };
  return { ...w, logs: [log], activeLogId: log.id };
}

/** Salin `rows` (log aktif) ke entri log aktif. Dipanggil setiap kali workspace diperbarui. */
export function syncActive<T extends WithLogs>(w: T): T {
  const x = ensureLogs(w);
  const logs = x.logs!.map((l) => (l.id === x.activeLogId ? (l.rows === x.rows ? l : { ...l, rows: x.rows }) : l));
  return { ...x, logs };
}

export function activeLog(w: WithLogs): OpLog {
  const x = ensureLogs(w);
  return x.logs!.find((l) => l.id === x.activeLogId)!;
}

export function activateLog<T extends WithLogs>(w: T, id: string): T {
  const x = syncActive(w);
  const target = x.logs!.find((l) => l.id === id);
  if (!target) return x;
  return { ...x, activeLogId: id, rows: target.rows };
}

export function renameLog<T extends WithLogs>(w: T, id: string, name: string): T {
  const x = syncActive(w);
  return { ...x, logs: x.logs!.map((l) => (l.id === id ? { ...l, name: uniqueName(name, x.logs!, id) } : l)) };
}

/** Tambah beberapa log sekaligus; bila `activate`, log pertama yang ditambahkan menjadi aktif. */
export function addLogs<T extends WithLogs>(w: T, items: { name: string; rows: LogRow[] }[], activate: boolean): T {
  let x = syncActive(w);
  const added: OpLog[] = [];
  for (const it of items) {
    const log: OpLog = { id: `log-${newId()}`, name: uniqueName(it.name, [...x.logs!, ...added]), rows: it.rows, createdAt: Date.now() };
    added.push(log);
  }
  x = { ...x, logs: [...x.logs!, ...added] };
  return activate && added.length ? { ...x, activeLogId: added[0].id, rows: added[0].rows } : x;
}

/** Hapus log. Bila yang dihapus aktif, pindah ke log lain; bila tidak tersisa, buat log kosong. */
export function deleteLog<T extends WithLogs>(w: T, id: string): T {
  const x = syncActive(w);
  const rest = x.logs!.filter((l) => l.id !== id);
  if (rest.length === 0) {
    const log: OpLog = { id: `log-${newId()}`, name: 'Log Operasi 1', rows: [], createdAt: Date.now() };
    return { ...x, logs: [log], activeLogId: log.id, rows: [] };
  }
  if (x.activeLogId !== id) return { ...x, logs: rest };
  return { ...x, logs: rest, activeLogId: rest[0].id, rows: rest[0].rows };
}
