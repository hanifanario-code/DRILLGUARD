import { AlarmClock, CheckCircle2, CircleDashed, ClipboardCheck, Loader, Plus, Trash2 } from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { axisProps, TipBox, useChartTheme } from '../components/charts/theme';
import { Card, ConfirmDialog, cx, Disclaimer, EmptyState, Explain, Field, LegendRow, PageHeader, RiskBadge } from '../components/ui';
import { SectionNav } from '../components/ux';
import { EVENT_LABEL } from '../engine/classify';
import { RECOMMENDATIONS } from '../engine/recommend';
import { formatDateTime, parseLocal, toLocalString } from '../engine/time';
import { NPT_EVENTS, type NptEvent } from '../engine/types';
import { pct } from '../lib/format';
import { newId } from '../lib/id';
import { useAuth } from '../store/auth';
import { useAnalysis, useWorkspace, type ActionLog, type ActionOutcome } from '../store/workspace';

const STATUSES: ActionLog['status'][] = ['Direncanakan', 'Berjalan', 'Selesai'];
const OUTCOMES: ActionOutcome[] = ['Belum dinilai', 'Efektif', 'Sebagian efektif', 'Tidak efektif'];
const OUTCOME_COLOR: Record<ActionOutcome, string> = {
  'Belum dinilai': '#8A97B0',
  Efektif: '#2FBF71',
  'Sebagian efektif': '#EAB308',
  'Tidak efektif': '#EF4444',
};
type Track = 'Belum ditindaklanjuti' | ActionLog['status'];
const TRACK: Record<Track, { color: string; icon: typeof CheckCircle2 }> = {
  'Belum ditindaklanjuti': { color: '#8A97B0', icon: CircleDashed },
  Direncanakan: { color: '#60A5FA', icon: AlarmClock },
  Berjalan: { color: '#EAB308', icon: Loader },
  Selesai: { color: '#2FBF71', icon: CheckCircle2 },
};

const nowLocal = () => {
  const d = new Date();
  return toLocalString(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
};

function trackOf(actions: ActionLog[]): Track {
  if (actions.some((a) => a.status === 'Selesai')) return 'Selesai';
  if (actions.some((a) => a.status === 'Berjalan')) return 'Berjalan';
  if (actions.length) return 'Direncanakan';
  return 'Belum ditindaklanjuti';
}

function TrackChip({ t }: { t: Track }) {
  const m = TRACK[t];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold text-ink" style={{ borderColor: `${m.color}99`, background: `${m.color}22` }}>
      <m.icon size={12} style={{ color: m.color }} aria-hidden />
      {t}
    </span>
  );
}

export default function MitigationPage() {
  const a = useAnalysis();
  const { ws, update } = useWorkspace();
  const c = useChartTheme();
  const user = useAuth((s) => s.user);
  const formRef = useRef<HTMLFormElement>(null);
  const blank = (): Omit<ActionLog, 'id'> => ({
    time: nowLocal(),
    action: '',
    officer: user?.name ?? '',
    evaluation: '',
    status: 'Direncanakan',
    recKey: '',
    alertId: '',
    dueAt: '',
    doneAt: '',
    outcome: 'Belum dinilai',
  });
  const [form, setForm] = useState(blank);
  const [del, setDel] = useState<string | null>(null);

  const alertCode = useMemo(() => new Map(a.alerts.map((x, k) => [x.id, `ALR-${String(k + 1).padStart(4, '0')}`])), [a.alerts]);
  const openAlerts = useMemo(() => a.alerts.filter((x) => ws.alertStatus[x.id]?.status !== 'resolved').slice(-30).reverse(), [a.alerts, ws.alertStatus]);

  if (!a.hasData)
    return (
      <div>
        <PageHeader title="Mitigation Recommendation" />
        <EmptyState />
      </div>
    );

  const d = a.dominant;
  const rec = d.event ? RECOMMENDATIONS[d.event] : null;
  const occurred = NPT_EVENTS.filter((e) => d.overall[e] > 0);
  const chart = NPT_EVENTS.map((e) => ({ name: EVENT_LABEL[e], afterS2: d.afterS2[e], other: d.overall[e] - d.afterS2[e] })).filter((x) => x.afterS2 + x.other > 0);
  const byRec = (k: string) => ws.actions.filter((x) => x.recKey === k);
  const nowMs = parseLocal(nowLocal());

  const followed = occurred.filter((e) => byRec(e).length > 0).length;
  const done = ws.actions.filter((x) => x.status === 'Selesai');
  const rated = done.filter((x) => x.outcome && x.outcome !== 'Belum dinilai');
  const effective = rated.filter((x) => x.outcome === 'Efektif').length;
  const overdue = ws.actions.filter((x) => x.status !== 'Selesai' && x.dueAt && parseLocal(x.dueAt) < nowMs).length;
  const alertsWithAction = new Set(ws.actions.map((x) => x.alertId).filter(Boolean));
  const openNoAction = openAlerts.filter((x) => !alertsWithAction.has(x.id)).length;

  const startFollowUp = (recKey: string, text: string) => {
    setForm({ ...blank(), recKey, action: text });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => formRef.current?.querySelector<HTMLInputElement>('input[name="action"]')?.focus(), 400);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.action.trim()) return;
    const entry: ActionLog = { id: newId(), ...form, doneAt: form.status === 'Selesai' && !form.doneAt ? nowLocal() : form.doneAt };
    update((w) => ({ ...w, actions: [entry, ...w.actions] }));
    setForm(blank());
  };
  const patch = (id: string, p: Partial<ActionLog>) =>
    update((w) => ({
      ...w,
      actions: w.actions.map((x) => {
        if (x.id !== id) return x;
        const next = { ...x, ...p };
        if (p.status === 'Selesai' && !next.doneAt) next.doneAt = nowLocal();
        return next;
      }),
    }));

  return (
    <div className="space-y-4">
      <PageHeader title="Mitigation Recommendation & Tracking" desc="Rekomendasi berbasis aturan sesuai pola gangguan, lalu dicatat sampai selesai: siapa yang bertanggung jawab, kapan dilakukan, dan bagaimana hasilnya." />
      <SectionNav
        sections={[
          { id: 'mi-siklus', label: 'Siklus keputusan' },
          { id: 'mi-rekomendasi', label: 'Rekomendasi' },
          { id: 'mi-catat', label: 'Catat tindakan' },
          { id: 'mi-log', label: 'Log & hasil' },
        ]}
      />
      <Disclaimer />

      <section id="mi-siklus" aria-label="Siklus keputusan" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Pola NPT di data" value={String(occurred.length)} sub="jenis rekomendasi yang relevan" />
        <Stat label="Ditindaklanjuti" value={`${followed}/${occurred.length}`} sub={occurred.length ? pct((100 * followed) / occurred.length, 0) : '—'} />
        <Stat label="Tindakan selesai" value={`${done.length}/${ws.actions.length}`} sub="dari semua tindakan" />
        <Stat label="Efektif" value={rated.length ? pct((100 * effective) / rated.length, 0) : '—'} sub={`${effective} dari ${rated.length} yang sudah dinilai`} />
        <Stat label="Lewat tenggat" value={String(overdue)} sub="belum selesai" tone={overdue ? '#EF4444' : undefined} />
        <Stat label="Peringatan tanpa tindakan" value={String(openNoAction)} sub={`dari ${openAlerts.length} peringatan terbuka terakhir`} tone={openNoAction ? '#EAB308' : undefined} />
      </section>
      <Explain>Siklus: peringatan terbit → rekomendasi → tindakan dicatat & ditugaskan → dilaksanakan → hasil dinilai. Angka di atas menunjukkan sejauh mana siklus itu tertutup.</Explain>

      <div id="mi-rekomendasi" className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Rekomendasi untuk pola dominan"
          finding={
            rec
              ? d.basis === 'after_s2'
                ? `${EVENT_LABEL[d.event!]} paling sering didahului kondisi abnormal (S2)`
                : `Belum ada NPT yang didahului S2; ${EVENT_LABEL[d.event!].toLowerCase()} adalah NPT terbanyak`
              : 'Belum ada kejadian NPT pada data'
          }
          actions={rec ? <TrackChip t={trackOf(byRec(rec.event))} /> : undefined}
        >
          {rec ? (
            <ul className="space-y-2">
              {rec.actions.map((x) => {
                const linked = byRec(rec.event).filter((y) => y.action === x);
                return (
                  <li key={x} className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-surface2 p-3 text-sm">
                    <ClipboardCheck size={16} className="mt-0.5 shrink-0 text-accent2" aria-hidden />
                    <span className="min-w-0 flex-1 basis-48">{x}</span>
                    <TrackChip t={trackOf(linked)} />
                    <button className="btn !min-h-[36px] !px-3 text-xs" onClick={() => startFollowUp(rec.event, x)}>
                      <Plus size={14} /> Tindak lanjuti
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">Rekomendasi muncul setelah log memuat kejadian NPT.</p>
          )}
        </Card>

        <Card title="Kejadian NPT per jenis" finding={chart.length ? 'Bagian gelap = episode yang didahului S2' : 'Belum ada episode NPT'}>
          {chart.length ? (
            <>
              <div className="h-[220px]">
                <ResponsiveContainer>
                  <BarChart data={chart} layout="vertical" margin={{ top: 4, right: 12, bottom: 16, left: 8 }}>
                    <CartesianGrid stroke={c.grid} strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} {...axisProps(c)} label={{ value: 'Jumlah episode', position: 'insideBottom', offset: -6, fill: c.axis, fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" {...axisProps(c)} width={118} />
                    <Bar dataKey="afterS2" stackId="e" fill="#EF4444" animationDuration={600} />
                    <Bar dataKey="other" stackId="e" fill="#EF444466" animationDuration={600} />
                    <Tooltip
                      cursor={{ fill: c.grid, fillOpacity: 0.3 }}
                      content={({ payload }) => {
                        const p = payload?.[0]?.payload as (typeof chart)[number] | undefined;
                        if (!p) return null;
                        return <TipBox title={p.name} rows={[{ label: 'Didahului S2', value: p.afterS2, color: '#EF4444' }, { label: 'Tanpa S2 sebelumnya', value: p.other, color: '#EF444466' }]} />;
                      }}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <LegendRow items={[{ label: 'Didahului S2', color: '#EF4444' }, { label: 'Tanpa S2 sebelumnya', color: '#EF444466' }]} />
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted">Tidak ada interval S3.</p>
          )}
        </Card>
      </div>

      <Card title="Semua aturan rekomendasi" finding="Status tindak lanjut per pola gangguan">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(RECOMMENDATIONS) as NptEvent[]).map((k) => {
            const happened = d.overall[k] > 0;
            return (
              <div key={k} className={cx('flex flex-col gap-2 rounded-lg border bg-surface2 p-3', k === d.event ? 'border-accent2' : 'border-line')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{EVENT_LABEL[k]}</span>
                  {happened ? <TrackChip t={trackOf(byRec(k))} /> : <span className="text-xs text-muted">tidak terjadi di data</span>}
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs text-muted">
                  {RECOMMENDATIONS[k].actions.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
                {happened && (
                  <button className="btn mt-auto !min-h-[36px] self-start !px-3 text-xs" onClick={() => startFollowUp(k, RECOMMENDATIONS[k].actions[0])}>
                    <Plus size={14} /> Tindak lanjuti
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card id="mi-catat" title="Catat tindakan" finding="Tetapkan penanggung jawab, tenggat, dan kaitkan dengan rekomendasi atau peringatan">
        <form ref={formRef} onSubmit={submit} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="md:col-span-2">
            <Field label="Tindakan">
              <input name="action" className="w-full" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} required />
            </Field>
          </div>
          <Field label="Rekomendasi terkait">
            <select className="w-full" value={form.recKey} onChange={(e) => setForm({ ...form, recKey: e.target.value })}>
              <option value="">— Tidak ada —</option>
              {NPT_EVENTS.map((e) => (
                <option key={e} value={e}>
                  {EVENT_LABEL[e]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Peringatan terkait">
            <select className="w-full" value={form.alertId} onChange={(e) => setForm({ ...form, alertId: e.target.value })}>
              <option value="">— Tidak ada —</option>
              {openAlerts.map((x) => (
                <option key={x.id} value={x.id}>
                  {alertCode.get(x.id)} · {formatDateTime(x.timeMs)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Penanggung jawab">
            <input className="w-full" value={form.officer} onChange={(e) => setForm({ ...form, officer: e.target.value })} />
          </Field>
          <Field label="Tenggat">
            <input type="datetime-local" className="w-full font-mono text-sm" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
          </Field>
          <Field label="Status">
            <select className="w-full" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ActionLog['status'] })}>
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="Dilaksanakan pada">
            <input type="datetime-local" className="w-full font-mono text-sm" value={form.doneAt} onChange={(e) => setForm({ ...form, doneAt: e.target.value })} />
          </Field>
          <Field label="Hasil">
            <select className="w-full" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value as ActionOutcome })}>
              {OUTCOMES.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </Field>
          <div className="md:col-span-2 xl:col-span-3">
            <Field label="Catatan evaluasi">
              <input className="w-full" value={form.evaluation} onChange={(e) => setForm({ ...form, evaluation: e.target.value })} />
            </Field>
          </div>
          <div className="flex items-end">
            <button className="btn btn-primary w-full" type="submit" disabled={!form.action.trim()}>
              <Plus size={16} /> Simpan tindakan
            </button>
          </div>
        </form>
      </Card>

      <Card id="mi-log" title="Log tindakan & hasil" finding={`${ws.actions.length} tindakan, ${done.length} selesai, ${overdue} lewat tenggat`}>
        {ws.actions.length === 0 ? (
          <p className="text-sm text-muted">Belum ada tindakan. Klik "Tindak lanjuti" pada rekomendasi untuk memulai.</p>
        ) : (
          <div className="table-wrap">
            <table className="dg-table min-w-[1180px]">
              <thead>
                <tr>
                  <th>Tindakan</th>
                  <th>Terkait</th>
                  <th>Penanggung jawab</th>
                  <th>Tenggat</th>
                  <th>Status</th>
                  <th>Dilaksanakan</th>
                  <th>Hasil</th>
                  <th>Catatan evaluasi</th>
                  <th>
                    <span className="sr-only">Hapus</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ws.actions.map((x) => {
                  const late = x.status !== 'Selesai' && !!x.dueAt && parseLocal(x.dueAt) < nowMs;
                  const al = x.alertId ? a.alerts.find((y) => y.id === x.alertId) : undefined;
                  return (
                    <tr key={x.id}>
                      <td className="min-w-[200px]">
                        {x.action}
                        <span className="num block font-mono text-[11px] text-muted">dicatat {x.time.replace('T', ' ')}</span>
                      </td>
                      <td className="text-xs">
                        {x.recKey ? <div>{EVENT_LABEL[x.recKey as NptEvent]}</div> : null}
                        {al ? (
                          <div className="mt-1 flex items-center gap-1">
                            {alertCode.get(al.id)} <RiskBadge c={al.category} />
                          </div>
                        ) : null}
                        {!x.recKey && !al ? '—' : null}
                      </td>
                      <td>{x.officer || '—'}</td>
                      <td className="num whitespace-nowrap font-mono text-xs">
                        {x.dueAt ? x.dueAt.replace('T', ' ') : '—'}
                        {late && <span className="mt-1 block font-sans font-semibold text-s3">Lewat tenggat</span>}
                      </td>
                      <td>
                        <select aria-label="Status tindakan" value={x.status} onChange={(e) => patch(x.id, { status: e.target.value as ActionLog['status'] })}>
                          {STATUSES.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input type="datetime-local" aria-label="Waktu dilaksanakan" className="w-[180px] font-mono text-xs" value={x.doneAt ?? ''} onChange={(e) => patch(x.id, { doneAt: e.target.value })} />
                      </td>
                      <td>
                        <span className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: OUTCOME_COLOR[x.outcome ?? 'Belum dinilai'] }} aria-hidden />
                          <select aria-label="Hasil tindakan" value={x.outcome ?? 'Belum dinilai'} onChange={(e) => patch(x.id, { outcome: e.target.value as ActionOutcome })}>
                            {OUTCOMES.map((o) => (
                              <option key={o}>{o}</option>
                            ))}
                          </select>
                        </span>
                      </td>
                      <td>
                        <input aria-label="Catatan evaluasi" className="w-full min-w-[160px]" value={x.evaluation} onChange={(e) => patch(x.id, { evaluation: e.target.value })} />
                      </td>
                      <td>
                        <button className="btn btn-ghost !px-2" onClick={() => setDel(x.id)} aria-label="Hapus tindakan">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Explain className="mt-3">Status "Selesai" otomatis mengisi waktu dilaksanakan bila kosong. Hasil tetap dinilai oleh personel teknis.</Explain>
      </Card>

      <ConfirmDialog
        open={del !== null}
        title="Hapus tindakan?"
        message="Catatan tindakan ini akan dihapus dari log."
        confirmLabel="Hapus"
        onCancel={() => setDel(null)}
        onConfirm={() => {
          update((w) => ({ ...w, actions: w.actions.filter((x) => x.id !== del) }));
          setDel(null);
        }}
      />
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: ReactNode; tone?: string }) {
  return (
    <div className="panel min-w-0 p-3" style={tone ? { boxShadow: `inset 3px 0 0 ${tone}` } : undefined}>
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 font-mono text-xl font-semibold">{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}
