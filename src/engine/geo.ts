/** Titik geografis (derajat desimal, WGS84). */
export interface GeoPoint {
  lat: number;
  lon: number;
}

const EARTH_RADIUS_M = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Proyeksi equirectangular dari titik GPS ke koordinat lokal (meter) relatif terhadap pusat sumur:
 * x = timur (+), y = utara (+). Cukup akurat untuk jarak puluhan–ratusan meter di sekitar rig.
 */
export function geoToLocal(origin: GeoPoint, p: GeoPoint): { x: number; y: number } {
  const x = rad(p.lon - origin.lon) * Math.cos(rad((p.lat + origin.lat) / 2)) * EARTH_RADIUS_M;
  const y = rad(p.lat - origin.lat) * EARTH_RADIUS_M;
  return { x, y };
}

/** id tetap untuk titik personel yang berasal dari GPS perangkat ini */
export const GPS_PERSON_ID = 'gps-perangkat';
