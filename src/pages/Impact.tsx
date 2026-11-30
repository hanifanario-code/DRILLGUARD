import { ArrowRight, DollarSign, Factory, Fuel, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisProps, TipBox, useChartTheme } from '../components/charts/theme';
import { Card, cx, EmptyState, Explain, InfoTip, LegendRow, PageHeader } from '../components/ui';
import { SectionNav, useReveal } from '../components/ux';
import { SOURCES } from '../engine/params';
import { nptRates } from '../engine/reward';
import { scenarioOutcome, type ScenarioOutcome } from '../engine/scenario';
import { co2, duration, liters, num, pct, prob, usd } from '../lib/format';
import { useAnalysis, useWorkspace } from '../store/workspace';

/** Skenario siap pakai. Nilai r/d adalah asumsi skenario, bukan hasil ukur. */
const PRESETS: { key: string; label: string; desc: string; r: number; d: number }[] = [
  { key: 'p10', label: 'S2 → S3 turun 10%', desc: 'Gejala abnormal lebih cepat ditangani sehingga lebih jarang berujung NPT.', r: 10, d: 0 },
  { key: 'd20', label: 'Durasi NPT −20%', desc: 'Penanganan NPT lebih cepat; lama tinggal di S3 berkurang 20%.', r: 0, d: 20 },
  { key: 'mix', label: 'Kombinasi 10% + 20%', desc: 'Kedua upaya dijalankan bersama.', r: 10, d: 20 },
  { key: 'p15', label: 'S2 → S3 turun 15%', desc: 'Penurunan p₂₃ 15% (skenario ilustratif).', r: 15, d: 0 },
];

export default function ImpactPage() {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  const p = ws.params;
  const c = useChartTheme();
  const [r, setR] = useState(10);
  const [d, setD] = useState(20);
  const [rate, setRate] = useState(p.rigRate);

  const steps = ws.well.planDays ? Math.max(1, Math.round((ws.well.planDays * 1440) / p.intervalMin)) : a.intervals.length;
  const planFromData = !ws.well.planDays;

  const calc = useMemo(() => {
    const rates = nptRates(
      { rigRate: rate, nptPaidFraction: p.nptPaidPct / 100, dieselM3PerDay: p.dieselM3PerDay, emissionFactor: p.emissionFactor },
      p.intervalMin,
    );
    const run = (rr: number, dd: number) => scenarioOutcome(a.model.P, rr / 100, dd / 100, a.H, steps, rates);
    const base = run(0, 0);
    const mit = run(r, d);
    const presets = PRESETS.map((x) => ({ ...x, out: run(x.r, x.d) }));
    return { base, mit, presets };
  }, [a.model.P, a.H, r, d, rate, steps, p]);

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Scenario Simulation & Impact" />
        <EmptyState />
      </div>
    );

  const { base, mit, presets } = calc;
  const red = base.nptIntervals > 0 ? (100 * (base.nptIntervals - mit.nptIntervals)) / base.nptIntervals : 0;
  const chart = [
    { name: 'Biaya', tanpa: 100, dengan: base.costUsd ? (100 * mit.costUsd) / base.costUsd : 0, abs: [usd(base.costUsd), usd(mit.costUsd)] },
    { name: 'Diesel', tanpa: 100, dengan: base.dieselL ? (100 * mit.dieselL) / base.dieselL : 0, abs: [liters(base.dieselL), liters(mit.dieselL)] },
    { name: 'CO₂', tanpa: 100, dengan: base.co2Kg ? (100 * mit.co2Kg) / base.co2Kg : 0, abs: [co2(base.co2Kg), co2(mit.co2Kg)] },
  ];
  const srcRig = SOURCES.find((s) => s.key === 'rig')!.source;
  const srcRig2 = SOURCES.find((s) => s.key === 'rig2')!.source;
  const dt = p.intervalMin;
  const stay = (P: number[][]) => (P[2][2] < 1 ? dt / (1 - P[2][2]) : Infinity);
  const mfpt = (v: number) => (Number.isFinite(v) ? duration(v * dt) : '∞');
  const activePreset = PRESETS.find((x) => x.r === r && x.d === d)?.key;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Scenario Simulation & Impact"
        desc="Coba skenario mitigasi lalu lihat efeknya: matriks dan peluang NPT dihitung ulang dengan rantai Markov, sedangkan biaya, diesel, dan CO₂ dengan Markov Reward Model."
      />
      <SectionNav
        sections={[
          { id: 'im-skenario', label: 'Atur skenario' },
          { id: 'im-markov', label: 'Efek Markov Chain' },
          { id: 'im-hasil', label: 'Penghematan' },
          { id: 'im-grafik', label: 'Perbandingan skenario' },
          { id: 'im-asumsi', label: 'Asumsi & sumber' },
        ]}
      />
      {planFromData && (
        <p className="rounded-lg border border-s2/60 bg-s2/10 px-3 py-2 text-sm">
          Rencana durasi belum diisi di Data & Model, jadi dipakai durasi data: {duration(steps * dt)}.
        </p>
      )}

      <Card id="im-skenario" title="Atur skenario (asumsi)" finding={`Skenario ini menurunkan waktu NPT harapan sebesar ${pct(red)}`}>
        <div className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {PRESETS.map((x) => (
            <button
              key={x.key}
              onClick={() => {
                setR(x.r);
                setD(x.d);
              }}
              aria-pressed={activePreset === x.key}
              className={cx(
                'flex min-h-[44px] flex-col items-start gap-1 rounded-lg border p-3 text-left transition',
                activePreset === x.key ? 'border-accent2 bg-accent/15' : 'border-line bg-surface2 hover:border-accent2/50',
              )}
            >
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles size={14} className="text-accent2" aria-hidden /> {x.label}
              </span>
              <span className="text-xs text-muted">{x.desc}</span>
            </button>
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <div>
            <label className="label !normal-case !tracking-normal" htmlFor="r">
              Penurunan peluang S2 → S3 (p₂₃): {r}%
            </label>
            <input id="r" type="range" min={0} max={50} value={r} onChange={(e) => setR(Number(e.target.value))} className="w-full" />
            <p className="mt-1 text-xs text-muted">Peluang yang dikurangi dipindah ke S2 → S1. {SOURCES.find((s) => s.key === 'scen')!.source}.</p>
          </div>
          <div>
            <label className="label !normal-case !tracking-normal" htmlFor="d">
              Durasi NPT dipersingkat: {d}%
            </label>
            <input id="d" type="range" min={0} max={50} value={d} onChange={(e) => setD(Number(e.target.value))} className="w-full" />
            <p className="mt-1 text-xs text-muted">Lama tinggal S3: s = 1/(1−p₃₃) → s(1−d); sisa peluang ke S3 → S4. Asumsi pengguna.</p>
          </div>
          <div>
            <label className="label !normal-case !tracking-normal" htmlFor="rate">
              Tarif rig: {usd(rate)}/hari
            </label>
            <input id="rate" type="range" min={20000} max={250000} step={1000} value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full" />
            <div className="mt-1 flex flex-wrap gap-1">
              <button className={cx('btn !min-h-[36px] !px-3 text-xs', rate === p.rigRate && 'border-accent2 bg-accent/20')} onClick={() => setRate(p.rigRate)}>
                {usd(p.rigRate)}
              </button>
              <button className={cx('btn !min-h-[36px] !px-3 text-xs', rate === p.rigRateCompare && 'border-accent2 bg-accent/20')} onClick={() => setRate(p.rigRateCompare)}>
                {usd(p.rigRateCompare)}
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">
              Default {srcRig}. Pembanding {srcRig2}.
            </p>
          </div>
        </div>
      </Card>

      <Card id="im-markov" title="Efek pada rantai Markov" info="markov" finding={`IR dari S2 berubah ${num(base.irFromS2, 1)} → ${num(mit.irFromS2, 1)}; NPT harapan ${duration(base.nptIntervals * dt)} → ${duration(mit.nptIntervals * dt)}`}>
        <div className="table-wrap">
          <table className="dg-table min-w-[560px]">
            <thead>
              <tr>
                <th>Besaran</th>
                <th>Tanpa mitigasi</th>
                <th aria-hidden />
                <th>Dengan skenario</th>
              </tr>
            </thead>
            <tbody>
              <Row label="p₂₃ (S2 → S3)" a={prob(base.P[1][2])} b={prob(mit.P[1][2])} />
              <Row label="p₂₁ (S2 → S1)" a={prob(base.P[1][0])} b={prob(mit.P[1][0])} />
              <Row label="p₃₃ (bertahan di NPT)" a={prob(base.P[2][2])} b={prob(mit.P[2][2])} />
              <Row label="Rata-rata lama satu episode NPT" a={duration(stay(base.P))} b={duration(stay(mit.P))} />
              <Row label={`IR dari S2 (H = ${duration(a.H * dt)})`} a={num(base.irFromS2, 1)} b={num(mit.irFromS2, 1)} />
              <Row label={`IR dari S1 (H = ${duration(a.H * dt)})`} a={num(base.irFromS1, 1)} b={num(mit.irFromS1, 1)} />
              <Row label="Waktu ke NPT dari S2 (MFPT)" a={mfpt(base.mfptS2)} b={mfpt(mit.mfptS2)} />
              <Row label="Waktu ke NPT dari S1 (MFPT)" a={mfpt(base.mfptS1)} b={mfpt(mit.mfptS1)} />
              <Row label={`NPT harapan selama ${duration(steps * dt)} (MRM)`} a={duration(base.nptIntervals * dt)} b={duration(mit.nptIntervals * dt)} />
            </tbody>
          </table>
        </div>
        <Explain className="mt-3">
          Matriks skenario dibentuk dengan mengubah p₂₃ dan p₃₃ dari matriks data. Semua besaran lain dihitung ulang dari matriks baru itu dengan rumus yang sama seperti
          halaman NPT Prediction.
        </Explain>
      </Card>

      <div id="im-hasil" className="grid gap-3 md:grid-cols-3">
        <ImpactCard icon={DollarSign} label="Biaya NPT" without={usd(base.costUsd)} withM={usd(mit.costUsd)} saving={usd(base.costUsd - mit.costUsd)} savingLabel="Potensi penghematan" />
        <ImpactCard icon={Fuel} label="Diesel selama NPT" without={liters(base.dieselL)} withM={liters(mit.dieselL)} saving={liters(base.dieselL - mit.dieselL)} savingLabel="Diesel dihindari" />
        <ImpactCard icon={Factory} label="Emisi CO₂" without={co2(base.co2Kg)} withM={co2(mit.co2Kg)} saving={co2(base.co2Kg - mit.co2Kg)} savingLabel="CO₂ dihindari" />
      </div>

      <div id="im-grafik" className="grid gap-4 lg:grid-cols-2">
        <Card title="Tanpa vs dengan skenario" info="mrm" finding={`Setiap indikator turun ${pct(red)} karena sebanding dengan waktu NPT harapan`}>
          <div className="h-[260px]">
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ top: 16, right: 12, bottom: 18, left: 0 }}>
                <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" {...axisProps(c)} label={{ value: 'Indikator', position: 'insideBottom', offset: -8, fill: c.axis, fontSize: 11 }} />
                <YAxis domain={[0, 110]} {...axisProps(c)} width={44} tickFormatter={(v: number) => `${v}%`} label={{ value: '% thd tanpa mitigasi', angle: -90, position: 'insideLeft', fill: c.axis, fontSize: 10, dy: 60 }} />
                <Bar dataKey="tanpa" fill="#EF4444" radius={[4, 4, 0, 0]} animationDuration={500}>
                  <LabelList dataKey="tanpa" position="top" formatter={(v: number) => `${num(v, 0)}%`} fill={c.ink} fontSize={11} />
                </Bar>
                <Bar dataKey="dengan" fill="#2FBF71" radius={[4, 4, 0, 0]} animationDuration={500}>
                  <LabelList dataKey="dengan" position="top" formatter={(v: number) => `${num(v, 1)}%`} fill={c.ink} fontSize={11} />
                </Bar>
                <Tooltip
                  cursor={{ fill: c.grid, fillOpacity: 0.3 }}
                  content={({ payload }) => {
                    const x = payload?.[0]?.payload as (typeof chart)[number] | undefined;
                    if (!x) return null;
                    return <TipBox title={x.name} rows={[{ label: 'Tanpa mitigasi', value: x.abs[0], color: '#EF4444' }, { label: 'Dengan skenario', value: x.abs[1], color: '#2FBF71' }]} />;
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <LegendRow items={[{ label: 'Tanpa mitigasi (= 100%)', color: '#EF4444' }, { label: 'Dengan skenario', color: '#2FBF71' }]} />
        </Card>

        <Card title="Perbandingan skenario" finding="Klik baris untuk memakai skenario itu">
          <div className="table-wrap">
            <table className="dg-table min-w-[640px]">
              <thead>
                <tr>
                  <th>Skenario</th>
                  <th>IR dari S2</th>
                  <th>NPT harapan</th>
                  <th>Hemat biaya</th>
                  <th>Diesel dihindari</th>
                  <th>CO₂ dihindari</th>
                </tr>
              </thead>
              <tbody>
                <ScenarioRow label="Tanpa mitigasi" o={base} base={base} dt={dt} />
                {presets.map((x) => (
                  <ScenarioRow key={x.key} label={x.label} o={x.out} base={base} dt={dt} active={activePreset === x.key} onPick={() => { setR(x.r); setD(x.d); }} />
                ))}
                {!activePreset && <ScenarioRow label={`Skenario Anda (${r}% / ${d}%)`} o={mit} base={base} dt={dt} active />}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">Tarif {usd(rate)}/hari pada semua baris.</p>
        </Card>
      </div>

      <Card id="im-asumsi" title="Asumsi & sumber" finding="Estimasi berbasis skenario, bukan penghematan aktual sebelum uji lapangan">
        <ul className="grid gap-2 text-sm md:grid-cols-2">
          <li>• Distribusi awal π₀ = S1 (operasi dimulai normal).</li>
          <li>
            • Horizon penjumlahan: {duration(steps * dt)} ({num(steps, 0)} interval).
          </li>
          <li>• Biaya per interval S3 = tarif rig/hari × (Δt/24) × {p.nptPaidPct}% dibayar.</li>
          <li>
            • Diesel per interval S3 = {num(p.dieselM3PerDay, 1)} m³/hari × (Δt/24); CO₂ = diesel(L) × {num(p.emissionFactor, 2)} kg/L.
          </li>
          <li>• Status selain S3 diberi imbalan 0 (konsumsi saat produktif tidak dihitung sebagai kerugian).</li>
          <li>• Besar penurunan p₂₃ dan durasi NPT adalah asumsi skenario.</li>
        </ul>
        <div className="table-wrap mt-4">
          <table className="dg-table min-w-[560px]">
            <thead>
              <tr>
                <th>Klaim</th>
                <th>Nilai</th>
                <th>Sumber</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.filter((s) => ['rig', 'rig2', 'paid', 'diesel', 'ef', 'npt30', 'scen'].includes(s.key)).map((s) => (
                <tr key={s.key}>
                  <td>{s.claim}</td>
                  <td className="num whitespace-nowrap font-mono">{s.value}</td>
                  <td className="text-muted">{s.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Explain className="mt-3">
          Biaya, diesel, dan CO₂ dihitung dengan Markov Reward Model <InfoTip k="mrm" />.
        </Explain>
      </Card>
    </div>
  );
}

function Row({ label, a, b }: { label: string; a: string; b: string }) {
  const changed = a !== b;
  return (
    <tr>
      <td>{label}</td>
      <td className="num whitespace-nowrap font-mono">{a}</td>
      <td aria-hidden className="text-muted">
        <ArrowRight size={14} />
      </td>
      <td className={cx('num whitespace-nowrap font-mono', changed && 'font-semibold text-accent2')}>{b}</td>
    </tr>
  );
}

function ScenarioRow({ label, o, base, dt, active, onPick }: { label: string; o: ScenarioOutcome; base: ScenarioOutcome; dt: number; active?: boolean; onPick?: () => void }) {
  return (
    <tr className={cx(onPick && 'cursor-pointer hover:bg-surface2', active && 'bg-accent/15')} onClick={onPick}>
      <td className="font-medium">{label}</td>
      <td className="num font-mono">{num(o.irFromS2, 1)}</td>
      <td className="whitespace-nowrap">{duration(o.nptIntervals * dt)}</td>
      <td className="num whitespace-nowrap font-mono">{usd(base.costUsd - o.costUsd)}</td>
      <td className="num whitespace-nowrap font-mono">{liters(base.dieselL - o.dieselL)}</td>
      <td className="num whitespace-nowrap font-mono">{co2(base.co2Kg - o.co2Kg)}</td>
    </tr>
  );
}

function ImpactCard({
  icon: Icon,
  label,
  without,
  withM,
  saving,
  savingLabel,
}: {
  icon: typeof DollarSign;
  label: string;
  without: string;
  withM: string;
  saving: string;
  savingLabel: string;
}) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className="panel p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
        <Icon size={15} aria-hidden /> {label}
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        <div>
          <dt className="text-xs text-muted">Tanpa mitigasi</dt>
          <dd className="num font-mono text-lg font-semibold">{without}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Dengan skenario</dt>
          <dd className="num font-mono text-lg font-semibold text-accent2">{withM}</dd>
        </div>
      </dl>
      <p className="mt-2 border-t border-line pt-2 text-sm">
        {savingLabel}: <span className="num font-mono font-semibold">{saving}</span>
      </p>
    </div>
  );
}
