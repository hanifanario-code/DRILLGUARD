import { Wand2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { axisProps, TipBox, useChartTheme } from '../components/charts/theme';
import { Card, cx, EmptyState, Explain, InfoTip, LegendRow, PageHeader, RiskBadge, StateBadge } from '../components/ui';
import { SectionNav } from '../components/ux';
import { formatDateTime, formatShort } from '../engine/time';
import type { RiskCategory } from '../engine/types';
import { MIN_INTERVALS, suggestThresholds, validateChronological, type ValidationPoint } from '../engine/validation';
import { duration, num, pct } from '../lib/format';
import { useAnalysis, useWorkspace } from '../store/workspace';

type Outcome = 'tp' | 'fp' | 'fn' | 'tn';
const OUTCOME: Record<Outcome, { label: string; color: string; short: string }> = {
  tp: { label: 'Tepat: peringatan dan NPT terjadi', color: '#2FBF71', short: 'Benar positif' },
  fp: { label: 'Peringatan palsu: NPT tidak terjadi', color: '#F5A524', short: 'Positif palsu' },
  fn: { label: 'Terlewat: NPT terjadi tanpa peringatan', color: '#EF4444', short: 'Negatif palsu' },
  tn: { label: 'Tepat: tanpa peringatan dan aman', color: '#8A97B0', short: 'Benar negatif' },
};
const outcomeOf = (p: ValidationPoint): Outcome => (p.warn ? (p.actual ? 'tp' : 'fp') : p.actual ? 'fn' : 'tn');
const PAGE = 20;

export default function EvaluationPage() {
  const a = useAnalysis();
  const { ws, update } = useWorkspace();
  const c = useChartTheme();
  const limits = ws.params.limits;
  const options = useMemo(() => {
    const base = [{ label: `Aktif (${duration(a.H * a.intervalMin)})`, H: a.H }];
    for (const h of [2, 4, 8]) {
      const H = Math.max(1, Math.round((h * 60) / a.intervalMin));
      if (!base.some((b) => b.H === H)) base.push({ label: `${h} jam`, H });
    }
    return base;
  }, [a.H, a.intervalMin]);
  const [H, setH] = useState(a.H);
  const [filter, setFilter] = useState<'all' | Outcome>('all');
  const [page, setPage] = useState(0);
  const v = useMemo(() => validateChronological(a.states, a.intervalMin, H, limits), [a.states, a.intervalMin, H, limits]);
  const sug = useMemo(() => suggestThresholds(v.points), [v.points]);

  const series = useMemo(
    () =>
      v.points.map((p) => ({
        i: p.index,
        t: a.intervals[p.index].timeMs,
        ir: +p.ir.toFixed(2),
        actual: p.actual ? 100 : 0,
        out: outcomeOf(p),
        p,
      })),
    [v.points, a.intervals],
  );
  /** Deret grafik untuk seluruh periode uji: IR kosong saat titik tidak dievaluasi (mis. sedang NPT). */
  const chartSeries = useMemo(() => {
    if (!v.ok) return [];
    const byIdx = new Map(series.map((x) => [x.i, x]));
    const out: { i: number; t: number; ir: number | null; actual: number; inNpt: number; x?: (typeof series)[number] }[] = [];
    for (let i = v.nTrain; i < a.intervals.length; i++) {
      const x = byIdx.get(i);
      const inNpt = a.states[i] === 2 ? 100 : 0;
      out.push({ i, t: a.intervals[i].timeMs, ir: x ? x.ir : null, actual: x ? x.actual : 0, inNpt, x });
    }
    return out;
  }, [v.ok, v.nTrain, series, a.intervals, a.states]);

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Actual vs Predicted" />
        <EmptyState />
      </div>
    );

  const hLabel = duration(H * a.intervalMin);
  const cm = v.confusion;
  const list = series.filter((x) => filter === 'all' || x.out === filter);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const rel = v.reliability.map((r) => ({ x: r.meanPred * 100, y: r.observed * 100, n: r.n, label: r.label }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Actual vs Predicted"
        desc="Membandingkan prediksi DRILLGUARD dengan kejadian sebenarnya. Model dilatih dari 80% data awal, lalu diuji pada 20% data akhir yang tidak ikut membentuk matriks."
      >
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Horizon prediksi</span>
          <div role="radiogroup" aria-label="Horizon prediksi" className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5">
            {options.map((o) => (
              <button
                key={o.H}
                role="radio"
                aria-checked={H === o.H}
                onClick={() => {
                  setH(o.H);
                  setPage(0);
                }}
                className={cx('min-h-[40px] rounded-md px-3 text-sm transition-colors', H === o.H ? 'bg-accent text-onaccent shadow' : 'text-muted hover:text-ink')}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </PageHeader>

      {!v.ok ? (
        <Card title="Evaluasi belum dapat dihitung" finding={v.message ?? ''}>
          <Explain>Butuh minimal {MIN_INTERVALS} interval, dan data uji harus lebih panjang dari horizon H.</Explain>
        </Card>
      ) : (
        <>
          <SectionNav
            sections={[
              { id: 'ev-metrik', label: 'Metrik' },
              { id: 'ev-grafik', label: 'Prediksi vs aktual' },
              { id: 'ev-matriks', label: 'Confusion & kalibrasi' },
              { id: 'ev-tabel', label: 'Rincian per titik' },
            ]}
          />

          <Card
            id="ev-metrik"
            title="Performa model"
            info="recall"
            finding={`Dari ${cm.tp + cm.fn} titik uji yang diikuti NPT dalam ${hLabel}, ${cm.tp} sudah diberi peringatan (recall ${v.recall === null ? '—' : pct(v.recall * 100, 0)})`}
          >
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              <Metric label="Accuracy" value={v.accuracy === null ? '—' : pct(v.accuracy * 100)} meaning="porsi semua prediksi yang tepat." />
              <Metric label="Precision" info="precision" value={v.precision === null ? '—' : pct(v.precision * 100)} meaning="dari peringatan yang terbit, berapa yang benar diikuti NPT." />
              <Metric label="Recall" info="recall" value={v.recall === null ? '—' : pct(v.recall * 100)} meaning="dari NPT yang terjadi, berapa yang diperingatkan. Paling diutamakan." highlight />
              <Metric label="F1-Score" value={v.f1 === null ? '—' : num(v.f1, 3)} meaning="keseimbangan precision dan recall (0–1)." />
              <Metric label="Brier score" info="brier" value={v.brier === null ? '—' : num(v.brier, 3)} meaning="ketepatan angka peluang; makin kecil makin baik." />
              <Metric
                label="MAE waktu ke NPT"
                value={v.maeMin === null ? '—' : duration(v.maeMin)}
                meaning={`rata-rata selisih perkiraan dan waktu aktual menuju NPT (${v.maeCount} titik).`}
              />
            </div>
            <Explain className="mt-3">
              {v.points.length} titik uji dievaluasi dari {v.nTest} interval data uji (titik yang sedang NPT dan titik tanpa horizon penuh tidak
              dihitung). Peringatan = IR ≥ batas Medium ({limits.medium}). Aktual = S3 muncul dalam {hLabel} berikutnya.
            </Explain>
          </Card>

          <Card id="ev-grafik" title="Prediksi vs aktual" finding={`IR prediksi dibandingkan dengan NPT yang benar-benar terjadi dalam ${hLabel}`}>
            <div className="h-[280px]">
              <ResponsiveContainer>
                <ComposedChart data={chartSeries} margin={{ top: 8, right: 12, bottom: 18, left: 0 }}>
                  <CartesianGrid stroke={c.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="i"
                    type="number"
                    domain={['dataMin', 'dataMax']}
                    {...axisProps(c)}
                    minTickGap={28}
                    tickFormatter={(i: number) => (a.intervals[i] ? formatShort(a.intervals[i].timeMs) : '')}
                    label={{ value: 'Waktu (data uji)', position: 'insideBottom', offset: -8, fill: c.axis, fontSize: 11 }}
                  />
                  <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axisProps(c)} width={40} />
                  <Area type="stepAfter" dataKey="actual" fill="#EF4444" fillOpacity={0.14} stroke="none" isAnimationActive={false} />
                  <Area type="stepAfter" dataKey="inNpt" fill="#EF4444" fillOpacity={0.38} stroke="none" isAnimationActive={false} />
                  <ReferenceLine y={limits.medium} stroke="#EAB308" strokeDasharray="5 4" label={{ value: 'batas peringatan', fill: '#EAB308', fontSize: 11, position: 'insideTopRight' }} />
                  <Line dataKey="ir" stroke={c.ir} strokeWidth={1.8} dot={false} connectNulls={false} animationDuration={800} />
                  <Tooltip
                    cursor={{ stroke: c.cursor, strokeOpacity: 0.35 }}
                    content={({ payload }) => {
                      const d = payload?.[0]?.payload as (typeof chartSeries)[number] | undefined;
                      if (!d) return null;
                      if (!d.x) return <TipBox title={formatDateTime(d.t)} rows={[{ label: 'Status', value: d.inNpt ? 'Sedang NPT (tidak dievaluasi)' : 'Tidak dievaluasi' }]} />;
                      return (
                        <TipBox
                          title={formatDateTime(d.t)}
                          rows={[
                            { label: 'IR prediksi', value: num(d.x.ir, 1) },
                            { label: `NPT dalam ${hLabel}`, value: d.x.p.actual ? 'Terjadi' : 'Tidak', color: d.x.p.actual ? '#EF4444' : undefined },
                            { label: 'Hasil', value: OUTCOME[d.x.out].short, color: OUTCOME[d.x.out].color },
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
                { label: 'IR prediksi', color: c.ir },
                { label: `Merah muda = NPT terjadi dalam ${hLabel} berikutnya`, color: '#EF444440' },
                { label: 'Merah tua = sedang NPT (tidak dievaluasi)', color: '#EF444499' },
                { label: 'Batas peringatan (Medium)', color: '#EAB308', dash: true },
              ]}
            />
            <Explain className="mt-2">
              Model yang baik menunjukkan IR naik di atas garis kuning sebelum atau saat area merah muncul, dan tetap rendah di luar area merah.
            </Explain>
          </Card>

          <div id="ev-matriks" className="grid gap-4 lg:grid-cols-2">
            <Card title="Confusion matrix" finding={`${cm.tp} tertangkap, ${cm.fn} terlewat, ${cm.fp} peringatan palsu, ${cm.tn} aman tepat`}>
              <div className="grid grid-cols-[auto_1fr_1fr] gap-1 text-sm">
                <div />
                <div className="p-2 text-center text-xs text-muted">Aktual: NPT</div>
                <div className="p-2 text-center text-xs text-muted">Aktual: tidak NPT</div>
                <div className="flex items-center p-2 text-xs text-muted">Peringatan</div>
                <CmCell n={cm.tp} o="tp" />
                <CmCell n={cm.fp} o="fp" />
                <div className="flex items-center p-2 text-xs text-muted">Tanpa peringatan</div>
                <CmCell n={cm.fn} o="fn" />
                <CmCell n={cm.tn} o="tn" />
              </div>
              <div className="table-wrap mt-4">
                <table className="dg-table">
                  <thead>
                    <tr>
                      <th>Kategori prediksi</th>
                      <th>Titik</th>
                      <th>% NPT aktual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.perCategory.map((r) => (
                      <tr key={r.category}>
                        <td>
                          <RiskBadge c={r.category} />
                        </td>
                        <td className="num font-mono">{r.n}</td>
                        <td className="num font-mono">{r.pct === null ? '—' : pct(r.pct)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Kalibrasi peluang" finding="Titik dekat garis diagonal = angka peluang dapat dipercaya">
              <div className="h-60">
                <ResponsiveContainer>
                  <ComposedChart margin={{ top: 8, right: 12, bottom: 20, left: 0 }}>
                    <CartesianGrid stroke={c.grid} strokeDasharray="3 3" />
                    <XAxis type="number" dataKey="x" domain={[0, 100]} {...axisProps(c)} label={{ value: 'Peluang prediksi (%)', position: 'insideBottom', offset: -10, fill: c.axis, fontSize: 11 }} />
                    <YAxis type="number" dataKey="y" domain={[0, 100]} {...axisProps(c)} width={40} />
                    <ZAxis dataKey="n" range={[60, 400]} />
                    <Line data={[{ x: 0, y: 0 }, { x: 100, y: 100 }]} dataKey="y" stroke={c.muted} strokeDasharray="5 5" dot={false} isAnimationActive={false} />
                    <Scatter data={rel} fill="#F28C28" />
                    <Tooltip
                      content={({ payload }) => {
                        const d = payload?.[0]?.payload as (typeof rel)[number] | undefined;
                        if (!d || d.label === undefined) return null;
                        return <TipBox title={`Kelompok ${d.label}`} rows={[{ label: 'Rata-rata prediksi', value: pct(d.x) }, { label: 'NPT aktual', value: pct(d.y) }, { label: 'Titik', value: d.n }]} />;
                      }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <LegendRow items={[{ label: 'Kelompok prediksi (ukuran = jumlah titik)', color: '#F28C28', dot: true }, { label: 'Kalibrasi sempurna', color: c.muted, dash: true }]} />
              <div className="mt-4 rounded-lg border border-line bg-surface2 p-3 text-sm">
                <div className="font-semibold">Helper kalibrasi batas</div>
                <p className="mt-1 text-muted">{sug.note}</p>
                <p className="mt-1">
                  Aktif: {limits.medium} / {limits.high} / {limits.critical}
                  {sug.limits ? ` · Saran: ${sug.limits.medium} / ${sug.limits.high} / ${sug.limits.critical}` : ''}
                </p>
                {(sug.limits || (sug.medium !== null && sug.medium < limits.high)) && (
                  <button
                    className="btn btn-primary mt-2"
                    onClick={() =>
                      update((w) => ({
                        ...w,
                        params: { ...w.params, limits: sug.limits ?? { ...w.params.limits, medium: sug.medium! } },
                      }))
                    }
                  >
                    <Wand2 size={16} /> Terapkan saran
                  </button>
                )}
              </div>
            </Card>
          </div>

          <Card
            id="ev-tabel"
            title="Rincian per titik uji"
            finding={`Setiap baris: apa yang diprediksi pada saat itu, dan apa yang benar-benar terjadi dalam ${hLabel}`}
            actions={
              <select aria-label="Filter hasil" value={filter} onChange={(e) => { setFilter(e.target.value as 'all' | Outcome); setPage(0); }}>
                <option value="all">Semua hasil ({series.length})</option>
                {(Object.keys(OUTCOME) as Outcome[]).map((o) => (
                  <option key={o} value={o}>
                    {OUTCOME[o].short} ({series.filter((x) => x.out === o).length})
                  </option>
                ))}
              </select>
            }
          >
            <div className="table-wrap">
              <table className="dg-table min-w-[860px]">
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Status</th>
                    <th>IR prediksi</th>
                    <th>Peringatan?</th>
                    <th>NPT terjadi?</th>
                    <th>Waktu ke NPT (prediksi → aktual)</th>
                    <th>Hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {list.slice(page * PAGE, page * PAGE + PAGE).map((x) => (
                    <tr key={x.i}>
                      <td className="num whitespace-nowrap font-mono text-xs">{formatDateTime(x.t)}</td>
                      <td>
                        <StateBadge s={x.p.state} />
                      </td>
                      <td className="whitespace-nowrap">
                        <span className="num mr-2 font-mono">{num(x.p.ir, 1)}</span>
                        <RiskBadge c={x.p.category as RiskCategory} />
                      </td>
                      <td>{x.p.warn ? 'Ya' : 'Tidak'}</td>
                      <td>{x.p.actual ? 'Ya' : 'Tidak'}</td>
                      <td className="num whitespace-nowrap font-mono text-xs">
                        {Number.isFinite(x.p.predTtnMin) ? duration(x.p.predTtnMin) : '∞'} → {x.p.actualTtnMin === null ? 'tidak terjadi di data uji' : duration(x.p.actualTtnMin)}
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ background: OUTCOME[x.out].color }} aria-hidden />
                          {OUTCOME[x.out].label}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <div className="mt-3 flex items-center justify-end gap-2 text-sm">
                <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Sebelumnya
                </button>
                <span className="num font-mono text-muted">
                  {page + 1}/{pages}
                </span>
                <button className="btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
                  Berikutnya
                </button>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Metric({ label, value, meaning, info, highlight }: { label: string; value: ReactNode; meaning: string; info?: string; highlight?: boolean }) {
  return (
    <div className={cx('rounded-lg border bg-surface2 p-3', highlight ? 'border-accent2/70' : 'border-line')}>
      <div className="flex items-center gap-1 text-xs uppercase tracking-wide text-muted">
        {label}
        {info && <InfoTip k={info} />}
      </div>
      <div className="num font-mono text-xl font-semibold">{value}</div>
      <Explain className="!text-xs">Artinya: {meaning}</Explain>
    </div>
  );
}

function CmCell({ n, o }: { n: number; o: Outcome }) {
  const m = OUTCOME[o];
  return (
    <div className="rounded-lg border p-3 text-center" style={{ borderColor: `${m.color}88`, background: `${m.color}1f` }}>
      <div className="num font-mono text-2xl font-semibold">{n}</div>
      <div className="text-xs text-muted">{m.short}</div>
    </div>
  );
}
