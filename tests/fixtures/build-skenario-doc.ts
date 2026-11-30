// Menyusun SKENARIO_UJI.md dari hasil aplikasi sendiri (angka & jawaban RBES nyata).
// Jalankan: npx vite-node tests/fixtures/build-skenario-doc.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { analyze, DEFAULT_PARAMS, DEFAULT_WELL, snapshotAt, type HsseInput, type Incident } from '../../src/engine';
import { EVENT_LABEL } from '../../src/engine/classify';
import type { Person } from '../../src/engine/zones';
import { answer, type AssistantContext } from '../../src/lib/assistant';
import { duration, num, pct } from '../../src/lib/format';
import { parseCsvText } from '../../src/lib/io';

const HSSE0: HsseInput = { h2sPpm: null, lelPct: null, lelSetpoint: null, redZonePersons: null, ptwActive: false, windSpeed: null, craneWindLimit: null };
const P = (name: string, x: number, y: number, role = ''): Person => ({ id: name, name, role, x, y });
const INC = (severity: Incident['severity'], description: string): Incident => ({ id: description, time: '2026-01-01T08:00', kind: 'near_miss', severity, location: 'rig floor', description, action: '', status: 'terbuka' });

interface Case {
  file: string;
  title: string;
  story: string;
  tests: string;
  hsse: HsseInput;
  hsseSteps: string[];
  personnel: Person[];
  incidents: Incident[];
}

const CASES: Case[] = [
  {
    file: 'skenario1_stuck_pipe',
    title: 'Skenario 1 — Stuck pipe dominan (gejala torsi naik)',
    story: 'Lima kali stuck pipe, masing-masing didahului 1–2 jam torsi naik 28–40% dan ROP turun; satu lost circulation; dua kali ROP turun tanpa berlanjut NPT.',
    tests: 'Klasifikasi S2 dari torsi, pola dominan stuck pipe "didahului S2", rekomendasi WOB/RPM/torsi, recall cukup baik.',
    hsse: { ...HSSE0, h2sPpm: 5, ptwActive: true },
    hsseSteps: ['H₂S = 5 ppm', 'Centang PTW aktif', 'Peta zona: Budi (roughneck) ±5 m timur laut, Sari ±30 m selatan'],
    personnel: [P('Budi', 4, 3, 'roughneck'), P('Sari', 0, -30)],
    incidents: [],
  },
  {
    file: 'skenario2_operasi_lancar',
    title: 'Skenario 2 — Operasi lancar tanpa NPT',
    story: 'Tiga hari drilling normal dengan tiga kali ROP turun sesaat; tidak ada NPT sama sekali.',
    tests: 'Kasus tepi: S3 tidak pernah muncul → baris S3 & S4 "data belum cukup", MFPT ∞, IR 0, tidak ada peringatan, precision/recall tidak bisa dihitung.',
    hsse: { ...HSSE0, h2sPpm: 0 },
    hsseSteps: ['H₂S = 0 ppm', 'Peta zona: dua personel di zona hijau (±30–36 m)'],
    personnel: [P('A', 30, 0), P('B', -35, 10)],
    incidents: [],
  },
  {
    file: 'skenario3_peralatan_mendadak',
    title: 'Skenario 3 — Kegagalan peralatan mendadak (tanpa gejala)',
    story: 'Enam kegagalan peralatan langsung dari kondisi normal tanpa gejala S2; empat kali ROP turun yang tidak berlanjut NPT.',
    tests: 'Batas model: p₂₃ = 0 sehingga peringatan dini tidak bisa menangkap NPT (recall 0%); pola dominan diambil dari keseluruhan NPT.',
    hsse: { ...HSSE0, windSpeed: 40, craneWindLimit: 35 },
    hsseSteps: ['Kecepatan angin = 40, batas angin crane = 35', 'Catat 1 near miss keparahan sedang (status terbuka)'],
    personnel: [],
    incidents: [INC('sedang', 'Beban crane berayun')],
  },
  {
    file: 'skenario4_kritis_sedang_npt',
    title: 'Skenario 4 — Kritis: lost circulation berulang, data tidak rapi, sedang NPT',
    story: 'Delapan lost circulation panjang (3–8 jam) dengan gejala tekanan pompa & laju alir turun; ada status manual S2 dan S3, kolom WOB/RPM kosong di beberapa baris, tanggal format DD/MM/YYYY; data berakhir saat NPT masih berlangsung.',
    tests: 'Status manual mengalahkan aturan, kolom kosong diabaikan, parser tanggal Indonesia, kondisi "sedang NPT" (IR 100, waktu ke NPT 0), banyak peringatan.',
    hsse: { ...HSSE0, h2sPpm: 25 },
    hsseSteps: ['H₂S = 25 ppm', 'PTW tidak aktif', 'Peta zona: X & Y di zona merah (±3–6 m), Z di zona kuning (±15 m)', 'Catat 1 near miss keparahan tinggi (terbuka)'],
    personnel: [P('X', 2, 2), P('Y', -3, 5), P('Z', 15, 0)],
    incidents: [INC('tinggi', 'Pipa hampir jatuh saat penyambungan')],
  },
];

const QUESTIONS = [
  'Bagaimana kondisi sekarang?',
  'Kenapa risikonya segitu?',
  'Apa yang harus dilakukan?',
  'Kapan NPT berikutnya?',
  'Berapa total kerugian NPT?',
  'Ringkasan hari terakhir',
  'Kalau p23 turun 15%, hemat berapa?',
  'Berapa peluang S2 ke S3?',
  'Berapa recall modelnya?',
  'Bagaimana kondisi HSSE?',
  'Berapa orang di zona merah?',
  'Apa itu MFPT?',
];

const out: string[] = [
  '# Skenario uji DRILLGUARD + RBES',
  '',
  'Empat dataset **uji sintetis** untuk mencoba seluruh fitur aplikasi dan RBES (Asisten DRILLGUARD berbasis aturan). Bukan data lapangan.',
  'Parameter drilling normal memakai rata-rata Riazi et al. (2022) ±5%; susunan kejadian tiap skenario adalah rancangan uji (asumsi).',
  'Isi dokumen ini dihasilkan otomatis dari aplikasi (`npx vite-node tests/fixtures/build-skenario-doc.ts`), jadi angka dan jawaban sama dengan yang tampil di layar.',
  '',
  '## Cara memakai',
  '',
  '1. Login, buka **Data & Model → Log operasi → Pilih file**, impor salah satu file `.csv` atau `.xlsx`, pilih **Ganti seluruh log**.',
  '2. Untuk menguji HSSE, isi data di halaman **HSSE Monitoring** sesuai langkah tiap skenario (data HSSE tidak ada di file log).',
  '3. Buka tombol **Asisten** di kanan bawah dan ajukan pertanyaan uji. Bandingkan dengan jawaban yang diharapkan di bawah.',
  '4. Untuk mengembalikan data contoh utama, impor lagi `data_literatur_8half.csv`.',
  '',
  '| Skenario | File | Yang diuji |',
  '|---|---|---|',
  ...CASES.map((c) => `| ${c.title.split(' — ')[0]} | \`${c.file}.csv\` / \`.xlsx\` | ${c.tests} |`),
  '',
];

for (const c of CASES) {
  const r = parseCsvText(readFileSync(`tests/fixtures/${c.file}.csv`, 'utf8'), 'w');
  const a = analyze(r.rows, DEFAULT_PARAMS, 'w');
  const s = snapshotAt(a, a.intervals.length - 1);
  const v = a.validation;
  const total = s.stateMinutes.reduce((x, y) => x + y, 0);
  const ctx: AssistantContext = {
    a,
    well: { ...DEFAULT_WELL, name: c.file },
    params: DEFAULT_PARAMS,
    alertStatus: {},
    actions: [],
    hsse: c.hsse,
    incidents: c.incidents,
    personnel: c.personnel,
    todayMs: Date.UTC(2026, 10, 29),
  };
  const f = (x: number | null) => (x === null ? '—' : pct(x * 100, 0));
  out.push(`## ${c.title}`, '', `**Cerita data:** ${c.story}`, '', `**Yang diuji:** ${c.tests}`, '');
  out.push('**Hasil yang diharapkan di aplikasi:**', '');
  out.push(
    `- ${r.rows.length} baris log → ${a.intervals.length} interval (${duration(total)}).`,
    `- Porsi waktu: S1 ${pct((100 * s.stateMinutes[0]) / total, 0)}, S2 ${pct((100 * s.stateMinutes[1]) / total, 0)}, S3 ${pct((100 * s.stateMinutes[2]) / total, 0)}, S4 ${pct((100 * s.stateMinutes[3]) / total, 0)}.`,
    `- Kondisi terakhir: S${s.state + 1}, IR ${num(s.ir, 1)}, waktu ke NPT ${Number.isFinite(s.ttnMin) ? (s.ttnMin === 0 ? 'sedang NPT' : duration(s.ttnMin)) : '∞'}.`,
    `- p₂₃ = ${num(a.model.P[1][2], 3)}; baris "data belum cukup": ${a.model.insufficient.map((x, i) => (x ? `S${i + 1}` : '')).filter(Boolean).join(', ') || 'tidak ada'}.`,
    `- Pola dominan: ${a.dominant.event ? `${EVENT_LABEL[a.dominant.event]} (${a.dominant.basis === 'after_s2' ? 'didahului S2' : 'dari keseluruhan NPT'})` : 'tidak ada NPT'}; ${a.alerts.length} peringatan terbit.`,
    `- Validasi (H 2 jam): ${v.ok ? `accuracy ${f(v.accuracy)}, precision ${f(v.precision)}, recall ${f(v.recall)}` : v.message}.`,
    '',
  );
  out.push('**Siapkan HSSE (untuk pertanyaan HSSE):**', '', ...c.hsseSteps.map((x) => `- ${x}`), '');
  out.push('**Pertanyaan uji RBES dan jawaban yang diharapkan:**', '', '| Pertanyaan | Topik terdeteksi | Inti jawaban |', '|---|---|---|');
  for (const q of QUESTIONS) {
    const rep = answer(q, ctx);
    const body = rep.lines
      .slice(0, 3)
      .join(' ')
      .replace(/\|/g, '/')
      .replace(/\s+/g, ' ');
    out.push(`| ${q} | \`${rep.intent}\` | ${body.length > 260 ? `${body.slice(0, 257)}…` : body} |`);
  }
  out.push('');
}

out.push(
  '## Catatan',
  '',
  '- Tes otomatis untuk keempat skenario ada di `tests/scenarios.test.ts` (dijalankan dengan `npm run test`).',
  '- File dibuat ulang dengan `node tests/fixtures/generate-skenario.mjs` (deterministik).',
  '- Pertanyaan "hari ini" akan dijawab bahwa tidak ada log untuk tanggal hari ini, lalu RBES menampilkan hari terakhir yang ada datanya.',
);
writeFileSync('tests/fixtures/SKENARIO_UJI.md', out.join('\n'), 'utf8');
console.log('ok', out.length);
