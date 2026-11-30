/**
 * Waktu operasi diperlakukan sebagai waktu lokal "naif" (tanpa zona waktu).
 * Disimpan sebagai string "YYYY-MM-DDTHH:mm" dan dihitung memakai UTC agar konsisten.
 */
const pad = (n: number) => String(n).padStart(2, '0');

export function parseLocal(s: string | null | undefined): number {
  if (!s) return NaN;
  const t = String(s).trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) {
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  }
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/);
  if (m) {
    return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  }
  return NaN;
}

export function toLocalString(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** Normalisasi berbagai format tanggal ke "YYYY-MM-DDTHH:mm"; string kosong jika tidak terbaca. */
export function normalizeDateTime(s: string | null | undefined): string {
  const ms = parseLocal(s);
  return Number.isFinite(ms) ? toLocalString(ms) : '';
}

/** Konversi Date (dari SheetJS, sudah lokal) ke string naif. */
export function dateToLocalString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "DD/MM HH:mm" untuk label sumbu */
export function formatShort(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
