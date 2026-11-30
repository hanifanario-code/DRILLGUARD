import { DEFAULT_THRESHOLDS } from './classify';
import type { RiskLimits, Thresholds } from './types';

export interface ModelParams {
  intervalMin: number;
  /** horizon prediksi H dalam menit (dikonversi ke jumlah interval) */
  horizonMin: number;
  thresholds: Thresholds;
  limits: RiskLimits;
  alertRisePoints: number;
  rigRate: number;
  rigRateCompare: number;
  /** persen tarif yang tetap dibayar saat NPT (0–100) */
  nptPaidPct: number;
  dieselM3PerDay: number;
  emissionFactor: number;
}

export interface WellInfo {
  id: string;
  name: string;
  field: string;
  operator: string;
  rigType: string;
  targetDepth: number | null;
  /** rencana durasi pengeboran, hari */
  planDays: number | null;
}

export const DEFAULT_LIMITS: RiskLimits = { medium: 25, high: 50, critical: 75 };

export const DEFAULT_PARAMS: ModelParams = {
  intervalMin: 15,
  horizonMin: 120,
  thresholds: { ...DEFAULT_THRESHOLDS },
  limits: { ...DEFAULT_LIMITS },
  alertRisePoints: 5,
  rigRate: 94000,
  rigRateCompare: 134000,
  nptPaidPct: 100,
  dieselM3PerDay: 20,
  emissionFactor: 2.44,
};

export const DEFAULT_WELL: WellInfo = {
  id: 'well-1',
  name: '',
  field: '',
  operator: 'PT Pertamina Hulu Energi',
  rigType: 'Jack-up',
  targetDepth: null,
  planDays: null,
};

export function horizonSteps(p: ModelParams): number {
  return Math.max(1, Math.round(p.horizonMin / p.intervalMin));
}

export interface SourceItem {
  key: string;
  claim: string;
  value: string;
  source: string;
}

/** Tabel asumsi & sumber. Satu sumber per klaim. */
export const SOURCES: SourceItem[] = [
  {
    key: 'rig',
    claim: 'Tarif rig default',
    value: 'US$94.000/hari',
    source: 'Rata-rata leading-edge jack-up 2026 (Westwood RigLogix, 2026)',
  },
  { key: 'rig2', claim: 'Pembanding sensitivitas tarif rig', value: 'US$134.000/hari', source: '(Borr Drilling, 2026)' },
  {
    key: 'paid',
    claim: 'Tarif yang tetap dibayar saat NPT',
    value: '100%',
    source: 'Asumsi konservatif; bergantung kontrak',
  },
  { key: 'diesel', claim: 'Konsumsi diesel rig jack-up', value: '20 m³/hari', source: '(IPIECA, 2023)' },
  { key: 'ef', claim: 'Faktor emisi diesel', value: '2,44 kg CO₂/L', source: 'Nilai yang digunakan pada paper' },
  {
    key: 'npt30',
    claim: 'Porsi NPT terhadap anggaran konstruksi sumur',
    value: '>30%',
    source: '(Amadi-Echendu & Yakubu, 2015)',
  },
  {
    key: 'phe',
    claim: 'Produksi PHE semester I 2026',
    value: '935 ribu BOEPD, turun 10,10%',
    source: '(Katadata, 2026)',
  },
  { key: 'wells', claim: 'Sumur pengembangan PHE pada 2025', value: '886 sumur', source: '(ANTARA, 2026)' },
  { key: 'h2s10', claim: 'H₂S alarm umum', value: '10 ppm', source: '(OSHA)' },
  { key: 'h2s20', claim: 'H₂S setpoint detektor tetap', value: '20 ppm', source: '(BSEE)' },
  { key: 'h2s100', claim: 'H₂S IDLH', value: '100 ppm', source: '(NIOSH)' },
  {
    key: 'limits',
    claim: 'Batas kategori risiko Low/Medium/High/Critical',
    value: '25 / 50 / 75',
    source: 'Nilai awal, wajib dikalibrasi dengan data historis',
  },
  {
    key: 'scen',
    claim: 'Skenario penurunan p₂₃',
    value: '5 / 10 / 15%',
    source: 'Skenario ilustratif pada paper, bukan hasil ukur',
  },
  {
    key: 'h',
    claim: 'Horizon prediksi H dan interval',
    value: '120 menit, interval 15 menit',
    source: 'Asumsi awal aplikasi; dapat diatur pengguna',
  },
];
