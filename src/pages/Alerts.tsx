import { Check, CheckCheck, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card, cx, EmptyState, Explain, Field, NumberInput, PageHeader, RiskBadge, StateBadge } from '../components/ui';
import { EVENT_LABEL } from '../engine/classify';
import { formatDateTime } from '../engine/time';
import type { RiskCategory } from '../engine/types';
import { num, ttn } from '../lib/format';
import { RISK_META, STATE_META } from '../lib/meta';
import { useAuth } from '../store/auth';
import { activeLog } from '../store/logs';
import { useAnalysis, useWorkspace, type AlertStatus } from '../store/workspace';

type StatusFilter = 'all' | 'open' | 'ack' | 'resolved';
const PAGE = 20;

export default function AlertsPage() {
  const a = useAnalysis();
  const { ws, update } = useWorkspace();
  const user = useAuth((s) => s.user);
  const [risk, setRisk] = useState<'all' | RiskCategory>('all');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [page, setPage] = useState(0);

  const numbered = useMemo(() => a.alerts.map((al, k) => ({ ...al, code: `ALR-${String(k + 1).padStart(4, '0')}` })), [a.alerts]);
  const statusOf = (id: string): AlertStatus | 'open' => ws.alertStatus[id]?.status ?? 'open';
  const list = numbered
    .filter((x) => risk === 'all' || x.category === risk)
    .filter((x) => status === 'all' || statusOf(x.id) === status)
    .reverse();
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const view = list.slice(page * PAGE, page * PAGE + PAGE);
  const counts = {
    open: numbered.filter((x) => statusOf(x.id) === 'open').length,
    ack: numbered.filter((x) => statusOf(x.id) === 'ack').length,
    resolved: numbered.filter((x) => statusOf(x.id) === 'resolved').length,
  };

  const setSt = (id: string, st: AlertStatus | null) =>
    update((w) => {
      const next = { ...w.alertStatus };
      if (st === null) delete next[id];
      else next[id] = { status: st, at: Date.now(), by: user?.name ?? '' };
      return { ...w, alertStatus: next };
    });

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Early Warning" />
        <EmptyState />
      </div>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Early Warning"
        desc="Peringatan terbit saat kategori risiko naik, atau saat status berpindah dan Indeks Risiko naik sebesar ambang yang diatur."
      />

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card
          title="Daftar peringatan"
          finding={`${counts.open} aktif, ${counts.ack} diakui, ${counts.resolved} selesai dari ${numbered.length} peringatan`}
          actions={
            <>
              <select aria-label="Filter status" value={status} onChange={(e) => { setStatus(e.target.value as StatusFilter); setPage(0); }}>
                <option value="open">Aktif ({counts.open})</option>
                <option value="ack">Diakui ({counts.ack})</option>
                <option value="resolved">Selesai ({counts.resolved})</option>
                <option value="all">Semua</option>
              </select>
              <select aria-label="Filter tingkat risiko" value={String(risk)} onChange={(e) => { setRisk(e.target.value === 'all' ? 'all' : (Number(e.target.value) as RiskCategory)); setPage(0); }}>
                <option value="all">Semua tingkat</option>
                {([0, 1, 2, 3] as RiskCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {RISK_META[k].name}
                  </option>
                ))}
              </select>
            </>
          }
        >
          {view.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Tidak ada peringatan untuk filter ini.</p>
          ) : (
            <div className="table-wrap">
              <table className="dg-table min-w-[1020px]">
                <thead>
                  <tr>
                    <th>Alert ID</th>
                    <th>Sumur</th>
                    <th>Status operasi</th>
                    <th>IR</th>
                    <th>Potensi gangguan</th>
                    <th>Est. waktu ke NPT</th>
                    <th>Waktu terbit</th>
                    <th>Tingkat risiko</th>
                    <th>Penanganan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {view.map((x) => {
                    const st = statusOf(x.id);
                    const meta = ws.alertStatus[x.id];
                    return (
                      <tr key={x.id} className={cx(st === 'resolved' && 'opacity-60')}>
                        <td className="num whitespace-nowrap font-mono">{x.code}</td>
                        <td className="whitespace-nowrap">{ws.well.name || activeLog(ws).name}</td>
                        <td>
                          <span className="flex flex-wrap items-center gap-1 text-xs">
                            <StateBadge s={x.prevState} /> → <StateBadge s={x.state} />
                          </span>
                        </td>
                        <td className="num whitespace-nowrap font-mono">
                          {num(x.ir, 1)}
                          <span className="block text-xs text-muted">
                            {x.ir - x.prevIr >= 0 ? '+' : ''}
                            {num(x.ir - x.prevIr, 1)} poin
                          </span>
                        </td>
                        <td className="whitespace-nowrap">{x.potential ? EVENT_LABEL[x.potential] : 'Belum ada pola'}</td>
                        <td className="whitespace-nowrap">{ttn(x.ttnIntervals * a.intervalMin)}</td>
                        <td className="num whitespace-nowrap font-mono text-xs">{formatDateTime(x.timeMs)}</td>
                        <td>
                          <RiskBadge c={x.category} />
                          <span className="mt-1 block text-xs text-muted">
                            {x.trigger === 'category' ? `naik dari ${RISK_META[x.prevCategory].name}` : 'IR naik saat pindah status'}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-xs">
                          {st === 'open' ? 'Aktif' : st === 'ack' ? 'Diakui' : 'Selesai'}
                          {meta && <span className="block text-muted">{meta.by}</span>}
                        </td>
                        <td>
                          <div className="flex gap-1">
                            {st === 'open' && (
                              <button className="btn !px-2 text-xs" onClick={() => setSt(x.id, 'ack')} aria-label={`Akui ${x.code}`}>
                                <Check size={15} /> Acknowledge
                              </button>
                            )}
                            {st !== 'resolved' && (
                              <button className="btn !px-2 text-xs" onClick={() => setSt(x.id, 'resolved')} aria-label={`Selesaikan ${x.code}`}>
                                <CheckCheck size={15} /> Resolve
                              </button>
                            )}
                            {st !== 'open' && (
                              <button className="btn btn-ghost !px-2" onClick={() => setSt(x.id, null)} aria-label={`Buka kembali ${x.code}`} title="Buka kembali">
                                <RotateCcw size={15} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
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

        <Card title="Aturan peringatan" finding="Dapat diatur">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>Kategori risiko naik dibanding interval sebelumnya (mis. Low → Medium).</li>
            <li>Status operasi berpindah dan IR naik ≥ ambang poin.</li>
          </ol>
          <div className="mt-4">
            <Field label="Ambang kenaikan IR (poin)">
              <NumberInput
                value={ws.params.alertRisePoints}
                min={0}
                max={100}
                onChange={(v) => v !== null && update((w) => ({ ...w, params: { ...w.params, alertRisePoints: v } }))}
              />
            </Field>
          </div>
          <p className="mt-3 text-xs text-muted">
            Batas kategori: Medium ≥ {ws.params.limits.medium}, High ≥ {ws.params.limits.high}, Critical ≥ {ws.params.limits.critical}
            {' '}(ubah di Data & Model).
          </p>
          <Explain className="mt-3">
            Potensi gangguan diambil dari jenis NPT yang paling sering didahului S2 pada data ({a.dominant.basis === 'overall' ? 'tidak ada S2→S3, jadi dipakai jenis NPT terbanyak' : 'pola S2 → S3'}).
            Estimasi waktu adalah MFPT dari status saat peringatan terbit; {STATE_META[2].code} berarti sedang NPT.
          </Explain>
        </Card>
      </div>
    </div>
  );
}
