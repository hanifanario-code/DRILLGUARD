const nf = (max: number, min = 0) =>
  new Intl.NumberFormat('id-ID', { maximumFractionDigits: max, minimumFractionDigits: min });

export function num(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return nf(digits).format(v);
}

/** Peluang dengan 2 desimal tetap; nilai positif < 0,01 ditampilkan "<0,01". */
export function prob(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (v > 0 && v < 0.005) return '<0,01';
  return nf(2, 2).format(v);
}

export function usd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `US$${nf(0).format(Math.round(v))}`;
}

export function usdShort(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e6) return `US$${nf(2).format(v / 1e6)} jt`;
  if (a >= 1e3) return `US$${nf(1).format(v / 1e3)} rb`;
  return `US$${nf(0).format(v)}`;
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${nf(digits).format(v)}%`;
}

/** durasi dalam menit → "2 j 15 m" / "3 hari 4 j" */
export function duration(min: number | null | undefined): string {
  if (min === null || min === undefined || Number.isNaN(min)) return '—';
  if (!Number.isFinite(min)) return '∞';
  const m = Math.round(min);
  if (m < 60) return `${m} menit`;
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const r = m % 60;
  if (d > 0) return `${d} hari${h ? ` ${h} jam` : ''}`;
  return `${h} jam${r ? ` ${r} menit` : ''}`;
}

export function ttn(min: number): string {
  if (!Number.isFinite(min)) return '∞ (NPT tidak tercapai)';
  if (min === 0) return 'Sedang NPT';
  return `± ${duration(min)}`;
}

export function liters(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1000) return `${nf(1).format(v / 1000)} m³`;
  return `${nf(0).format(v)} L`;
}

export function co2(kg: number): string {
  if (!Number.isFinite(kg)) return '—';
  if (Math.abs(kg) >= 1000) return `${nf(1).format(kg / 1000)} t CO₂`;
  return `${nf(0).format(kg)} kg CO₂`;
}
