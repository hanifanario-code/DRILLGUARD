/**
 * Zonasi personel di sekitar titik pusat (well center / rotary table di lantai bor). Koordinat dalam meter:
 * x = timur (+) / barat (−), y = utara (+) / selatan (−).
 * Jari-jari zona adalah ASUMSI pengguna; sesuaikan dengan zonasi operator.
 */
export interface ZoneConfig {
  /** jari-jari zona merah (m) */
  red: number;
  /** jari-jari luar zona kuning (m) */
  yellow: number;
  /** jangkauan peta / batas zona hijau (m) */
  range: number;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  /** asal posisi: 'gps' = GPS perangkat (realtime); kosong = diisi manual di peta */
  source?: 'gps';
}

export type ZoneId = 'merah' | 'kuning' | 'hijau' | 'luar';

export const DEFAULT_ZONES: ZoneConfig = { red: 10, yellow: 25, range: 50 };

export const ZONE_META: Record<ZoneId, { label: string; color: string }> = {
  merah: { label: 'Zona merah', color: '#EF4444' },
  kuning: { label: 'Zona kuning', color: '#EAB308' },
  hijau: { label: 'Zona hijau', color: '#2FBF71' },
  luar: { label: 'Di luar jangkauan', color: '#8A97B0' },
};

export function distanceOf(p: { x: number; y: number }): number {
  return Math.hypot(p.x, p.y);
}

export function zoneOf(p: { x: number; y: number }, z: ZoneConfig): ZoneId {
  const d = distanceOf(p);
  if (d <= z.red) return 'merah';
  if (d <= z.yellow) return 'kuning';
  if (d <= z.range) return 'hijau';
  return 'luar';
}

export function zoneCounts(people: Person[], z: ZoneConfig): Record<ZoneId, number> {
  const c: Record<ZoneId, number> = { merah: 0, kuning: 0, hijau: 0, luar: 0 };
  for (const p of people) c[zoneOf(p, z)]++;
  return c;
}

/** Arah mata angin dari pusat (8 arah). */
export function bearingLabel(p: { x: number; y: number }): string {
  if (Math.hypot(p.x, p.y) < 0.5) return 'pusat';
  const deg = ((Math.atan2(p.x, p.y) * 180) / Math.PI + 360) % 360;
  return ['utara', 'timur laut', 'timur', 'tenggara', 'selatan', 'barat daya', 'barat', 'barat laut'][Math.round(deg / 45) % 8];
}

export function validZones(z: ZoneConfig): boolean {
  return z.red > 0 && z.red < z.yellow && z.yellow < z.range;
}
