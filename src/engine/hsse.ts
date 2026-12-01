export type HsseLevel = 0 | 1 | 2; // aman, waspada, bahaya

export interface HsseInput {
  h2sPpm: number | null;
  lelPct: number | null;
  /** setpoint alarm %LEL dari operator (asumsi pengguna) */
  lelSetpoint: number | null;
  redZonePersons: number | null;
  /** personel di zona kuning (dari peta zona); opsional */
  yellowZonePersons?: number | null;
  ptwActive: boolean;
  windSpeed: number | null;
  /** batas angin operasi crane dari operator (asumsi pengguna), satuan sama dengan windSpeed */
  craneWindLimit: number | null;
}

export interface HsseCheck {
  key: string;
  label: string;
  level: HsseLevel;
  reason: string;
}

export const H2S_LIMITS = { alarm: 10, fixedSetpoint: 20, idlh: 100 };

/** Angin dianggap "waspada" saat mencapai 80% batas crane operator (asumsi aplikasi, dapat disesuaikan). */
export const WIND_CAUTION_RATIO = 0.8;

const WIND_LIMIT_MISSING = 'Batas angin crane belum diisi';

export function evaluateHsse(i: HsseInput): { level: HsseLevel; checks: HsseCheck[] } {
  const checks: HsseCheck[] = [];
  if (i.h2sPpm !== null) {
    const v = i.h2sPpm;
    if (v >= H2S_LIMITS.idlh)
      checks.push({ key: 'h2s', label: 'H₂S', level: 2, reason: `${v} ppm ≥ 100 ppm (IDLH, NIOSH)` });
    else if (v >= H2S_LIMITS.fixedSetpoint)
      checks.push({ key: 'h2s', label: 'H₂S', level: 2, reason: `${v} ppm ≥ 20 ppm (setpoint detektor tetap, BSEE)` });
    else if (v >= H2S_LIMITS.alarm)
      checks.push({ key: 'h2s', label: 'H₂S', level: 1, reason: `${v} ppm ≥ 10 ppm (alarm umum, OSHA)` });
    else checks.push({ key: 'h2s', label: 'H₂S', level: 0, reason: `${v} ppm < 10 ppm (di bawah alarm umum, OSHA)` });
  }
  if (i.lelPct !== null) {
    if (i.lelSetpoint === null)
      checks.push({ key: 'lel', label: 'Gas mudah terbakar', level: 1, reason: 'Setpoint %LEL operator belum diisi' });
    else if (i.lelPct >= i.lelSetpoint)
      checks.push({
        key: 'lel',
        label: 'Gas mudah terbakar',
        level: 2,
        reason: `${i.lelPct}% LEL ≥ setpoint operator ${i.lelSetpoint}% LEL`,
      });
    else
      checks.push({
        key: 'lel',
        label: 'Gas mudah terbakar',
        level: 0,
        reason: `${i.lelPct}% LEL < setpoint operator ${i.lelSetpoint}% LEL`,
      });
  }
  if (i.redZonePersons !== null) {
    const n = i.redZonePersons;
    if (n <= 0) checks.push({ key: 'red', label: 'Zona merah', level: 0, reason: 'Tidak ada personel di zona merah' });
    else if (i.ptwActive)
      checks.push({ key: 'red', label: 'Zona merah', level: 1, reason: `${n} personel di zona merah dengan PTW aktif` });
    else
      checks.push({ key: 'red', label: 'Zona merah', level: 2, reason: `${n} personel di zona merah tanpa PTW aktif` });
  }
  if (i.yellowZonePersons !== null && i.yellowZonePersons !== undefined) {
    const n = i.yellowZonePersons;
    checks.push(
      n <= 0
        ? { key: 'yellow', label: 'Zona kuning', level: 0, reason: 'Tidak ada personel di zona kuning' }
        : i.ptwActive
          ? { key: 'yellow', label: 'Zona kuning', level: 0, reason: `${n} personel di zona kuning dengan PTW aktif` }
          : { key: 'yellow', label: 'Zona kuning', level: 1, reason: `${n} personel di zona kuning tanpa PTW aktif` },
    );
  }
  if (i.windSpeed !== null) {
    if (i.craneWindLimit === null)
      checks.push({ key: 'wind', label: 'Angin & crane', level: 1, reason: WIND_LIMIT_MISSING });
    else if (i.windSpeed >= i.craneWindLimit)
      checks.push({
        key: 'wind',
        label: 'Angin & crane',
        level: 2,
        reason: `Angin ${i.windSpeed} ≥ batas crane ${i.craneWindLimit}: hentikan operasi angkat`,
      });
    else if (i.windSpeed >= WIND_CAUTION_RATIO * i.craneWindLimit)
      checks.push({
        key: 'wind',
        label: 'Angin & crane',
        level: 1,
        reason: `Angin ${i.windSpeed} ≥ ${Math.round(WIND_CAUTION_RATIO * 100)}% batas crane ${i.craneWindLimit}: siapkan penghentian operasi angkat`,
      });
    else
      checks.push({
        key: 'wind',
        label: 'Angin & crane',
        level: 0,
        reason: `Angin ${i.windSpeed} < batas crane ${i.craneWindLimit}`,
      });
  }
  const level = checks.reduce<HsseLevel>((m, c) => (c.level > m ? c.level : m), 0);
  return { level, checks };
}

export type IncidentKind = 'insiden' | 'near_miss' | 'kondisi_tidak_aman';
export type IncidentSeverity = 'rendah' | 'sedang' | 'tinggi';

export interface Incident {
  id: string;
  /** "YYYY-MM-DDTHH:mm" */
  time: string;
  kind: IncidentKind;
  severity: IncidentSeverity;
  location: string;
  description: string;
  action: string;
  status: 'terbuka' | 'ditutup';
}

export const INCIDENT_LABEL: Record<IncidentKind, string> = {
  insiden: 'Insiden',
  near_miss: 'Near miss',
  kondisi_tidak_aman: 'Kondisi tidak aman',
};

/** Kejadian yang masih terbuka ikut menentukan risiko HSSE; yang sudah ditutup tidak. */
export function incidentCheck(incidents: Incident[]): HsseCheck | null {
  const open = incidents.filter((i) => i.status === 'terbuka');
  if (incidents.length === 0) return null;
  if (open.length === 0)
    return { key: 'incident', label: 'Insiden & near miss', level: 0, reason: `${incidents.length} catatan, semuanya sudah ditutup` };
  const high = open.filter((i) => i.severity === 'tinggi').length;
  if (high > 0)
    return { key: 'incident', label: 'Insiden & near miss', level: 2, reason: `${high} kejadian keparahan tinggi masih terbuka` };
  return { key: 'incident', label: 'Insiden & near miss', level: 1, reason: `${open.length} kejadian masih terbuka dan perlu tindak lanjut` };
}

/**
 * Risiko HSSE = kondisi terburuk dari pembacaan lapangan dan kejadian terbuka.
 * Sengaja TIDAK memakai Indeks Risiko NPT: keduanya berkaitan tetapi mengukur hal berbeda.
 */
export function hsseRisk(input: HsseInput, incidents: Incident[]): { level: HsseLevel; checks: HsseCheck[] } {
  const base = evaluateHsse(input);
  const inc = incidentCheck(incidents);
  const checks = inc ? [...base.checks, inc] : base.checks;
  const level = checks.reduce<HsseLevel>((m, c) => (c.level > m ? c.level : m), 0);
  return { level, checks };
}

/** Rekomendasi pencegahan berbasis aturan untuk setiap pemeriksaan yang tidak aman. */
export function hsseRecommendations(checks: HsseCheck[]): { key: string; level: HsseLevel; text: string }[] {
  const out: { key: string; level: HsseLevel; text: string }[] = [];
  for (const c of checks) {
    if (c.level === 0) continue;
    const t =
      c.key === 'h2s'
        ? c.level === 2
          ? 'Hentikan pekerjaan di area terdampak dan arahkan personel ke titik kumpul aman sesuai prosedur H₂S operator.'
          : 'Pastikan detektor H₂S personal aktif, cek arah angin, dan siapkan jalur evakuasi sesuai prosedur H₂S operator.'
        : c.key === 'lel'
          ? c.level === 2
            ? 'Hentikan sumber penyulutan (hot work) dan lakukan ventilasi area sesuai prosedur gas mudah terbakar operator.'
            : 'Lengkapi setpoint alarm %LEL agar status gas mudah terbakar dapat dinilai.'
          : c.key === 'red'
            ? c.level === 2
              ? 'Keluarkan personel dari zona merah sampai Permit to Work diterbitkan.'
              : 'Batasi jumlah personel di zona merah dan pastikan pengawasan sesuai PTW.'
            : c.key === 'yellow'
              ? 'Pastikan personel di zona kuning berwenang, memakai APD lengkap, dan siap menjauh bila zona merah aktif.'
            : c.key === 'wind'
              ? c.level === 2
                ? 'Hentikan operasi angkat crane sampai angin di bawah batas operator.'
                : c.reason === WIND_LIMIT_MISSING
                  ? 'Lengkapi batas angin crane agar status operasi angkat dapat dinilai.'
                  : 'Siapkan penghentian operasi angkat crane dan pantau kecepatan angin; hentikan bila angin mencapai batas operator.'
              : c.key === 'incident'
                ? 'Tindak lanjuti kejadian yang masih terbuka: investigasi penyebab, tetapkan penanggung jawab, lalu tutup setelah tindakan selesai.'
                : '';
    if (t) out.push({ key: c.key, level: c.level, text: t });
  }
  return out;
}
