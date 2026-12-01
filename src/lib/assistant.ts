/**
 * Asisten DRILLGUARD berbasis aturan (tanpa AI generatif).
 * Pertanyaan dicocokkan ke "niat" lewat kata kunci, lalu dijawab dengan angka yang dihitung aplikasi.
 */
import type { Alert } from '../engine/alerts';
import { EVENT_LABEL } from '../engine/classify';
import { availableDays, dailySummary, dayStart } from '../engine/daily';
import { hsseRecommendations, hsseRisk, INCIDENT_LABEL, type HsseInput, type Incident } from '../engine/hsse';
import type { ModelParams, WellInfo } from '../engine/params';
import { nptByType, snapshotAt, type Analysis } from '../engine/pipeline';
import { nowAdvice, RECOMMENDATIONS } from '../engine/recommend';
import { nptRates } from '../engine/reward';
import { scenarioOutcome } from '../engine/scenario';
import { formatClock, formatDateTime } from '../engine/time';
import type { RiskCategory, StateId } from '../engine/types';
import { bearingLabel, DEFAULT_ZONES, distanceOf, validZones, zoneCounts, zoneOf, type Person, type ZoneConfig } from '../engine/zones';
import { co2, duration, liters, num, pct, prob, ttn, usd } from './format';
import { GLOSSARY } from './glossary';
import { RISK_META, STATE_META } from './meta';

export interface AssistantContext {
  a: Analysis;
  well: WellInfo;
  params: ModelParams;
  alertStatus: Record<string, { status: string }>;
  actions: { recKey?: string; status: string; outcome?: string }[];
  hsse: HsseInput;
  incidents: Incident[];
  personnel: Person[];
  zones?: ZoneConfig;
  /** 00:00 hari ini (waktu naif) */
  todayMs: number;
}

export interface AssistantReply {
  intent: string;
  /** baris jawaban; baris diawali "• " ditampilkan sebagai butir */
  lines: string[];
  links?: { label: string; to: string }[];
  suggestions?: string[];
}

const DAY = 86400000;
const S = (s: StateId) => `${STATE_META[s].code} ${STATE_META[s].name}`;
const CAT = (c: RiskCategory) => RISK_META[c].name;
const norm = (q: string) =>
  q
    .toLowerCase()
    .replace(/[₂]/g, '2')
    .replace(/[₃]/g, '3')
    .replace(/[^\p{L}\p{N}%/.,\s→>-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const has = (q: string, words: string[]) => words.some((w) => q.includes(w));
/** Kata pendek dicocokkan sebagai kata utuh agar "ir" tidak cocok dengan "terakhir". */
const hasWord = (q: string, words: string[]) => words.some((w) => new RegExp(`(^|\\s)${w}(\\s|$|[?.,!])`).test(q));

const SUGGEST = [
  'Bagaimana kondisi sekarang?',
  'Kenapa risikonya segitu?',
  'Apa yang harus dilakukan?',
  'Ringkasan hari terakhir',
  'Berapa orang di zona merah?',
  'Kalau p23 turun 15%, hemat berapa?',
];

const NO_DATA: AssistantReply = {
  intent: 'no_data',
  lines: ['Belum ada log operasi di akun ini, jadi saya belum bisa menjawab dengan angka.', 'Isi atau impor log di Data & Model terlebih dahulu.'],
  links: [{ label: 'Buka Data & Model', to: '/data?tab=log' }],
};

const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

/** Mengambil tanggal dari teks: "11/01", "11/01/2026", "11 januari 2026". */
export function parseDateFromText(q: string, fallbackYear: number): number | null {
  let m = q.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : fallbackYear;
    return Date.UTC(y, +m[2] - 1, +m[1]);
  }
  m = q.match(/\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+(\d{4}))?/);
  if (m) return Date.UTC(m[3] ? +m[3] : fallbackYear, MONTHS.indexOf(m[2]), +m[1]);
  return null;
}

function activeAlerts(ctx: AssistantContext): Alert[] {
  return ctx.a.alerts.filter((x) => ctx.alertStatus[x.id]?.status !== 'resolved');
}

// ---------- jawaban per niat ----------

function status(ctx: AssistantContext): AssistantReply {
  const a = ctx.a;
  const s = snapshotAt(a, a.intervals.length - 1);
  const H = duration(a.H * a.intervalMin);
  return {
    intent: 'status',
    lines: [
      `Kondisi terakhir (${formatDateTime(a.intervals[a.intervals.length - 1].timeMs)}) di ${ctx.well.name || 'sumur aktif'}:`,
      `• Status operasi: ${S(s.state)}.`,
      `• Indeks Risiko NPT: ${num(s.ir, 1)} (${CAT(s.category as RiskCategory)}), artinya peluang NPT dalam ${H} ke depan sekitar ${pct(s.ir, 0)}.`,
      `• Perkiraan waktu menuju NPT: ${ttn(s.ttnMin)}.`,
      s.rop !== null ? `• ROP terakhir ${num(s.rop, 1)} m/jam${s.depth !== null ? `, kedalaman ${num(s.depth, 1)} m` : ''}.` : '',
      `• Peringatan aktif: ${activeAlerts(ctx).length}.`,
    ].filter(Boolean),
    links: [{ label: 'Buka Dashboard', to: '/dashboard' }],
    suggestions: ['Kenapa risikonya segitu?', 'Apa yang harus dilakukan?'],
  };
}

function why(ctx: AssistantContext): AssistantReply {
  const a = ctx.a;
  const last = a.intervals[a.intervals.length - 1];
  const s = last.state;
  const row = a.classified[last.rowIndex];
  const P = a.model.P;
  const snap = snapshotAt(a, a.intervals.length - 1);
  const out = P[s]
    .map((p, j) => ({ p, j }))
    .filter((x) => x.p > 0)
    .sort((x, y) => y.p - x.p)
    .map((x) => `${x.j === s ? 'bertahan' : `ke ${STATE_META[x.j as StateId].code}`} ${prob(x.p)}`)
    .join(', ');
  const lastAlert = a.alerts[a.alerts.length - 1];
  return {
    intent: 'why',
    lines: [
      `IR saat ini ${num(snap.ir, 1)} (${CAT(snap.category as RiskCategory)}) dihitung dari status ${S(s)} dan pola perpindahan di data.`,
      `• Dari ${STATE_META[s].code}, peluang per interval: ${out || 'belum ada perpindahan (data belum cukup)'}.`,
      `• Dari S2 (abnormal), peluang langsung ke NPT ${prob(P[1][2])} per interval; inilah jalur utama menuju NPT.`,
      `• Status saat ini ditetapkan karena: ${row?.reasons.join('; ') ?? '—'}.`,
      lastAlert
        ? `• Peringatan terakhir terbit ${formatDateTime(lastAlert.timeMs)} saat ${STATE_META[lastAlert.prevState].code} → ${STATE_META[lastAlert.state].code} (IR ${num(lastAlert.ir, 1)}, ${lastAlert.trigger === 'category' ? 'kategori naik' : 'IR naik saat pindah status'}).`
        : '• Belum ada peringatan yang terbit.',
      'Rincian rumus langkah demi langkah ada di NPT Prediction → Proses perhitungan.',
    ],
    links: [{ label: 'Lihat proses perhitungan', to: '/prediksi' }],
    suggestions: ['Apa itu MFPT?', 'Apa yang harus dilakukan?'],
  };
}

function ttnReply(ctx: AssistantContext): AssistantReply {
  const a = ctx.a;
  const s = snapshotAt(a, a.intervals.length - 1);
  const m = a.mfptSteps;
  const f = (v: number) => (Number.isFinite(v) ? duration(v * a.intervalMin) : '∞ (tidak tercapai)');
  return {
    intent: 'ttn',
    lines: [
      s.state === 2
        ? 'Operasi sedang NPT sekarang. Setelah kembali beroperasi, perkiraan rata-rata waktu menuju NPT berikutnya:'
        : `Dari status ${S(s.state)}, perkiraan rata-rata waktu menuju NPT: ${ttn(s.ttnMin)}.`,
      `• Dari S1: ${f(m[0])}  • Dari S2: ${f(m[1])}  • Dari S4: ${f(m[3])}.`,
      'Ini nilai rata-rata (MFPT), bukan jadwal pasti; NPT bisa terjadi lebih cepat atau lebih lambat.',
    ],
    links: [{ label: 'NPT Prediction', to: '/prediksi' }],
  };
}

function advice(ctx: AssistantContext): AssistantReply {
  const a = ctx.a;
  const s = snapshotAt(a, a.intervals.length - 1);
  const adv = nowAdvice({ state: s.state, category: s.category as RiskCategory, ir: s.ir, ttnMin: s.ttnMin, dominant: a.dominant.event, activeAlerts: activeAlerts(ctx).length });
  const lines = [adv.text];
  if (a.dominant.event) {
    const rec = RECOMMENDATIONS[a.dominant.event];
    lines.push(`Pola dominan di data: ${EVENT_LABEL[a.dominant.event].toLowerCase()}${a.dominant.basis === 'after_s2' ? ' (paling sering didahului S2)' : ''}. Rekomendasi:`);
    rec.actions.forEach((x) => lines.push(`• ${x}`));
    const linked = ctx.actions.filter((x) => x.recKey === a.dominant.event);
    lines.push(linked.length ? `Sudah ada ${linked.length} tindakan tercatat untuk pola ini (${linked.filter((x) => x.status === 'Selesai').length} selesai).` : 'Belum ada tindakan yang dicatat untuk pola ini.');
  }
  lines.push('Catatan: pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator.');
  return { intent: 'advice', lines, links: [{ label: 'Catat tindakan', to: '/mitigasi' }], suggestions: ['Peringatan apa saja yang aktif?'] };
}

function alertsReply(ctx: AssistantContext): AssistantReply {
  const act = activeAlerts(ctx);
  const by = [0, 0, 0, 0];
  act.forEach((x) => by[x.category]++);
  const lines = [`Ada ${ctx.a.alerts.length} peringatan terbit; ${act.length} masih belum diselesaikan.`];
  if (act.length)
    lines.push(
      `• Per tingkat: ${([3, 2, 1, 0] as RiskCategory[])
        .filter((k) => by[k])
        .map((k) => `${CAT(k)} ${by[k]}`)
        .join(', ')}.`,
    );
  act
    .slice(-3)
    .reverse()
    .forEach((x) => lines.push(`• ${formatDateTime(x.timeMs)}: ${STATE_META[x.prevState].code} → ${STATE_META[x.state].code}, IR ${num(x.ir, 1)} (${CAT(x.category)}).`));
  return { intent: 'alerts', lines, links: [{ label: 'Buka Early Warning', to: '/peringatan' }] };
}

function nptHistory(ctx: AssistantContext): AssistantReply {
  const a = ctx.a;
  const s = snapshotAt(a, a.intervals.length - 1);
  const types = nptByType(a);
  const total = s.stateMinutes.reduce((x, y) => x + y, 0);
  const lines = [
    `Total NPT tercatat ${duration(s.stateMinutes[2])} dari ${duration(total)} operasi (${pct((100 * s.stateMinutes[2]) / (total || 1))}).`,
    ...types.map((t) => `• ${EVENT_LABEL[t.event]}: ${duration(t.minutes)} dalam ${t.episodes} episode.`),
    `Estimasi kerugian ${usd(s.lossUsd)}, diesel ${liters(s.dieselL)}, emisi ${co2(s.co2Kg)} (tarif ${usd(ctx.params.rigRate)}/hari, ${ctx.params.nptPaidPct}% dibayar saat NPT).`,
  ];
  return { intent: 'npt', lines, links: [{ label: 'Lihat Dashboard', to: '/dashboard' }], suggestions: ['Kalau durasi NPT turun 20%, hemat berapa?'] };
}

function daily(ctx: AssistantContext, q: string): AssistantReply {
  const a = ctx.a;
  const days = availableDays(a);
  const lastDay = days[days.length - 1];
  const year = new Date(lastDay).getUTCFullYear();
  let day: number | null = parseDateFromText(q, year);
  let note = '';
  if (day === null) {
    if (has(q, ['kemarin'])) day = ctx.todayMs - DAY;
    else if (has(q, ['hari ini', 'sekarang'])) day = ctx.todayMs;
    else day = lastDay;
  }
  day = dayStart(day);
  if (!days.includes(day)) {
    note = `Tidak ada log untuk ${formatDateTime(day).slice(0, 10)}. `;
    day = lastDay;
    note += `Saya tampilkan hari terakhir yang ada datanya (${formatDateTime(day).slice(0, 10)}).`;
  }
  const s = dailySummary(a, day);
  const lines = [
    ...(note ? [note] : []),
    `Ringkasan ${formatDateTime(day).slice(0, 10)} (${duration(s.minutes)} tercatat):`,
    `• Porsi waktu: normal ${duration(s.stateMinutes[0])}, abnormal ${duration(s.stateMinutes[1])}, NPT ${duration(s.stateMinutes[2])}, pemulihan ${duration(s.stateMinutes[3])}.`,
    s.nptByType.length ? `• NPT per jenis: ${s.nptByType.map((t) => `${EVENT_LABEL[t.event].toLowerCase()} ${duration(t.minutes)}`).join(', ')}.` : '• Tidak ada NPT pada hari ini.',
    `• Kerugian ${usd(s.lossUsd)}, diesel ${liters(s.dieselL)}, ${co2(s.co2Kg)}.`,
    s.irMax ? `• IR tertinggi ${num(s.irMax.ir, 1)} (${CAT(s.irMax.category)}) pukul ${formatClock(s.irMax.timeMs)}; ${s.alerts.length} peringatan terbit.` : '',
    s.depthStart !== null && s.depthEnd !== null ? `• Kedalaman ${num(s.depthStart, 0)} → ${num(s.depthEnd, 0)} m (${num(s.depthEnd - s.depthStart, 1)} m).` : '',
  ].filter(Boolean);
  return { intent: 'daily', lines, links: [{ label: 'Ringkasan harian di Dashboard', to: '/dashboard' }] };
}

function scenario(ctx: AssistantContext, q: string): AssistantReply {
  const a = ctx.a;
  const pcts = [...q.matchAll(/(\d{1,2})\s*%/g)].map((m) => +m[1]);
  const mentionsDur = has(q, ['durasi', 'lama', 'singkat', 'cepat']);
  const mentionsP = has(q, ['p23', 's2', 'abnormal', 'transisi', 'peluang']);
  let r = 0;
  let d = 0;
  if (pcts.length >= 2) {
    r = pcts[0];
    d = pcts[1];
  } else if (pcts.length === 1) {
    if (mentionsDur && !mentionsP) d = pcts[0];
    else r = pcts[0];
  } else {
    r = 10;
    d = 20;
  }
  const steps = ctx.well.planDays ? Math.round((ctx.well.planDays * 1440) / a.intervalMin) : a.intervals.length;
  const rates = nptRates(
    { rigRate: ctx.params.rigRate, nptPaidFraction: ctx.params.nptPaidPct / 100, dieselM3PerDay: ctx.params.dieselM3PerDay, emissionFactor: ctx.params.emissionFactor },
    a.intervalMin,
  );
  const base = scenarioOutcome(a.model.P, 0, 0, a.H, steps, rates);
  const mit = scenarioOutcome(a.model.P, r / 100, d / 100, a.H, steps, rates);
  return {
    intent: 'scenario',
    lines: [
      `Skenario: peluang S2 → S3 turun ${r}%, durasi NPT dipersingkat ${d}% (asumsi), dihitung untuk ${duration(steps * a.intervalMin)}.`,
      `• p₂₃: ${prob(base.P[1][2])} → ${prob(mit.P[1][2])}; IR dari S2: ${num(base.irFromS2, 1)} → ${num(mit.irFromS2, 1)}.`,
      `• NPT harapan: ${duration(base.nptIntervals * a.intervalMin)} → ${duration(mit.nptIntervals * a.intervalMin)}.`,
      `• Potensi hemat ${usd(base.costUsd - mit.costUsd)}, diesel dihindari ${liters(base.dieselL - mit.dieselL)}, CO₂ dihindari ${co2(base.co2Kg - mit.co2Kg)}.`,
      'Ini estimasi skenario, bukan penghematan aktual sebelum diuji di lapangan.',
    ],
    links: [{ label: 'Buka Scenario & Impact', to: '/dampak' }],
  };
}

function hsseReply(ctx: AssistantContext): AssistantReply {
  const z = ctx.zones && validZones(ctx.zones) ? ctx.zones : DEFAULT_ZONES;
  const zc = zoneCounts(ctx.personnel, z);
  const input: HsseInput = { ...ctx.hsse, redZonePersons: ctx.personnel.length ? zc.merah : null, yellowZonePersons: ctx.personnel.length ? zc.kuning : null };
  const res = hsseRisk(input, ctx.incidents);
  const lvl = ['Aman', 'Waspada', 'Bahaya'][res.level];
  if (res.checks.length === 0)
    return {
      intent: 'hsse',
      lines: ['Risiko HSSE belum bisa dinilai: belum ada pembacaan gas/angin, personel di peta zona, atau catatan insiden.'],
      links: [{ label: 'Buka HSSE Monitoring', to: '/hsse' }],
    };
  const lines = [`Tingkat risiko HSSE: ${lvl} (dinilai terpisah dari Indeks Risiko NPT).`, ...res.checks.map((c) => `• ${c.label}: ${['aman', 'waspada', 'bahaya'][c.level]}, ${c.reason}.`)];
  const recs = hsseRecommendations(res.checks);
  if (recs.length) {
    lines.push('Tindakan pencegahan:');
    recs.forEach((r) => lines.push(`• ${r.text}`));
  }
  return { intent: 'hsse', lines, links: [{ label: 'Buka HSSE Monitoring', to: '/hsse' }], suggestions: ['Berapa orang di zona merah?'] };
}

function zonesReply(ctx: AssistantContext): AssistantReply {
  const z = ctx.zones && validZones(ctx.zones) ? ctx.zones : DEFAULT_ZONES;
  if (ctx.personnel.length === 0)
    return { intent: 'zones', lines: ['Belum ada personel di peta zona. Tambahkan posisi personel di HSSE Monitoring → Peta zona personel.'], links: [{ label: 'Buka peta zona', to: '/hsse' }] };
  const zc = zoneCounts(ctx.personnel, z);
  const inRed = ctx.personnel.filter((p) => zoneOf(p, z) === 'merah');
  const inYellow = ctx.personnel.filter((p) => zoneOf(p, z) === 'kuning');
  const lines = [
    `${ctx.personnel.length} personel di sekitar pusat: ${zc.merah} di zona merah (≤ ${z.red} m), ${zc.kuning} di zona kuning (≤ ${z.yellow} m), ${zc.hijau} di zona hijau${zc.luar ? `, ${zc.luar} di luar jangkauan` : ''}.`,
    ...inRed.map((p) => `• Zona merah: ${p.name}${p.role ? ` (${p.role})` : ''}, ${num(distanceOf(p), 1)} m ke arah ${bearingLabel(p)}.`),
    ...inYellow.map((p) => `• Zona kuning: ${p.name}${p.role ? ` (${p.role})` : ''}, ${num(distanceOf(p), 1)} m ke arah ${bearingLabel(p)}.`),
    zc.merah ? (ctx.hsse.ptwActive ? 'PTW aktif: tetap batasi dan awasi personel di zona merah.' : 'PTW tidak aktif: keluarkan personel dari zona merah sampai PTW diterbitkan.') : 'Tidak ada personel di zona merah.',
  ];
  return { intent: 'zones', lines, links: [{ label: 'Buka peta zona', to: '/hsse' }] };
}

function incidentsReply(ctx: AssistantContext): AssistantReply {
  const open = ctx.incidents.filter((i) => i.status === 'terbuka');
  if (!ctx.incidents.length) return { intent: 'incidents', lines: ['Belum ada insiden atau near miss yang dicatat.'], links: [{ label: 'Catat kejadian', to: '/hsse' }] };
  return {
    intent: 'incidents',
    lines: [
      `${ctx.incidents.length} kejadian tercatat, ${open.length} masih terbuka.`,
      ...open.slice(0, 4).map((i) => `• ${i.time.replace('T', ' ')}: ${INCIDENT_LABEL[i.kind]} (${i.severity}) ${i.location ? `di ${i.location}` : ''} ${i.description}`.trim()),
    ],
    links: [{ label: 'Buka HSSE Monitoring', to: '/hsse' }],
  };
}

function validation(ctx: AssistantContext): AssistantReply {
  const v = ctx.a.validation;
  if (!v.ok) return { intent: 'validation', lines: [v.message ?? 'Validasi belum bisa dihitung.'], links: [{ label: 'Actual vs Predicted', to: '/evaluasi' }] };
  const p = (x: number | null) => (x === null ? '—' : pct(x * 100));
  return {
    intent: 'validation',
    lines: [
      `Hasil uji pada 20% data terakhir (${v.points.length} titik, horizon ${duration(ctx.a.H * ctx.a.intervalMin)}):`,
      `• Accuracy ${p(v.accuracy)}, Precision ${p(v.precision)}, Recall ${p(v.recall)}, F1 ${v.f1 === null ? '—' : num(v.f1, 2)}.`,
      `• Brier score ${v.brier === null ? '—' : num(v.brier, 3)}; MAE waktu ke NPT ${v.maeMin === null ? '—' : duration(v.maeMin)}.`,
      `• ${v.confusion.tp} NPT tertangkap, ${v.confusion.fn} terlewat, ${v.confusion.fp} peringatan palsu.`,
      'Recall paling diutamakan karena tujuan sistem adalah tidak melewatkan NPT.',
    ],
    links: [{ label: 'Buka Actual vs Predicted', to: '/evaluasi' }],
  };
}

function transition(ctx: AssistantContext, q: string): AssistantReply {
  const P = ctx.a.model.P;
  const m = q.match(/s\s*([1-4])\s*(?:ke|→|->|>|menuju)\s*s\s*([1-4])/) ?? q.match(/p\s*([1-4])([1-4])/);
  if (m) {
    const i = +m[1] - 1;
    const j = +m[2] - 1;
    const n = ctx.a.model.counts[i][j];
    const tot = ctx.a.model.rowTotals[i];
    return {
      intent: 'transition',
      lines: [`Peluang S${i + 1} → S${j + 1} per interval ${ctx.a.intervalMin} menit = ${prob(P[i][j])} (${n} dari ${tot} perpindahan yang keluar dari S${i + 1}).`],
      links: [{ label: 'Lihat matriks', to: '/prediksi' }],
    };
  }
  return {
    intent: 'transition',
    lines: ['Matriks peluang perpindahan (per interval):', ...P.map((row, i) => `• Dari S${i + 1}: ${row.map((v, j) => `S${j + 1} ${prob(v)}`).join(', ')}`)],
    links: [{ label: 'Lihat diagram Markov', to: '/prediksi' }],
  };
}

const TERMS: [string[], string][] = [
  [['rop', 'laju penetrasi'], 'rop'],
  [['wob', 'weight on bit'], 'wob'],
  [['rpm'], 'rpm'],
  [['torsi', 'torque'], 'torque'],
  [['tekanan pompa', 'pump pressure', 'spp'], 'pump'],
  [['laju alir', 'flow'], 'flow'],
  [['mfpt', 'first passage'], 'mfpt'],
  [['markov'], 'markov'],
  [['indeks risiko', 'risk index', ' ir '], 'ir'],
  [['horizon'], 'horizon'],
  [['reward', 'mrm'], 'mrm'],
  [['recall'], 'recall'],
  [['precision', 'presisi'], 'precision'],
  [['brier'], 'brier'],
  [['npt', 'non-productive', 'non productive'], 'npt'],
];

function define(q: string): AssistantReply | null {
  const st = q.match(/\bs([1-4])\b/);
  if (st && has(q, ['apa itu', 'arti', 'maksud', 'definisi'])) {
    const s = (+st[1] - 1) as StateId;
    const defs = ['operasi pengeboran berlangsung normal dan produktif', 'terjadi penyimpangan parameter atau penurunan kinerja yang berpotensi menimbulkan NPT', 'operasi terganggu sehingga tidak ada kemajuan pengeboran', 'tahap penanganan gangguan dan pemulihan sebelum kembali normal'];
    return { intent: 'define', lines: [`${S(s)}: ${defs[s]}.`], links: [{ label: 'Panduan', to: '/panduan' }] };
  }
  const padded = ` ${q} `;
  for (const [keys, k] of TERMS) {
    if (keys.some((w) => padded.includes(w))) {
      const g = GLOSSARY[k];
      return { intent: 'define', lines: [`${g.term}: ${g.plain}`], links: [{ label: 'Glosarium di Panduan', to: '/panduan' }] };
    }
  }
  return null;
}

function help(): AssistantReply {
  return {
    intent: 'help',
    lines: [
      'Saya Asisten DRILLGUARD berbasis aturan: jawaban disusun dari data dan rumus aplikasi, tanpa AI generatif. Saya bisa menjawab tentang:',
      '• Kondisi & risiko saat ini, alasannya, dan waktu menuju NPT',
      '• Rekomendasi tindakan dan peringatan aktif',
      '• Riwayat NPT, kerugian, diesel, CO₂, dan ringkasan per tanggal',
      '• Simulasi skenario (mis. "p23 turun 15%", "durasi NPT turun 20%")',
      '• HSSE: tingkat risiko, gas, personel per zona, insiden',
      '• Performa model (accuracy, recall, dll.) dan arti istilah',
    ],
    suggestions: SUGGEST,
  };
}

/** Pilih niat dan susun jawaban. */
export function answer(question: string, ctx: AssistantContext): AssistantReply {
  const q = norm(question);
  if (!q || hasWord(q, ['halo', 'hai', 'hello', 'help', 'menu']) || has(q, ['bantuan', 'bisa apa', 'kamu siapa'])) return help();

  if (has(q, ['apa itu', 'artinya', 'arti ', 'maksud', 'definisi', 'jelaskan istilah'])) {
    const d = define(q);
    if (d) return d;
  }

  // Niat HSSE tidak butuh log operasi
  if (has(q, ['zona', 'red zone', 'orang', 'personel', 'pekerja', 'kru'])) return zonesReply(ctx);
  if (has(q, ['insiden', 'near miss', 'kecelakaan', 'kejadian tidak aman'])) return incidentsReply(ctx);
  if (has(q, ['hsse', 'keselamatan', 'h2s', 'angin', 'crane', 'bahaya']) || hasWord(q, ['gas', 'lel'])) return hsseReply(ctx);

  if (!ctx.a.hasData) {
    const d = define(q);
    return d ?? NO_DATA;
  }

  if (has(q, ['skenario', 'simulasi', 'kalau', 'jika', 'andai', 'hemat', 'penghematan'])) return scenario(ctx, q);
  if (/\d{1,2}[/-]\d{1,2}/.test(q) || has(q, ['hari ini', 'kemarin', 'harian', 'tanggal', 'hari terakhir', ...MONTHS])) return daily(ctx, q);
  if (has(q, ['akurasi', 'accuracy', 'recall', 'precision', 'presisi', 'brier', 'validasi', 'performa', 'akurat', 'evaluasi']) || hasWord(q, ['f1', 'mae'])) return validation(ctx);
  if (has(q, ['peluang', 'transisi', 'matriks', 'p23', 'p12', 'p21', 'p33']) || /s[1-4]\s*(ke|→|->|>|menuju)\s*s[1-4]/.test(q)) return transition(ctx, q);
  if (has(q, ['kenapa', 'mengapa', 'penyebab', 'alasan']) || hasWord(q, ['kok'])) return why(ctx);
  if (has(q, ['apa yang harus', 'harus apa', 'rekomendasi', 'saran', 'mitigasi', 'tindakan', 'langkah', 'solusi'])) return advice(ctx);
  if (has(q, ['peringatan', 'alert', 'alarm'])) return alertsReply(ctx);
  if (has(q, ['kapan', 'berapa lama', 'waktu ke npt', 'waktu menuju', 'mfpt', 'time to'])) return ttnReply(ctx);
  if (has(q, ['kerugian', 'biaya', 'rugi', 'diesel', 'co2', 'emisi', 'karbon', 'riwayat npt', 'total npt', 'berapa npt', 'npt'])) return nptHistory(ctx);
  if (has(q, ['kondisi', 'status', 'sekarang', 'saat ini', 'risiko', 'indeks', 'kedalaman']) || hasWord(q, ['ir', 'rop'])) return status(ctx);

  const d = define(q);
  if (d) return d;
  return {
    intent: 'unknown',
    lines: ['Maaf, saya belum mengerti pertanyaan itu. Saya asisten berbasis aturan, jadi coba gunakan kata kunci seperti contoh di bawah.'],
    suggestions: SUGGEST,
  };
}
