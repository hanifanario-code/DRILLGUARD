import { EVENT_LABEL } from './classify';
import type { Interval, NptEvent, RiskCategory, StateId } from './types';
import { NPT_EVENTS, S2, S3 } from './types';

export const DISCLAIMER = 'Pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator.';

export interface DominantPattern {
  event: NptEvent | null;
  /** 'after_s2' = jenis S3 yang paling sering didahului S2; 'overall' = tidak ada S2→S3, pakai jenis S3 terbanyak */
  basis: 'after_s2' | 'overall' | null;
  afterS2: Record<NptEvent, number>;
  overall: Record<NptEvent, number>;
}

const zero = (): Record<NptEvent, number> => ({
  stuck_pipe: 0,
  lost_circulation: 0,
  equipment_failure: 0,
  npt_other: 0,
});

/** Menghitung kejadian NPT (awal episode S3) dan berapa yang didahului S2. */
export function dominantPattern(intervals: Interval[]): DominantPattern {
  const afterS2 = zero();
  const overall = zero();
  for (let t = 0; t < intervals.length; t++) {
    const cur = intervals[t];
    if (cur.state !== S3) continue;
    const prev = intervals[t - 1];
    if (prev && prev.state === S3) continue; // hanya awal episode
    const ev: NptEvent = (NPT_EVENTS as string[]).includes(cur.event) ? (cur.event as NptEvent) : 'npt_other';
    overall[ev]++;
    if (prev && prev.state === S2) afterS2[ev]++;
  }
  const pick = (r: Record<NptEvent, number>) => {
    let best: NptEvent | null = null;
    for (const e of NPT_EVENTS) if (r[e] > 0 && (best === null || r[e] > r[best])) best = e;
    return best;
  };
  const a = pick(afterS2);
  if (a) return { event: a, basis: 'after_s2', afterS2, overall };
  const o = pick(overall);
  return { event: o, basis: o ? 'overall' : null, afterS2, overall };
}

export interface Recommendation {
  event: NptEvent;
  title: string;
  actions: string[];
}

/** Rekomendasi berbasis aturan (paper 2.3.2). Tanpa AI generatif. */
export const RECOMMENDATIONS: Record<NptEvent, Recommendation> = {
  stuck_pipe: {
    event: 'stuck_pipe',
    title: 'Pola mengarah ke stuck pipe',
    actions: [
      'Evaluasi kondisi lubang sumur.',
      'Evaluasi parameter pengeboran: WOB, RPM, dan torsi.',
      'Tinjau prosedur penanganan stuck pipe yang berlaku.',
    ],
  },
  lost_circulation: {
    event: 'lost_circulation',
    title: 'Pola mengarah ke lost circulation',
    actions: [
      'Evaluasi indikasi kehilangan fluida pengeboran.',
      'Pantau tren tekanan pompa dan laju alir.',
    ],
  },
  equipment_failure: {
    event: 'equipment_failure',
    title: 'Pola mengarah ke kegagalan peralatan',
    actions: ['Lakukan pemeriksaan peralatan oleh tim drilling.'],
  },
  npt_other: {
    event: 'npt_other',
    title: 'Pola mengarah ke NPT lainnya',
    actions: ['Tinjau catatan kejadian NPT sebelumnya dan prosedur operasi yang berlaku.'],
  },
};

export interface NowContext {
  state: StateId;
  category: RiskCategory;
  ir: number;
  ttnMin: number;
  dominant: NptEvent | null;
  activeAlerts: number;
}

const CAT = ['Low', 'Medium', 'High', 'Critical'];

/** Kalimat "Apa yang harus dilakukan sekarang?" yang disusun dari aturan. */
export function nowAdvice(c: NowContext): { tone: RiskCategory; text: string } {
  const pattern = c.dominant ? EVENT_LABEL[c.dominant].toLowerCase() : null;
  const first = c.dominant ? RECOMMENDATIONS[c.dominant].actions[0].replace(/\.$/, '').toLowerCase() : null;
  if (c.state === S3)
    return {
      tone: 3,
      text: 'Operasi sedang NPT. Jalankan prosedur penanganan sesuai SOP operator dan catat aktivitas pemulihan di log.',
    };
  if (c.category >= 2)
    return {
      tone: c.category,
      text: `Risiko ${CAT[c.category]}: ${first ? `segera ${first}` : 'segera evaluasi parameter pengeboran terkini'}${
        pattern ? ` (pola dominan: ${pattern})` : ''
      }, lalu konfirmasi dengan drilling engineer.`,
    };
  if (c.category === 1)
    return {
      tone: 1,
      text: `Risiko Medium: pantau tren parameter lebih rapat${
        pattern ? ` dan waspadai pola ${pattern}` : ''
      }. ${c.activeAlerts > 0 ? `Tinjau ${c.activeAlerts} peringatan aktif.` : ''}`.trim(),
    };
  return {
    tone: 0,
    text:
      c.activeAlerts > 0
        ? `Risiko Low. Operasi berjalan normal; selesaikan tinjauan ${c.activeAlerts} peringatan yang masih aktif.`
        : 'Risiko Low. Operasi berjalan normal; lanjutkan pemantauan rutin.',
  };
}
