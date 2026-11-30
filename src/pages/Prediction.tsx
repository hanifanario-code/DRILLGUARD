import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MarkovDiagram, MatrixHeatmap } from '../components/charts/Markov';
import { axisProps, TipBox, useChartTheme } from '../components/charts/theme';
import { Card, cx, EmptyState, Explain, InfoTip, LegendRow, PageHeader, StateBadge } from '../components/ui';
import { SectionNav } from '../components/ux';
import { CalcSteps } from '../components/CalcSteps';
import { forecastSeries, oneHot, riskWithinHorizon } from '../engine/markov';
import type { StateId } from '../engine/types';
import { duration, num, pct, ttn } from '../lib/format';
import { STATE_META } from '../lib/meta';
import { useAnalysis, useWorkspace } from '../store/workspace';

export default function PredictionPage() {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  const c = useChartTheme();
  const lastState = a.hasData ? a.states[a.states.length - 1] : 0;
  const [start, setStart] = useState<StateId | null>(null);
  const from: StateId = start ?? (lastState === 2 ? 1 : lastState);
  const K = Math.max(a.H * 2, 12);

  const curve = useMemo(() => {
    if (!a.hasData) return [];
    const cum = riskWithinHorizon(a.model.P, from, K).curve;
    const series = forecastSeries(a.model.P, oneHot(from), K);
    return cum.map((v, k) => ({ k, cum: +(v * 100).toFixed(2), at: +(series[k][2] * 100).toFixed(2), min: k * a.intervalMin }));
  }, [a, from, K]);

  const stacks = useMemo(() => {
    if (!a.hasData) return [];
    const ks: [string, number][] = [
      ['15 menit', Math.max(1, Math.round(15 / a.intervalMin))],
      ['1 jam', Math.max(1, Math.round(60 / a.intervalMin))],
      [`H = ${duration(a.H * a.intervalMin)}`, a.H],
    ];
    const series = forecastSeries(a.model.P, oneHot(from), Math.max(...ks.map((k) => k[1])));
    return ks.map(([label, k]) => {
      const pi = series[k];
      return { label, k, s1: +(pi[0] * 100).toFixed(1), s2: +(pi[1] * 100).toFixed(1), s3: +(pi[2] * 100).toFixed(1), s4: +(pi[3] * 100).toFixed(1) };
    });
  }, [a, from]);

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="NPT Prediction" />
        <EmptyState />
      </div>
    );

  const riskH = curve[a.H]?.cum ?? 0;
  const anyInsufficient = a.model.insufficient.some(Boolean);

  return (
    <div className="space-y-4">
      <PageHeader
        title="NPT Prediction"
        desc="Matriks transisi dibentuk dari seluruh log operasi: p_ij = jumlah perpindahan i→j dibagi total perpindahan dari status i."
      >
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Prediksi mulai dari</span>
          <div role="radiogroup" aria-label="Status awal prediksi" className="inline-flex rounded-lg border border-line bg-surface p-0.5">
            {([0, 1, 3] as StateId[]).map((s) => (
              <button
                key={s}
                role="radio"
                aria-checked={from === s}
                onClick={() => setStart(s)}
                className={cx(
                  'flex min-h-[40px] items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors',
                  from === s ? 'bg-surface2 text-ink shadow-[inset_0_-2px_0_currentColor]' : 'text-muted hover:text-ink',
                )}
                style={from === s ? { color: STATE_META[s].color } : undefined}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATE_META[s].color }} aria-hidden />
                <span className="text-ink">{STATE_META[s].code}</span>
                {s === lastState && <span className="text-[11px] text-muted">saat ini</span>}
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      <SectionNav
        sections={[
          { id: 'pr-proses', label: 'Proses perhitungan' },
          { id: 'pr-diagram', label: 'Diagram Markov' },
          { id: 'pr-matriks', label: 'Matriks P & nᵢⱼ' },
          { id: 'pr-peluang', label: 'Peluang NPT' },
          { id: 'pr-distribusi', label: 'Distribusi π(k)' },
          { id: 'pr-mfpt', label: 'Waktu ke NPT' },
        ]}
      />

      {anyInsufficient && (
        <p className="rounded-lg border border-s2/60 bg-s2/10 px-3 py-2 text-sm">
          Baris {a.model.insufficient.map((f, i) => (f ? STATE_META[i as StateId].code : null)).filter(Boolean).join(', ')} belum punya
          perpindahan keluar: <strong>data belum cukup</strong>. Baris ini sementara dianggap bertahan di statusnya sendiri.
        </p>
      )}

      <CalcSteps a={a} limits={ws.params.limits} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card
          id="pr-diagram"
          title="Diagram rantai Markov"
          info="markov"
          finding={`Dari S2, peluang langsung masuk NPT pada interval berikutnya ${pct(a.model.P[1][2] * 100)}`}
        >
          <MarkovDiagram P={a.model.P} insufficient={a.model.insufficient} counts={a.model.counts} />
        </Card>
        <div id="pr-matriks" className="flex min-w-0 flex-col gap-4">
          <Card title="Matriks peluang" finding="P: setiap baris berjumlah 1">
            <MatrixHeatmap M={a.model.P} kind="p" insufficient={a.model.insufficient} />
          </Card>
          <Card title="Matriks hitungan" finding={`nᵢⱼ: ${num(a.states.length - 1, 0)} perpindahan antar-interval`}>
            <MatrixHeatmap M={a.model.counts} kind="n" />
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          id="pr-peluang"
          title="Peluang NPT terhadap waktu"
          info="ir"
          finding={`Dari ${STATE_META[from].code}, peluang NPT setidaknya sekali dalam H mencapai ${pct(riskH)}`}
        >
          <div className="h-[260px]">
            <ResponsiveContainer>
              <ComposedChart data={curve} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
                <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
                <XAxis dataKey="k" {...axisProps(c)} label={{ value: `Interval ke depan (×${a.intervalMin} menit)`, position: 'insideBottom', offset: -8, fill: c.axis, fontSize: 11 }} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axisProps(c)} width={44} tickFormatter={(v: number) => `${v}%`} />
                <ReferenceLine x={a.H} stroke="#F5A524" strokeDasharray="4 4" label={{ value: 'H', fill: '#F5A524', fontSize: 12, position: 'top' }} />
                <Line dataKey="cum" stroke="#EF4444" strokeWidth={2} dot={false} animationDuration={800} />
                <Line dataKey="at" stroke={c.ink} strokeWidth={1.5} strokeDasharray="5 4" dot={false} animationDuration={800} animationBegin={200} />
                <Tooltip
                  cursor={{ stroke: c.cursor, strokeOpacity: 0.3 }}
                  content={({ payload }) => {
                    const d = payload?.[0]?.payload as (typeof curve)[number] | undefined;
                    if (!d) return null;
                    return (
                      <TipBox
                        title={`k = ${d.k} (${duration(d.min)})`}
                        rows={[
                          { label: 'P(NPT ≤ k)', value: pct(d.cum), color: '#EF4444' },
                          { label: 'π_k[S3]', value: pct(d.at), color: c.ink },
                        ]}
                      />
                    );
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <LegendRow
            items={[
              { label: 'P(NPT ≤ k): NPT terjadi setidaknya sekali', color: '#EF4444' },
              { label: 'π_k[S3]: sedang NPT tepat di interval k', color: c.ink, dash: true },
              { label: 'Horizon H', color: '#F5A524', dash: true },
            ]}
          />
          <Explain className="mt-2">
            Garis merah selalu naik karena menghitung kejadian NPT pertama (S3 dibuat menyerap). Garis putus-putus dapat turun karena
            operasi bisa pulih dari NPT.
          </Explain>
        </Card>

        <Card id="pr-distribusi" title="Distribusi status ke depan" finding={`π(k): pada H, peluang sedang NPT ${pct(stacks[2]?.s3)} dan normal ${pct(stacks[2]?.s1)}`}>
          <div className="h-[260px]">
            <ResponsiveContainer>
              <BarChart data={stacks} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
                <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" {...axisProps(c)} label={{ value: 'Waktu ke depan', position: 'insideBottom', offset: -8, fill: c.axis, fontSize: 11 }} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} allowDataOverflow {...axisProps(c)} width={44} tickFormatter={(v: number) => `${v}%`} />
                {(['s1', 's2', 's3', 's4'] as const).map((k, i) => (
                  <Bar key={k} dataKey={k} stackId="pi" fill={STATE_META[i as StateId].color} animationDuration={700}>
                    <LabelList dataKey={k} position="center" formatter={(v: number) => (v >= 8 ? `${num(v, 0)}%` : '')} fill="#0B1426" fontSize={11} />
                  </Bar>
                ))}
                <Tooltip
                  cursor={{ fill: c.grid, fillOpacity: 0.3 }}
                  content={({ payload }) => {
                    const d = payload?.[0]?.payload as (typeof stacks)[number] | undefined;
                    if (!d) return null;
                    return (
                      <TipBox
                        title={`${d.label} (k = ${d.k})`}
                        rows={(['s1', 's2', 's3', 's4'] as const).map((k, i) => ({
                          label: `${STATE_META[i as StateId].code} ${STATE_META[i as StateId].plain}`,
                          value: pct(d[k]),
                          color: STATE_META[i as StateId].color,
                        }))}
                      />
                    );
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <LegendRow items={([0, 1, 2, 3] as StateId[]).map((s) => ({ label: `${STATE_META[s].code} ${STATE_META[s].name}`, color: STATE_META[s].color }))} />
        </Card>
      </div>

      <Card id="pr-mfpt" title="Estimasi waktu menuju NPT (MFPT)" info="mfpt" finding="t = (I − Q)⁻¹·1, dikali durasi interval">
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 3].map((s) => {
            const steps = a.mfptSteps[s];
            return (
              <div key={s} className="rounded-lg border border-line bg-surface2 p-4 transition hover:-translate-y-0.5 hover:border-accent2/50">
                <StateBadge s={s as StateId} long />
                <div className="num mt-2 font-mono text-xl font-semibold">{ttn(steps * a.intervalMin)}</div>
                <div className="text-xs text-muted">
                  {Number.isFinite(steps) ? `${num(steps, 2)} interval × ${a.intervalMin} menit` : 'Matriks tidak memberi jalur pasti menuju S3'}
                </div>
              </div>
            );
          })}
        </div>
        <Explain className="mt-3">
          MFPT adalah rata-rata, bukan jadwal. NPT dapat terjadi lebih cepat atau lebih lambat. Gunakan bersama Indeks Risiko <InfoTip k="ir" />.
        </Explain>
      </Card>
    </div>
  );
}
