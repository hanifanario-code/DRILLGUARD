import {
  Activity,
  BellRing,
  Clock,
  Compass,
  DollarSign,
  Gauge,
  Hourglass,
  Lightbulb,
  MapPin,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { IrTrendChart, ParetoChart, StateDonut, StateTimeline } from '../components/charts/Charts';
import { Card, cx, EmptyState, Kpi, PageHeader, RiskBadge, StateBadge } from '../components/ui';
import { EVENT_LABEL } from '../engine/classify';
import { nptByType, snapshotAt } from '../engine/pipeline';
import { nowAdvice } from '../engine/recommend';
import type { RiskCategory, StateId } from '../engine/types';
import { duration, num, pct, ttn, usd } from '../lib/format';
import { RISK_META, STATE_META } from '../lib/meta';
import { useAnalysis, useWorkspace } from '../store/workspace';
import { SectionNav } from '../components/ux';
import { DailySummaryCard } from '../components/DailySummary';

const STATE_MEANING: Record<StateId, string> = {
  0: 'operasi berjalan normal dan produktif.',
  1: 'ada parameter yang menyimpang; berpotensi menjadi NPT.',
  2: 'operasi terganggu dan tidak ada kemajuan pengeboran.',
  3: 'tim sedang menangani gangguan sebelum kembali normal.',
};

export default function DashboardPage() {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Dashboard" desc="Ringkasan kondisi sumur aktif." />
        <EmptyState />
      </div>
    );

  const snap = snapshotAt(a, a.intervals.length - 1);
  const active = a.alerts.filter((x) => ws.alertStatus[x.id]?.status !== 'resolved').length;
  const cat = snap.category as RiskCategory;
  const advice = nowAdvice({
    state: snap.state,
    category: cat,
    ir: snap.ir,
    ttnMin: snap.ttnMin,
    dominant: a.dominant.event,
    activeAlerts: active,
  });
  const pareto = nptByType(a);
  const totalMin = snap.stateMinutes.reduce((x, y) => x + y, 0);
  const nptShare = (100 * snap.stateMinutes[2]) / (totalMin || 1);
  const prodShare = (100 * snap.stateMinutes[0]) / (totalMin || 1);
  const paretoTotal = pareto.reduce((x, d) => x + d.minutes, 0);
  const Hlabel = duration(a.H * a.intervalMin);

  return (
    <div className="space-y-4">
      <PageHeader title="Dashboard" desc="Semua angka dihitung dari log operasi sumur aktif dan parameter di Data & Model." />
      <SectionNav
        sections={[
          { id: 'db-ringkasan', label: 'Ringkasan' },
          { id: 'db-harian', label: 'Ringkasan harian' },
          { id: 'db-tren', label: 'Tren risiko' },
          { id: 'db-timeline', label: 'Timeline status' },
          { id: 'db-komposisi', label: 'Komposisi & Pareto' },
        ]}
      />

      <section
        id="db-ringkasan"
        aria-label="Apa yang harus dilakukan sekarang"
        className="panel flex flex-wrap items-start gap-3 p-4"
        style={{ boxShadow: `inset 4px 0 0 ${RISK_META[advice.tone].color}` }}
      >
        <Lightbulb size={22} style={{ color: RISK_META[advice.tone].color }} aria-hidden className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Apa yang harus dilakukan sekarang?</h2>
          <p className="mt-1 font-medium">{advice.text}</p>
          <p className="mt-1 text-xs text-muted">Pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator.</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
          <Link to="/peringatan" className="btn">
            Peringatan
          </Link>
          <Link to="/mitigasi" className="btn btn-primary">
            Rekomendasi
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Active Well"
          icon={MapPin}
          value={<span className="font-sans text-xl">{ws.well.name || 'Belum diberi nama'}</span>}
          sub={[ws.well.field, ws.well.operator].filter(Boolean).join(' · ')}
          meaning="sumur yang sedang dianalisis di akun ini."
        />
        <Kpi
          label="Current State"
          icon={Compass}
          tone={STATE_META[snap.state].color}
          value={<StateBadge s={snap.state} long />}
          sub={`Interval terakhir dari ${num(a.intervals.length, 0)}`}
          meaning={STATE_MEANING[snap.state]}
        />
        <Kpi
          label="NPT Risk Index"
          icon={Gauge}
          info="ir"
          tone={RISK_META[cat].color}
          value={
            <span className="flex flex-wrap items-center gap-2">
              {num(snap.ir, 1)}
              <RiskBadge c={cat} />
            </span>
          }
          sub={`Horizon H = ${Hlabel}`}
          meaning={`peluang NPT terjadi setidaknya sekali dalam ${Hlabel} ke depan sekitar ${pct(snap.ir, 0)}.`}
        />
        <Kpi
          label="Predicted Time-to-NPT"
          icon={Hourglass}
          info="mfpt"
          value={ttn(snap.ttnMin)}
          sub="Rata-rata (MFPT) dari status saat ini"
          meaning={
            Number.isFinite(snap.ttnMin)
              ? snap.ttnMin === 0
                ? 'operasi sedang berada di NPT.'
                : `jika pola historis berlanjut, NPT berikutnya rata-rata terjadi dalam ${duration(snap.ttnMin)}.`
              : 'pola data saat ini tidak memberi jalur pasti menuju NPT.'
          }
        />
        <Kpi
          label="Current ROP"
          icon={Activity}
          info="rop"
          value={snap.rop === null ? '—' : `${num(snap.rop, 1)} m/jam`}
          sub={snap.depth === null ? undefined : `Kedalaman ${num(snap.depth, 1)} m`}
          meaning="kecepatan menembus batuan pada data terakhir yang berisi ROP."
        />
        <Kpi
          label="Operational Duration"
          icon={Clock}
          value={duration(snap.durationMin)}
          sub={`${num(a.intervals.length, 0)} interval × ${a.intervalMin} menit`}
          meaning="total waktu operasi yang tercatat di log."
        />
        <Kpi
          label="Active Alerts"
          icon={BellRing}
          tone={active ? '#EF4444' : undefined}
          value={num(active, 0)}
          sub={`${num(a.alerts.length, 0)} terbit total`}
          meaning={active ? 'ada peringatan yang belum diselesaikan.' : 'semua peringatan sudah diselesaikan.'}
        />
        <Kpi
          label="Estimated Loss"
          icon={DollarSign}
          tone="#EF4444"
          value={usd(snap.lossUsd)}
          sub={`${duration(snap.stateMinutes[2])} NPT × tarif rig`}
          meaning="biaya rig yang terpakai selama NPT pada data ini (tarif & %dibayar di Data & Model)."
        />
      </div>

      <DailySummaryCard a={a} />

      <Card
        id="db-tren"
        title="Tren Indeks Risiko NPT"
        info="ir"
        finding={`IR terakhir ${num(snap.ir, 1)} (${RISK_META[cat].name}); ${a.alerts.length} peringatan terbit selama ${duration(totalMin)}`}
      >
        <IrTrendChart points={a.irSeries} alerts={a.alerts} limits={ws.params.limits} />
      </Card>

      <Card id="db-timeline" title="Timeline status S1–S4" finding={`NPT menyita ${pct(nptShare)} dari waktu operasi`}>
        <StateTimeline intervals={a.intervals} intervalMin={a.intervalMin} />
      </Card>

      <div id="db-komposisi" className="grid gap-4 lg:grid-cols-2">
        <Card title="Porsi waktu per status" finding={`Waktu produktif (S1) ${pct(prodShare)} dari total`}>
          <StateDonut minutes={snap.stateMinutes} />
        </Card>
        <Card
          title="Riwayat NPT per jenis (Pareto)"
          finding={
            pareto.length
              ? `${EVENT_LABEL[pareto[0].event]} menyumbang ${pct((100 * pareto[0].minutes) / paretoTotal)} durasi NPT`
              : 'Belum ada NPT tercatat'
          }
        >
          {pareto.length ? (
            <ParetoChart data={pareto} />
          ) : (
            <p className={cx('py-10 text-center text-sm text-muted')}>Tidak ada interval S3 pada data ini.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
