// Generator data SINTETIS untuk pengujian & uji coba impor. Bukan data lapangan.
// Jalankan: node tests/fixtures/generate.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const here = dirname(fileURLToPath(import.meta.url));
let seed = 20260301;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const between = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const pad = (n) => String(n).padStart(2, '0');
const fmt = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
};

const header = ['mulai', 'selesai', 'aktivitas', 'kedalaman_m', 'rop_m_per_jam', 'wob_klbf', 'rpm', 'torsi_kftlbf', 'tekanan_pompa_psi', 'laju_alir_gpm', 'kejadian', 'status_manual'];
const rows = [];
let t = Date.UTC(2026, 2, 1, 6, 0);
const end = t + 4 * 24 * 3600 * 1000;
let depth = 1850;

const normal = () => ({ rop: between(16, 20), wob: between(23, 27), rpm: between(115, 125), tq: between(11.4, 12.6), pp: between(3040, 3160), fl: between(640, 660) });
const push = (dur, act, p, kejadian = '', status = '') => {
  const s = t;
  t += Math.round(dur / 15) * 15 * 60000 || 15 * 60000;
  if (p && p.rop > 0) depth += p.rop * ((t - s) / 3600000);
  rows.push([fmt(s), fmt(t), act, +depth.toFixed(1), p ? +p.rop.toFixed(1) : '', p ? +p.wob.toFixed(1) : '', p ? Math.round(p.rpm) : '', p ? +p.tq.toFixed(2) : '', p ? Math.round(p.pp) : '', p ? Math.round(p.fl) : '', kejadian, status]);
};

while (t < end) {
  push(between(30, 120), 'Drilling 8.5in section', normal());
  const r = rnd();
  if (r < 0.2) {
    const kind = pick(['torque', 'loss', 'rop']);
    const n = 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < n; i++) {
      const p = normal();
      if (kind === 'torque') p.tq *= between(1.25, 1.4);
      if (kind === 'loss') { p.pp *= between(0.78, 0.83); p.fl *= between(0.78, 0.83); }
      if (kind === 'rop') p.rop *= between(0.45, 0.6);
      push(between(15, 45), 'Drilling — parameter menyimpang', p);
    }
    if (rnd() < 0.65) {
      const ev = kind === 'torque' ? 'stuck pipe' : kind === 'loss' ? 'lost circulation' : 'kegagalan peralatan';
      const act = kind === 'torque' ? 'Jarring, bebaskan pipa' : kind === 'loss' ? 'Pompa LCM, observasi sumur' : 'Perbaikan peralatan';
      push(between(60, 240), act, { rop: 0, wob: 0, rpm: 0, tq: 0, pp: kind === 'loss' ? between(1500, 2000) : 0, fl: 0 }, ev);
      push(between(30, 90), 'Sirkulasi & kondisi lumpur', { rop: 0, wob: 0, rpm: between(40, 60), tq: between(6, 8), pp: between(2600, 2900), fl: between(560, 620) }, 'pemulihan');
    }
  } else if (r < 0.24) {
    push(between(60, 150), 'Perbaikan top drive', null, 'kegagalan peralatan');
    push(30, 'Uji fungsi peralatan', null, 'pemulihan');
  }
}

// CSV: titik koma + desimal koma
const csv = [header.join(';'), ...rows.map((r) => r.map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : v)).join(';'))].join('\n');
writeFileSync(join(here, 'contoh_log_sintetis.csv'), csv, 'utf8');
const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, 'log_operasi');
writeFileSync(join(here, 'contoh_log_sintetis.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
console.log(`baris: ${rows.length}`);
