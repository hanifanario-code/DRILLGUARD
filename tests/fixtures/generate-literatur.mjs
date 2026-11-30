// Data SIMULASI satu seksi 8-1/2" yang dikalibrasi ke statistik paper 2022–2025.
// Bukan data lapangan. Setiap angka di bawah diberi label [SUMBER] atau [ASUMSI];
// rinciannya ada di tests/fixtures/data_literatur_SUMBER.md.
// Jalankan: node tests/fixtures/generate-literatur.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const here = dirname(fileURLToPath(import.meta.url));
let seed = 85; // deterministik
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const between = (a, b) => a + rnd() * (b - a);
const q15 = (h) => Math.max(0.25, Math.round(h * 4) / 4); // bulatkan ke 15 menit

// ---------- Target dari literatur ----------
const FT = 0.3048;
// [SUMBER] Riazi et al. (2022) Sci. Rep. 12:11650, Tabel 2 (South Azadgan, 5040 titik): mean / min / max
const RIAZI = {
  wob: { mean: 23.29, min: 0.4, max: 37.89 }, // k-lbs
  rpm: { mean: 57.77, min: 1.69, max: 207.23 }, // rpm
  pp: { mean: 1274.14, min: 220.48, max: 2200.43 }, // psi
  flow: { mean: 720.48, min: 280.87, max: 3317.51 }, // gal/min
  rop: { mean: 37.36 * FT, min: 1.11 * FT, max: 190.78 * FT }, // ft/jam → m/jam
  depth: { min: 346.63 * FT, max: 7533.96 * FT }, // ft → m
};
// [SUMBER] Ariyon et al. (2024) JGEET 9(2), Tabel 3: DRLG 8-1/2" NPT 825 jam / operasi 2661,5 jam = 0,3100
const NPT_SHARE = 825 / 2661.5;
// [SUMBER] Ariyon et al. (2024) Tabel 6: rincian 825 jam NPT DRLG 8-1/2"
const HOURS_LOST_CIRC = 633.75;
const HOURS_EQUIP = 60.25 + 18 + 11.5 + 4.25 + 1.75 + 1.5 + 1 + 0.75 + 0.75; // CIRSYS, PIPE HANDL, TOP DRIVE, DW HOIST, DP, BHA, CRANE, COMPTR, EQP
const HOURS_OTHER = 87 + 2.5 + 1 + 1; // OTS, FL CONDT, DS WS, WTHR
const HOURS_TOTAL = HOURS_LOST_CIRC + HOURS_EQUIP + HOURS_OTHER; // = 825
// [SUMBER] Karnot et al. (2025) SPE ATCE: 803 kejadian NPT dari 701 DDR (10 sumur) ≈ 1,15 kejadian/hari
const EVENTS_PER_DAY = 803 / 701;

// ---------- Asumsi (tidak ada di literatur yang dipakai) ----------
const DAYS = 7; // [ASUMSI] panjang rekaman seksi
const START = Date.UTC(2026, 0, 5, 6, 0); // [ASUMSI] tanggal mulai
const START_DEPTH = 1000; // [ASUMSI] m, dalam rentang kedalaman Riazi
const NOISE = 0.05; // [ASUMSI] variasi ±5% di sekitar mean saat drilling normal
const RECOVERY_H = [1, 2]; // [ASUMSI] lama pemulihan per episode
const PRECURSOR_H = [0.5, 2]; // [ASUMSI] lama gejala S2 sebelum lost circulation (Karnot 2025: deteksi hingga 12 jam sebelumnya)
const LC_DROP = [0.2, 0.3]; // [ASUMSI] penurunan tekanan pompa & laju alir saat gejala lost circulation
const FALSE_ALARMS = 3; // [ASUMSI] episode S2 (ROP turun) yang tidak berlanjut ke NPT
const ROP_DROP = [0.35, 0.45]; // [ASUMSI] penurunan ROP pada episode S2 tersebut

const clamp = (v, k) => Math.min(RIAZI[k].max, Math.max(RIAZI[k].min, v));
const around = (k) => clamp(RIAZI[k].mean * (1 + between(-NOISE, NOISE)), k);

// ---------- Rencana episode ----------
const totalH = DAYS * 24;
const nptH = NPT_SHARE * totalH;
const nEvents = Math.round(EVENTS_PER_DAY * DAYS);
const nLC = Math.round((nEvents * HOURS_LOST_CIRC) / HOURS_TOTAL);
const nEq = Math.max(1, Math.round((nEvents * HOURS_EQUIP) / HOURS_TOTAL));
const nOt = Math.max(1, nEvents - nLC - nEq);
const split = (hours, n) => {
  const w = Array.from({ length: n }, () => between(0.6, 1.4));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => q15((x / s) * hours));
};
const episodes = [
  ...split((nptH * HOURS_LOST_CIRC) / HOURS_TOTAL, nLC).map((h) => ({ kind: 'lost circulation', h })),
  ...split((nptH * HOURS_EQUIP) / HOURS_TOTAL, nEq).map((h) => ({ kind: 'kegagalan peralatan', h })),
  ...split((nptH * HOURS_OTHER) / HOURS_TOTAL, nOt).map((h) => ({ kind: 'NPT lainnya', h })),
];
// acak urutan episode NPT dan sisipkan episode S2 tanpa NPT
const slots = [...episodes, ...Array.from({ length: FALSE_ALARMS }, () => ({ kind: 'S2' }))];
for (let i = slots.length - 1; i > 0; i--) {
  const j = Math.floor(rnd() * (i + 1));
  [slots[i], slots[j]] = [slots[j], slots[i]];
}

// ---------- Susun log ----------
const pad = (n) => String(n).padStart(2, '0');
const fmt = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};
const header = ['mulai', 'selesai', 'aktivitas', 'kedalaman_m', 'rop_m_per_jam', 'wob_klbf', 'rpm', 'torsi_kftlbf', 'tekanan_pompa_psi', 'laju_alir_gpm', 'kejadian', 'status_manual'];
const rows = [];
let t = START;
let depth = START_DEPTH;
const r1 = (v) => Math.round(v * 10) / 10;
const push = (hours, act, p, kejadian = '') => {
  const s = t;
  t += q15(hours) * 3600000;
  if (p && p.rop) depth += p.rop * q15(hours);
  // torsi dikosongkan: Riazi (2022) melaporkan torsi dalam psi, bukan kft·lbf
  rows.push([fmt(s), fmt(t), act, r1(depth), p ? r1(p.rop) : '', p?.wob ?? '', p?.rpm ?? '', '', p?.pp ?? '', p?.flow ?? '', kejadian, '']);
};
const normal = () => ({ rop: around('rop'), wob: r1(around('wob')), rpm: Math.round(around('rpm')), pp: Math.round(around('pp')), flow: Math.round(around('flow')) });
const stopped = { rop: 0, wob: 0, rpm: 0, pp: '', flow: '' };

// waktu drilling normal dibagi rata di antara episode
const fixedH =
  episodes.reduce((a, e) => a + e.h, 0) +
  episodes.length * ((RECOVERY_H[0] + RECOVERY_H[1]) / 2) +
  nLC * ((PRECURSOR_H[0] + PRECURSOR_H[1]) / 2) +
  FALSE_ALARMS * 1;
const gapH = (totalH - fixedH) / (slots.length + 1);
const drillGap = () => {
  let left = gapH * between(0.8, 1.2);
  while (left > 0.2) {
    const b = Math.min(left, between(0.5, 2)); // [ASUMSI] satu baris DDR = 0,5–2 jam
    push(b, 'Drilling 8-1/2" section', normal());
    left -= q15(b);
  }
};

for (const s of slots) {
  drillGap();
  if (s.kind === 'S2') {
    const p = normal();
    p.rop = clamp(p.rop * (1 - between(...ROP_DROP)), 'rop');
    push(1, 'Drilling — ROP turun', p);
    continue;
  }
  if (s.kind === 'lost circulation') {
    const p = normal();
    const k = 1 - between(...LC_DROP);
    p.pp = Math.round(clamp(p.pp * k, 'pp'));
    p.flow = Math.round(clamp(p.flow * k, 'flow'));
    push(between(...PRECURSOR_H), 'Drilling — tekanan pompa & laju alir turun', p);
    push(s.h, 'Lost circulation: pompa LCM, observasi sumur', stopped, 'lost circulation');
    push(between(...RECOVERY_H), 'Sirkulasi & kondisi lumpur', stopped, 'pemulihan');
  } else if (s.kind === 'kegagalan peralatan') {
    push(s.h, 'Perbaikan sistem sirkulasi / top drive', stopped, 'kegagalan peralatan');
    push(between(...RECOVERY_H), 'Uji fungsi peralatan', stopped, 'pemulihan');
  } else {
    push(s.h, 'Menunggu / kendala operasional lain', stopped, 'NPT lainnya');
    push(between(...RECOVERY_H), 'Persiapan lanjut drilling', stopped, 'pemulihan');
  }
}
drillGap();

const csv = [header.join(';'), ...rows.map((r) => r.map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : v)).join(';'))].join('\n');
writeFileSync(join(here, 'data_literatur_8half.csv'), '﻿' + csv, 'utf8');
const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'log_operasi');
writeFileSync(join(here, 'data_literatur_8half.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

const hrs = (pred) => rows.filter(pred).reduce((a, r) => a + (Date.parse(r[1].replace(' ', 'T') + 'Z') - Date.parse(r[0].replace(' ', 'T') + 'Z')) / 3600000, 0);
const total = hrs(() => true);
const npt = hrs((r) => ['lost circulation', 'kegagalan peralatan', 'NPT lainnya'].includes(r[10]));
console.log(`baris ${rows.length}, durasi ${total} jam, NPT ${npt} jam (${((100 * npt) / total).toFixed(1)}%), episode NPT ${episodes.length} (LC ${nLC}, peralatan ${nEq}, lain ${nOt}), kedalaman akhir ${r1(depth)} m`);
console.log(`LC ${hrs((r) => r[10] === 'lost circulation')} jam, peralatan ${hrs((r) => r[10] === 'kegagalan peralatan')} jam, lain ${hrs((r) => r[10] === 'NPT lainnya')} jam`);
