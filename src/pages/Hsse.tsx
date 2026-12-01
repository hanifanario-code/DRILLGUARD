import { Camera, CheckCircle2, Factory, Fuel, Gauge, Plus, ShieldAlert, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import { Card, ConfirmDialog, cx, Disclaimer, Explain, Field, NumberInput, PageHeader, RiskBadge, StateBadge } from '../components/ui';
import { SectionNav } from '../components/ux';
import { ZoneMap } from '../components/ZoneMap';
import { LiveGps } from '../components/LiveGps';
import { WatchLinkPanel } from '../components/WatchLinkPanel';
import type { GeoPoint } from '../engine/geo';
import { DEFAULT_ZONES, validZones, zoneCounts, type Person, type ZoneConfig } from '../engine/zones';
import { EVENT_LABEL } from '../engine/classify';
import { hsseRecommendations, hsseRisk, INCIDENT_LABEL, type HsseInput, type HsseLevel, type Incident, type IncidentKind, type IncidentSeverity } from '../engine/hsse';
import { SOURCES } from '../engine/params';
import { snapshotAt } from '../engine/pipeline';
import { toLocalString } from '../engine/time';
import type { RiskCategory } from '../engine/types';
import { co2, duration, liters, num } from '../lib/format';
import { newId } from '../lib/id';
import { useAnalysis, useWorkspace } from '../store/workspace';

const LEVEL: Record<HsseLevel, { label: string; color: string; icon: typeof ShieldCheck }> = {
  0: { label: 'Aman', color: '#2FBF71', icon: ShieldCheck },
  1: { label: 'Waspada', color: '#EAB308', icon: TriangleAlert },
  2: { label: 'Bahaya', color: '#EF4444', icon: ShieldAlert },
};
const SEV_COLOR: Record<IncidentSeverity, string> = { rendah: '#2FBF71', sedang: '#EAB308', tinggi: '#EF4444' };

const nowLocal = () => {
  const d = new Date();
  return toLocalString(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
};

export default function HssePage() {
  const { ws, update } = useWorkspace();
  const a = useAnalysis();
  const h = ws.hsse;
  const incidents = ws.incidents ?? [];
  const people = ws.personnel ?? [];
  const zones = ws.zones ?? DEFAULT_ZONES;
  const set = (patch: Partial<HsseInput>) => update((w) => ({ ...w, hsse: { ...w.hsse, ...patch } }));
  const setPeople = useCallback((fn: (p: Person[]) => Person[]) => update((w) => ({ ...w, personnel: fn(w.personnel ?? []) })), [update]);
  const setZones = useCallback((z: ZoneConfig) => update((w) => ({ ...w, zones: z })), [update]);
  const setWatchChannel = useCallback((c: string | undefined) => update((w) => ({ ...w, watchChannel: c })), [update]);
  const setGpsOrigin = useCallback((o: GeoPoint | undefined) => update((w) => ({ ...w, gpsOrigin: o })), [update]);
  const zc = zoneCounts(people, validZones(zones) ? zones : DEFAULT_ZONES);
  // Jumlah personel di zona diambil dari peta (bukan diketik manual).
  const input: HsseInput = { ...h, redZonePersons: people.length ? zc.merah : null, yellowZonePersons: people.length ? zc.kuning : null };
  const res = hsseRisk(input, incidents);
  const recs = hsseRecommendations(res.checks);
  const L = LEVEL[res.level];
  const empty = res.checks.length === 0;
  const snap = a.hasData ? snapshotAt(a, a.intervals.length - 1) : null;
  const lastIv = a.hasData ? a.intervals[a.intervals.length - 1] : null;

  const blank = (): Omit<Incident, 'id'> => ({ time: nowLocal(), kind: 'near_miss', severity: 'sedang', location: '', description: '', action: '', status: 'terbuka' });
  const [form, setForm] = useState(blank);
  const [del, setDel] = useState<string | null>(null);
  const setIncidents = (fn: (x: Incident[]) => Incident[]) => update((w) => ({ ...w, incidents: fn(w.incidents ?? []) }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.description.trim()) return;
    setIncidents((x) => [{ id: newId(), ...form }, ...x]);
    setForm(blank());
  };
  const openCount = incidents.filter((i) => i.status === 'terbuka').length;

  return (
    <div className="space-y-4">
      <PageHeader title="HSSE Monitoring" desc="Keselamatan dan lingkungan dipantau terpisah dari prediksi NPT. Semua status dihitung dari pembacaan dan catatan yang Anda isi." />
      <SectionNav
        sections={[
          { id: 'hs-ringkas', label: 'Risiko HSSE vs NPT' },
          { id: 'hs-zona', label: 'Peta zona personel' },
          { id: 'hs-bacaan', label: 'Pembacaan & bahaya' },
          { id: 'hs-lingkungan', label: 'Diesel & CO₂' },
          { id: 'hs-insiden', label: 'Insiden & near miss' },
        ]}
      />

      <div id="hs-ringkas" className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5" style={{ boxShadow: empty ? undefined : `inset 4px 0 0 ${L.color}` }} aria-live="polite">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Tingkat risiko HSSE</h2>
          {empty ? (
            <p className="mt-2 text-sm text-muted">Isi minimal satu pembacaan lapangan atau catat kejadian untuk menghitung risiko HSSE.</p>
          ) : (
            <div className="mt-2 flex items-center gap-3">
              <L.icon size={36} style={{ color: L.color }} aria-hidden />
              <div>
                <div className="text-2xl font-semibold">{L.label}</div>
                <div className="text-sm text-muted">Kondisi terburuk dari {res.checks.length} pemeriksaan keselamatan</div>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Dasar: gas (H₂S, %LEL), personel di zona merah/kuning & PTW (dari peta zona), angin & crane, serta insiden/near miss yang masih terbuka.</p>
        </section>
        <section className="panel p-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Indeks Risiko NPT (pembanding)</h2>
          {snap ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Gauge size={36} className="text-muted" aria-hidden />
              <div>
                <div className="flex items-center gap-2 text-2xl font-semibold">
                  <span className="num font-mono">{num(snap.ir, 1)}</span> <RiskBadge c={snap.category as RiskCategory} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-sm text-muted">
                  Status operasi <StateBadge s={snap.state} />
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">Belum ada log operasi.</p>
          )}
          <p className="mt-3 text-xs text-muted">
            Berbeda dari risiko HSSE: IR NPT adalah peluang operasi masuk NPT (efisiensi). Risiko HSSE adalah kondisi bahaya bagi personel dan
            lingkungan. NPT dapat menambah paparan bahaya, tetapi keduanya dinilai terpisah.
          </p>
        </section>
      </div>

      <section id="hs-zona" className="panel p-4" aria-label="Peta zona personel">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Peta zona personel</h2>
        <p className="mb-3 mt-1 text-[15px] font-semibold">
          {people.length
            ? `${people.length} personel terpantau: ${zc.merah} di zona merah, ${zc.kuning} di zona kuning, ${zc.hijau} di zona hijau`
            : 'Pusat peta adalah well center (menara bor); laptop berada di pos pemantauan zona hijau. Tandai posisi personel di sekitarnya'}
        </p>
        <div className="mb-4 grid gap-3 xl:grid-cols-2">
          <LiveGps origin={ws.gpsOrigin} onOrigin={setGpsOrigin} zones={validZones(zones) ? zones : DEFAULT_ZONES} onPeople={setPeople} />
          <WatchLinkPanel channel={ws.watchChannel} onChannel={setWatchChannel} level={res.level} checks={res.checks} firstRec={recs[0]?.text} />
        </div>
        <ZoneMap people={people} zones={zones} onPeople={setPeople} onZones={setZones} />
      </section>

      <div id="hs-bacaan" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Pembacaan lapangan" finding="Kosongkan kolom yang tidak tersedia">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="H₂S (ppm)" hint="Ambang: 10 ppm (OSHA), 20 ppm (BSEE), 100 ppm (NIOSH)">
              <NumberInput value={h.h2sPpm} min={0} onChange={(v) => set({ h2sPpm: v })} />
            </Field>
            <div />
            <Field label="Gas mudah terbakar (%LEL)">
              <NumberInput value={h.lelPct} min={0} max={100} onChange={(v) => set({ lelPct: v })} />
            </Field>
            <Field label="Setpoint alarm %LEL (asumsi)" hint="Diisi sesuai setpoint operator.">
              <NumberInput value={h.lelSetpoint} min={0} max={100} onChange={(v) => set({ lelSetpoint: v })} />
            </Field>
            <div className="rounded-lg border border-line bg-surface2 px-3 py-2 text-sm">
              <span className="label">Personel di zona</span>
              {people.length ? (
                <span className="num font-mono">
                  merah {zc.merah} · kuning {zc.kuning}
                </span>
              ) : (
                <span className="text-muted">dari peta zona di atas</span>
              )}
            </div>
            <label className="flex min-h-[44px] items-center gap-3 self-end">
              <input type="checkbox" checked={h.ptwActive} onChange={(e) => set({ ptwActive: e.target.checked })} />
              <span className="text-sm">Permit to Work (PTW) aktif</span>
            </label>
            <Field label="Kecepatan angin" hint="Satuan bebas, sama dengan batas crane.">
              <NumberInput value={h.windSpeed} min={0} onChange={(v) => set({ windSpeed: v })} />
            </Field>
            <Field label="Batas angin crane (asumsi)" hint="Diisi sesuai batas operasi crane operator.">
              <NumberInput value={h.craneWindLimit} min={0} onChange={(v) => set({ craneWindLimit: v })} />
            </Field>
          </div>
          <p className="mt-4 flex items-start gap-2 text-xs text-muted">
            <Camera size={14} className="mt-0.5 shrink-0" aria-hidden />
            Jumlah personel per zona diambil dari peta zona. Nantinya posisi dapat diisi otomatis dari tag UWB/BLE atau modul kamera (deteksi orang + poligon zona).
          </p>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card title="Indikator potensi bahaya" finding={empty ? 'Belum ada data untuk dinilai' : `${res.checks.filter((c) => c.level > 0).length} indikator perlu perhatian`}>
            {empty ? (
              <p className="text-sm text-muted">Indikator muncul setelah pembacaan diisi atau kejadian dicatat.</p>
            ) : (
              <ul className="space-y-2">
                {res.checks.map((c) => {
                  const m = LEVEL[c.level];
                  const Icon = c.level === 0 ? CheckCircle2 : m.icon;
                  return (
                    <li key={c.key} className="flex items-start gap-2 rounded-lg border border-line bg-surface2 p-3 text-sm">
                      <Icon size={16} style={{ color: m.color }} className="mt-0.5 shrink-0" aria-hidden />
                      <div>
                        <span className="font-semibold">
                          {c.label}: {m.label}
                        </span>
                        <span className="block text-muted">{c.reason}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {lastIv && lastIv.state === 2 && (
              <p className="mt-3 rounded-lg border border-line px-3 py-2 text-xs text-muted">
                Konteks operasi (tidak dihitung ke risiko HSSE): operasi sedang NPT
                {lastIv.event ? ` (${EVENT_LABEL[lastIv.event].toLowerCase()})` : ''}. Waspadai bahaya yang menyertai penanganan gangguan sesuai SOP.
              </p>
            )}
          </Card>

          <Card title="Rekomendasi pencegahan" finding={recs.length ? `${recs.length} tindakan disarankan` : 'Tidak ada tindakan mendesak'}>
            {recs.length === 0 ? (
              <p className="text-sm text-muted">Semua indikator yang diisi dalam batas aman.</p>
            ) : (
              <ul className="space-y-2">
                {recs.map((r) => (
                  <li key={r.key} className="flex items-start gap-2 text-sm">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL[r.level].color }} aria-hidden />
                    {r.text}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3">
              <Disclaimer />
            </div>
          </Card>
        </div>
      </div>

      <Card
        id="hs-lingkungan"
        title="Dampak lingkungan selama NPT"
        finding={snap ? `NPT sejauh ini ${duration(snap.stateMinutes[2])}, setara ${liters(snap.dieselL)} diesel dan ${co2(snap.co2Kg)}` : 'Belum ada log operasi'}
      >
        {snap ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <EnvTile icon={Gauge} label="Durasi NPT" value={duration(snap.stateMinutes[2])} sub={`${num(snap.nptIntervals, 0)} interval S3`} />
            <EnvTile icon={Fuel} label="Diesel terpakai selama NPT" value={liters(snap.dieselL)} sub={`${num(ws.params.dieselM3PerDay, 1)} m³/hari × durasi NPT`} />
            <EnvTile icon={Factory} label="Emisi CO₂ selama NPT" value={co2(snap.co2Kg)} sub={`diesel × ${num(ws.params.emissionFactor, 2)} kg CO₂/L`} />
          </div>
        ) : (
          <p className="text-sm text-muted">Isi log operasi di Data & Model untuk menghitung diesel dan CO₂.</p>
        )}
        <Explain className="mt-3">Diesel {SOURCES.find((s) => s.key === 'diesel')!.source}; faktor emisi: {SOURCES.find((s) => s.key === 'ef')!.source.toLowerCase()}.</Explain>
      </Card>

      <Card id="hs-insiden" title="Riwayat insiden & near miss" finding={`${incidents.length} catatan, ${openCount} masih terbuka`}>
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Field label="Waktu">
            <input type="datetime-local" className="w-full font-mono text-sm" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
          </Field>
          <Field label="Jenis">
            <select className="w-full" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as IncidentKind })}>
              {(Object.keys(INCIDENT_LABEL) as IncidentKind[]).map((k) => (
                <option key={k} value={k}>
                  {INCIDENT_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Keparahan">
            <select className="w-full" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as IncidentSeverity })}>
              <option value="rendah">Rendah</option>
              <option value="sedang">Sedang</option>
              <option value="tinggi">Tinggi</option>
            </select>
          </Field>
          <Field label="Lokasi">
            <input className="w-full" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="mis. rig floor" />
          </Field>
          <Field label="Deskripsi">
            <input className="w-full" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required />
          </Field>
          <Field label="Tindakan segera">
            <input className="w-full" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })} />
          </Field>
          <div className="md:col-span-2 xl:col-span-3">
            <button className="btn btn-primary" type="submit" disabled={!form.description.trim()}>
              <Plus size={16} /> Catat kejadian
            </button>
          </div>
        </form>
        {incidents.length > 0 && (
          <div className="table-wrap mt-4">
            <table className="dg-table min-w-[860px]">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Jenis</th>
                  <th>Keparahan</th>
                  <th>Lokasi</th>
                  <th>Deskripsi</th>
                  <th>Tindakan</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Hapus</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((x) => (
                  <tr key={x.id} className={cx(x.status === 'ditutup' && 'opacity-60')}>
                    <td className="num whitespace-nowrap font-mono text-xs">{x.time.replace('T', ' ')}</td>
                    <td className="whitespace-nowrap">{INCIDENT_LABEL[x.kind]}</td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: SEV_COLOR[x.severity] }} aria-hidden />
                        {x.severity[0].toUpperCase() + x.severity.slice(1)}
                      </span>
                    </td>
                    <td>{x.location || '—'}</td>
                    <td>{x.description}</td>
                    <td>{x.action || '—'}</td>
                    <td>
                      <select
                        aria-label="Status kejadian"
                        value={x.status}
                        onChange={(e) => setIncidents((list) => list.map((i) => (i.id === x.id ? { ...i, status: e.target.value as Incident['status'] } : i)))}
                      >
                        <option value="terbuka">Terbuka</option>
                        <option value="ditutup">Ditutup</option>
                      </select>
                    </td>
                    <td>
                      <button className="btn btn-ghost !px-2" onClick={() => setDel(x.id)} aria-label="Hapus catatan">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Explain className="mt-3">Kejadian yang masih terbuka menaikkan risiko HSSE: keparahan tinggi → Bahaya, lainnya → Waspada. Kejadian yang ditutup tidak dihitung.</Explain>
      </Card>

      <ConfirmDialog
        open={del !== null}
        title="Hapus catatan kejadian?"
        message="Catatan ini akan dihapus dari riwayat insiden & near miss."
        confirmLabel="Hapus"
        onCancel={() => setDel(null)}
        onConfirm={() => {
          setIncidents((x) => x.filter((i) => i.id !== del));
          setDel(null);
        }}
      />
    </div>
  );
}

function EnvTile({ icon: Icon, label, value, sub }: { icon: typeof Fuel; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface2 p-4">
      <div className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted">
        <Icon size={15} aria-hidden /> {label}
      </div>
      <div className="num mt-1 font-mono text-xl font-semibold">{value}</div>
      <div className="text-xs text-muted">{sub}</div>
    </div>
  );
}
