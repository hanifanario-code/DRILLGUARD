// Empat dataset UJI SINTETIS dengan kasus berbeda untuk menguji aplikasi dan RBES (asisten berbasis aturan).
// Bukan data lapangan. Parameter drilling normal memakai rata-rata Riazi et al. (2022) ±5% (sama dengan
// data_literatur_8half); struktur kejadian tiap skenario adalah rancangan uji (asumsi).
// Jalankan: node tests/fixtures/generate-skenario.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';

const here = dirname(fileURLToPath(import.meta.url));
const FT = 0.3048;
const MEAN = { rop: 37.36 * FT, wob: 23.29, rpm: 57.77, tq: null, pp: 1274.14, flow: 720.48 };
const header = ['mulai', 'selesai', 'aktivitas', 'kedalaman_m', 'rop_m_per_jam', 'wob_klbf', 'rpm', 'torsi_kftlbf', 'tekanan_pompa_psi', 'laju_alir_gpm', 'kejadian', 'status_manual'];
const pad = (n) => String(n).padStart(2, '0');

function makeGen(seed, startMs, startDepth, opts = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const between = (a, b) => a + rnd() * (b - a);
  const q15 = (h) => Math.max(0.25, Math.round(h * 4) / 4);
  const r1 = (v) => Math.round(v * 10) / 10;
  let t = startMs;
  let depth = startDepth;
  const rows = [];
  const fmtIso = (ms) => {
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  };
  const fmtId = (ms) => {
    const d = new Date(ms);
    return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  };
  const fmt = opts.dateStyle === 'id' ? fmtId : fmtIso;
  const normal = (withTorque) => ({
    rop: MEAN.rop * between(0.95, 1.05),
    wob: MEAN.wob * between(0.95, 1.05),
    rpm: MEAN.rpm * between(0.95, 1.05),
    // Torsi hanya dipakai skenario stuck pipe; nilai acuan 12 kft·lbf adalah ASUMSI uji (Riazi melaporkan torsi dalam psi).
    tq: withTorque ? 12 * between(0.95, 1.05) : null,
    pp: MEAN.pp * between(0.95, 1.05),
    flow: MEAN.flow * between(0.95, 1.05),
  });
  const push = (hours, act, p, kejadian = '', status = '', blank = []) => {
    const st = t;
    t += q15(hours) * 3600000;
    if (p && p.rop) depth += p.rop * q15(hours);
    const v = (k, x) => (blank.includes(k) || x === null || x === undefined ? '' : x);
    rows.push([
      fmt(st),
      fmt(t),
      act,
      r1(depth),
      p ? v('rop', r1(p.rop)) : '',
      p ? v('wob', r1(p.wob)) : '',
      p ? v('rpm', Math.round(p.rpm)) : '',
      p ? v('tq', p.tq === null ? null : +p.tq.toFixed(2)) : '',
      p && p.pp !== '' ? v('pp', p.pp === null ? null : Math.round(p.pp)) : '',
      p && p.flow !== '' ? v('flow', p.flow === null ? null : Math.round(p.flow)) : '',
      kejadian,
      status,
    ]);
  };
  const drill = (hours, withTorque = false) => {
    let left = hours;
    while (left > 0.2) {
      const b = Math.min(left, between(0.5, 2));
      push(b, 'Drilling 8-1/2" section', normal(withTorque));
      left -= q15(b);
    }
  };
  const stopped = { rop: 0, wob: 0, rpm: 0, tq: null, pp: '', flow: '' };
  return { rows, push, drill, normal, between, stopped, get t() { return t; } };
}

function write(name, rows, csvDecimalComma = true) {
  const csv = [
    header.join(';'),
    ...rows.map((r) => r.map((v) => (typeof v === 'number' && csvDecimalComma ? String(v).replace('.', ',') : v)).join(';')),
  ].join('\n');
  writeFileSync(join(here, `${name}.csv`), '﻿' + csv, 'utf8');
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'log_operasi');
  writeFileSync(join(here, `${name}.xlsx`), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  console.log(`${name}: ${rows.length} baris`);
}

// ---------- Skenario 1: stuck pipe dominan, gejala torsi naik ----------
{
  const g = makeGen(101, Date.UTC(2026, 1, 2, 6, 0), 1200);
  const plan = ['SP', 'S2', 'SP', 'LC', 'SP', 'S2', 'SP', 'SP'];
  for (const p of plan) {
    g.drill(g.between(6, 10), true);
    if (p === 'S2') {
      const n = g.normal(true);
      n.rop *= g.between(0.55, 0.62);
      g.push(1, 'Drilling — ROP turun (formasi keras)', n);
    } else if (p === 'SP') {
      const n = g.normal(true);
      n.tq *= g.between(1.28, 1.4);
      n.rop *= g.between(0.6, 0.7);
      g.push(g.between(1, 2), 'Drilling — torsi naik, overpull', n);
      g.push(g.between(2, 5), 'Stuck pipe: jarring, bebaskan pipa', g.stopped, 'stuck pipe');
      g.push(g.between(1, 2), 'Back reaming & sirkulasi', { ...g.stopped }, 'pemulihan');
    } else {
      const n = g.normal(true);
      n.pp *= 0.78;
      n.flow *= 0.78;
      g.push(1, 'Drilling — tekanan pompa turun', n);
      g.push(3, 'Lost circulation: pompa LCM', g.stopped, 'lost circulation');
      g.push(1, 'Sirkulasi & kondisi lumpur', g.stopped, 'pemulihan');
    }
  }
  g.drill(6, true);
  write('skenario1_stuck_pipe', g.rows);
}

// ---------- Skenario 2: operasi lancar, tanpa NPT sama sekali ----------
{
  const g = makeGen(202, Date.UTC(2026, 2, 9, 0, 0), 900);
  for (let k = 0; k < 3; k++) {
    g.drill(g.between(14, 20));
    const n = g.normal(false);
    n.rop *= g.between(0.55, 0.65);
    g.push(g.between(0.5, 1.5), 'Drilling — ROP turun sesaat', n);
  }
  g.drill(12);
  write('skenario2_operasi_lancar', g.rows);
}

// ---------- Skenario 3: kegagalan peralatan mendadak (tanpa gejala S2) ----------
{
  const g = makeGen(303, Date.UTC(2026, 3, 13, 6, 0), 1500);
  const plan = ['EQ', 'S2', 'EQ', 'EQ', 'S2', 'EQ', 'S2', 'EQ', 'S2', 'EQ'];
  for (const p of plan) {
    g.drill(g.between(5, 9));
    if (p === 'EQ') {
      g.push(g.between(1, 3), g.between(0, 1) > 0.5 ? 'Perbaikan top drive' : 'Perbaikan pompa lumpur', null, 'kegagalan peralatan');
      g.push(g.between(0.5, 1), 'Uji fungsi peralatan', null, 'pemulihan');
    } else {
      const n = g.normal(false);
      n.rop *= g.between(0.55, 0.62);
      g.push(1, 'Drilling — ROP turun', n);
    }
  }
  g.drill(5);
  write('skenario3_peralatan_mendadak', g.rows);
}

// ---------- Skenario 4: kritis — lost circulation berulang, data tidak rapi, berakhir saat NPT ----------
{
  const g = makeGen(404, Date.UTC(2026, 4, 18, 0, 0), 2000, { dateStyle: 'id' });
  for (let k = 0; k < 7; k++) {
    g.drill(g.between(3, 6));
    const n = g.normal(false);
    n.pp *= g.between(0.72, 0.8);
    n.flow *= g.between(0.72, 0.8);
    // sebagian baris sengaja tanpa WOB/RPM (kolom kosong harus diabaikan)
    g.push(g.between(0.75, 1.5), 'Drilling — kehilangan lumpur parsial', n, '', '', k % 2 ? ['wob', 'rpm'] : []);
    g.push(g.between(3, 8), 'Lost circulation: pompa LCM, cement plug', g.stopped, 'lost circulation');
    g.push(g.between(2, 4), 'Sirkulasi & kondisi lumpur', g.stopped, 'pemulihan');
    if (k === 2) g.push(2, 'Wiper trip (dinilai abnormal oleh supervisor)', g.normal(false), '', 'S2');
    if (k === 4) g.push(3, 'Menunggu cuaca', null, '', 'S3');
  }
  g.drill(3);
  const n = g.normal(false);
  n.pp *= 0.75;
  n.flow *= 0.75;
  g.push(1, 'Drilling — kehilangan lumpur parsial', n);
  g.push(2, 'Lost circulation: pompa LCM (masih berlangsung)', g.stopped, 'lost circulation');
  write('skenario4_kritis_sedang_npt', g.rows);
}
