import { Check, Download, FileSpreadsheet, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Card,
  ConfirmDialog,
  cx,
  EmptyState,
  Explain,
  Field,
  Modal,
  NumberInput,
  PageHeader,
  StateBadge,
} from '../components/ui';
import { EVENT_LABEL } from '../engine/classify';
import { horizonSteps, SOURCES, type ModelParams } from '../engine/params';
import { parseLocal, toLocalString, formatDateTime } from '../engine/time';
import type { EventType, LogRow, RiskCategory, StateId } from '../engine/types';
import { duration } from '../lib/format';
import {
  COLUMNS,
  downloadBlob,
  downloadTemplateCsv,
  downloadTemplateXlsx,
  EVENT_INPUTS,
  newId,
  parseFile,
  rowsToAoa,
  aoaToXlsxBuffer,
  type ImportResult,
} from '../lib/io';
import { RISK_META, STATE_META } from '../lib/meta';
import { useAnalysis, useWorkspace, type Workspace } from '../store/workspace';
import { activateLog, activeLog, addLogs, defaultLogName, deleteLog, renameLog } from '../store/logs';

const TABS = [
  ['sumur', 'Identitas sumur'],
  ['parameter', 'Parameter model'],
  ['log', 'Log operasi'],
  ['klasifikasi', 'Hasil klasifikasi'],
  ['validasi', 'Validasi'],
] as const;

export default function DataPage() {
  const [sp, setSp] = useSearchParams();
  const tab = (sp.get('tab') ?? 'log') as (typeof TABS)[number][0];
  return (
    <div>
      <PageHeader
        title="Data & Model Management"
        desc="Semua angka di aplikasi dihitung dari data di halaman ini. Isi identitas sumur, atur parameter, lalu isi atau impor log operasi."
      />
      <div role="tablist" aria-label="Bagian data" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={cx(
              'min-h-[44px] whitespace-nowrap border-b-2 px-3 text-sm font-medium',
              tab === k ? 'border-accent2 text-ink' : 'border-transparent text-muted hover:text-ink',
            )}
            onClick={() => setSp({ tab: k }, { replace: true })}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === 'sumur' && <WellTab />}
      {tab === 'parameter' && <ParamsTab />}
      {tab === 'log' && <LogTab />}
      {tab === 'klasifikasi' && <ClassTab />}
      {tab === 'validasi' && (
        <Card title="Validasi model" finding="Validasi kini punya halaman sendiri: Actual vs Predicted">
          <p className="text-sm text-muted">
            Accuracy, precision, recall, F1, Brier score, MAE waktu ke NPT, confusion matrix, kalibrasi, dan rincian per titik ada di halaman
            Actual vs Predicted.
          </p>
          <Link to="/evaluasi" className="btn btn-primary mt-3">
            Buka Actual vs Predicted
          </Link>
        </Card>
      )}
    </div>
  );
}

function WellTab() {
  const { ws, update } = useWorkspace();
  const set = (patch: Partial<Workspace['well']>) => update((w) => ({ ...w, well: { ...w.well, ...patch } }));
  return (
    <Card title="Identitas sumur" finding="Sumur aktif yang dianalisis">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Nama sumur">
          <input className="w-full" value={ws.well.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Lapangan">
          <input className="w-full" value={ws.well.field} onChange={(e) => set({ field: e.target.value })} />
        </Field>
        <Field label="Operator">
          <input className="w-full" value={ws.well.operator} onChange={(e) => set({ operator: e.target.value })} />
        </Field>
        <Field label="Jenis rig">
          <input className="w-full" value={ws.well.rigType} onChange={(e) => set({ rigType: e.target.value })} />
        </Field>
        <Field label="Kedalaman target (m)">
          <NumberInput value={ws.well.targetDepth} min={0} onChange={(v) => set({ targetDepth: v })} />
        </Field>
        <Field label="Rencana durasi (hari)" hint="Dipakai Markov Reward Model untuk menjumlahkan dampak.">
          <NumberInput value={ws.well.planDays} min={0} onChange={(v) => set({ planDays: v })} />
        </Field>
      </div>
      <Explain className="mt-4">
        Struktur data sudah menyimpan ID sumur ({ws.well.id}) pada setiap baris log sehingga dapat dikembangkan ke banyak sumur.
        Versi ini menganalisis satu sumur aktif.
      </Explain>
    </Card>
  );
}

function ParamsTab() {
  const { ws, update } = useWorkspace();
  const p = ws.params;
  const setP = (patch: Partial<ModelParams>) => update((w) => ({ ...w, params: { ...w.params, ...patch } }));
  const setTh = (k: keyof ModelParams['thresholds'], v: number | null) =>
    v !== null && setP({ thresholds: { ...p.thresholds, [k]: v / 100 } });
  const [lim, setLim] = useState(p.limits);
  useEffect(() => setLim(p.limits), [p.limits]);
  const limOk = lim.medium > 0 && lim.medium < lim.high && lim.high < lim.critical && lim.critical <= 100;
  const src = (k: string) => SOURCES.find((s) => s.key === k)?.source;

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Biaya & emisi" finding="Nilai konsekuensi per interval NPT">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tarif rig (US$/hari)" hint={src('rig')}>
            <NumberInput value={p.rigRate} min={0} onChange={(v) => v !== null && setP({ rigRate: v })} />
          </Field>
          <Field label="Pembanding tarif (US$/hari)" hint={src('rig2')}>
            <NumberInput value={p.rigRateCompare} min={0} onChange={(v) => v !== null && setP({ rigRateCompare: v })} />
          </Field>
          <Field label="Tarif dibayar saat NPT (%)" hint={src('paid')}>
            <NumberInput value={p.nptPaidPct} min={0} max={100} onChange={(v) => v !== null && setP({ nptPaidPct: v })} />
          </Field>
          <Field label="Konsumsi diesel (m³/hari)" hint={src('diesel')}>
            <NumberInput value={p.dieselM3PerDay} min={0} onChange={(v) => v !== null && setP({ dieselM3PerDay: v })} />
          </Field>
          <Field label="Faktor emisi (kg CO₂/L)" hint={src('ef')}>
            <NumberInput value={p.emissionFactor} min={0} onChange={(v) => v !== null && setP({ emissionFactor: v })} />
          </Field>
        </div>
      </Card>

      <Card title="Interval & horizon" finding={`H = ${horizonSteps(p)} interval (${duration(horizonSteps(p) * p.intervalMin)})`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Durasi interval (menit)" hint="Setiap blok aktivitas dipecah menjadi interval ini.">
            <NumberInput value={p.intervalMin} min={1} onChange={(v) => v !== null && v >= 1 && setP({ intervalMin: v })} />
          </Field>
          <Field label="Horizon prediksi H (menit)" hint="Asumsi awal aplikasi; sesuaikan kebutuhan operasi." info="Rentang waktu ke depan untuk menghitung peluang NPT.">
            <NumberInput value={p.horizonMin} min={1} onChange={(v) => v !== null && v >= 1 && setP({ horizonMin: v })} />
          </Field>
          <Field label="Kenaikan IR pemicu peringatan (poin)" hint="Saat status berpindah dan IR naik sebesar ini.">
            <NumberInput value={p.alertRisePoints} min={0} max={100} onChange={(v) => v !== null && setP({ alertRisePoints: v })} />
          </Field>
        </div>
      </Card>

      <Card title="Ambang S2 (Abnormal)" finding="Penyimpangan dari baseline median 8 baris S1 terakhir">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="ROP turun ≥ (%)">
            <NumberInput value={+(p.thresholds.ropDrop * 100).toFixed(4)} min={0} max={100} onChange={(v) => setTh('ropDrop', v)} />
          </Field>
          <Field label="Torsi naik ≥ (%)">
            <NumberInput value={+(p.thresholds.torqueRise * 100).toFixed(4)} min={0} onChange={(v) => setTh('torqueRise', v)} />
          </Field>
          <Field label="Tekanan pompa berubah ≥ (%)">
            <NumberInput value={+(p.thresholds.pumpChange * 100).toFixed(4)} min={0} onChange={(v) => setTh('pumpChange', v)} />
          </Field>
          <Field label="Laju alir berubah ≥ (%)">
            <NumberInput value={+(p.thresholds.flowChange * 100).toFixed(4)} min={0} onChange={(v) => setTh('flowChange', v)} />
          </Field>
        </div>
      </Card>

      <Card title="Batas kategori risiko" finding="Nilai awal, wajib dikalibrasi">
        <div className="grid gap-4 sm:grid-cols-3">
          {(['medium', 'high', 'critical'] as const).map((k, i) => (
            <Field key={k} label={`${RISK_META[(i + 1) as RiskCategory].name} mulai IR ≥`}>
              <NumberInput value={lim[k]} min={0} max={100} onChange={(v) => v !== null && setLim({ ...lim, [k]: v })} />
            </Field>
          ))}
        </div>
        {!limOk && <p role="alert" className="mt-3 text-sm text-s3">Urutan harus Medium &lt; High &lt; Critical ≤ 100.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!limOk} onClick={() => setP({ limits: lim })}>
            Terapkan batas
          </button>
          <span className="self-center text-xs text-muted">
            Aktif: {p.limits.medium} / {p.limits.high} / {p.limits.critical}. Lihat tab Validasi untuk saran kalibrasi.
          </span>
        </div>
      </Card>
    </div>
  );
}

const EVENT_OPTIONS: EventType[] = ['', 'stuck_pipe', 'lost_circulation', 'equipment_failure', 'npt_other', 'recovery'];
const PAGE = 25;

type ImportMode = 'separate' | 'merge-new' | 'replace-active' | 'append-active';
interface PendingFile {
  key: string;
  fileName: string;
  name: string;
  include: boolean;
  result: ImportResult | null;
  error: string | null;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'log_operasi';

function rangeOf(rows: LogRow[]): string {
  let lo = Infinity;
  let hi = -Infinity;
  for (const r of rows) {
    const s = parseLocal(r.start);
    const e = parseLocal(r.end);
    if (Number.isFinite(s)) lo = Math.min(lo, s);
    if (Number.isFinite(e)) hi = Math.max(hi, e);
    else if (Number.isFinite(s)) hi = Math.max(hi, s);
  }
  if (!Number.isFinite(lo)) return '—';
  return `${formatDateTime(lo).slice(0, 10)} – ${formatDateTime(hi).slice(0, 10)}`;
}

/** Hapus status peringatan milik satu log (dipakai saat isi log diganti). */
const clearAlerts = (w: Workspace, logId: string): Workspace => ({
  ...w,
  alertStatus: Object.fromEntries(Object.entries(w.alertStatus).filter(([k]) => !k.startsWith(`${logId}:`))),
});

function LogTab() {
  const { ws, update } = useWorkspace();
  const rows = ws.rows;
  const logs = ws.logs ?? [];
  const active = activeLog(ws);
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<PendingFile[] | null>(null);
  const [mode, setMode] = useState<ImportMode>('separate');
  const [mergeName, setMergeName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);

  useEffect(() => setPage(0), [ws.activeLogId]);

  const setRows = (fn: (r: LogRow[]) => LogRow[]) => update((w) => ({ ...w, rows: fn(w.rows) }));
  const patch = (id: string, p: Partial<LogRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const addRow = () => {
    const last = rows[rows.length - 1];
    const startMs = last ? parseLocal(last.end) : NaN;
    const start = Number.isFinite(startMs) ? toLocalString(startMs) : '';
    const end = Number.isFinite(startMs) ? toLocalString(startMs + ws.params.intervalMin * 60000) : '';
    setRows((rs) => [
      ...rs,
      {
        id: newId(),
        wellId: ws.well.id,
        start,
        end,
        activity: '',
        depth: last?.depth ?? null,
        rop: null,
        wob: null,
        rpm: null,
        torque: null,
        pumpPressure: null,
        flowRate: null,
        event: '',
        manualState: null,
      },
    ]);
    setPage(Math.floor(rows.length / PAGE));
  };

  const onFiles = async (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (files.length === 0) return;
    setError(null);
    setNotice(null);
    const parsed = await Promise.all(
      files.map(async (f, k): Promise<PendingFile> => {
        try {
          const result = await parseFile(f, ws.well.id);
          return {
            key: `${k}-${f.name}`,
            fileName: f.name,
            name: defaultLogName(f.name),
            include: result.rows.length > 0,
            result,
            error: result.rows.length === 0 ? 'Tidak ada baris yang terbaca. Periksa header kolom sesuai template.' : null,
          };
        } catch (e) {
          return { key: `${k}-${f.name}`, fileName: f.name, name: defaultLogName(f.name), include: false, result: null, error: `Gagal membaca file: ${e instanceof Error ? e.message : String(e)}` };
        }
      }),
    );
    if (fileRef.current) fileRef.current.value = '';
    setMode(files.length > 1 || rows.length > 0 ? 'separate' : 'replace-active');
    setMergeName(files.length > 1 ? 'Log Operasi Gabungan' : '');
    setPending(parsed);
  };

  const chosen = (pending ?? []).filter((p) => p.include && p.result && p.result.rows.length > 0);
  const chosenRows = chosen.reduce((s, p) => s + p.result!.rows.length, 0);

  const applyImport = () => {
    if (!chosen.length) return;
    const items = chosen.map((p) => ({ name: p.name, rows: p.result!.rows }));
    const allRows = items.flatMap((i) => i.rows);
    let msg = '';
    update((w0) => {
      let w = w0;
      const act = activeLog(w);
      if (mode === 'replace-active') {
        w = clearAlerts({ ...w, rows: allRows }, act.id);
        if (items.length === 1 && act.rows.length === 0) w = renameLog(w, act.id, items[0].name);
        msg = `${allRows.length} baris dimuat ke "${activeLog(w).name}".`;
      } else if (mode === 'append-active') {
        w = clearAlerts({ ...w, rows: [...w.rows, ...allRows] }, act.id);
        msg = `${allRows.length} baris ditambahkan ke "${act.name}".`;
      } else if (mode === 'merge-new') {
        w = addLogs(w, [{ name: mergeName || 'Log Operasi Gabungan', rows: allRows }], true);
        msg = `${items.length} file digabung menjadi "${activeLog(w).name}" (${allRows.length} baris).`;
      } else {
        // Log aktif yang masih kosong diisi file pertama agar tidak tertinggal log kosong.
        let rest = items;
        if (act.rows.length === 0) {
          w = renameLog(clearAlerts({ ...w, rows: items[0].rows }, act.id), act.id, items[0].name);
          rest = items.slice(1);
          w = addLogs(w, rest, false);
        } else {
          w = addLogs(w, rest, true);
        }
        msg = `${items.length} log baru dibuat. Log aktif: "${activeLog(w).name}".`;
      }
      return w;
    });
    setNotice(msg);
    setPending(null);
  };

  const exportRows = async (kind: 'csv' | 'xlsx') => {
    const aoa = rowsToAoa(rows);
    const base = slug(active.name);
    if (kind === 'xlsx') downloadBlob(new Blob([await aoaToXlsxBuffer(aoa)], { type: 'application/octet-stream' }), `${base}.xlsx`);
    else
      downloadBlob(
        new Blob(['﻿' + aoa.map((r) => r.map((v) => String(v).replace(/;/g, ',')).join(';')).join('\n')], { type: 'text/csv;charset=utf-8' }),
        `${base}.csv`,
      );
  };

  const startRename = (id: string, current: string) => {
    setRenaming(id);
    setNameDraft(current);
  };
  const saveRename = () => {
    if (renaming && nameDraft.trim()) update((w) => renameLog(w, renaming, nameDraft));
    setRenaming(null);
  };
  const renameInput = (
    <span className="flex flex-wrap items-center gap-2">
      <input
        aria-label="Nama log operasi"
        className="min-w-0 flex-1 basis-56 font-sans text-[15px]"
        value={nameDraft}
        autoFocus
        maxLength={80}
        onChange={(e) => setNameDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') saveRename();
          if (e.key === 'Escape') setRenaming(null);
        }}
        placeholder="mis. Log Operasi Ledok, Cepu"
      />
      <button className="btn btn-primary !min-h-[40px] !px-3" onClick={saveRename} disabled={!nameDraft.trim()}>
        <Check size={16} /> Simpan
      </button>
      <button className="btn !min-h-[40px] !px-3" onClick={() => setRenaming(null)}>
        Batal
      </button>
    </span>
  );

  return (
    <div className="space-y-4">
      <Card
        title="Impor log operasi"
        finding="Pilih satu atau beberapa file sekaligus: CSV (koma/titik koma, desimal koma) dan Excel .xlsx"
        actions={
          <>
            <button className="btn" onClick={downloadTemplateCsv}>
              <Download size={16} /> Template CSV
            </button>
            <button className="btn" onClick={downloadTemplateXlsx}>
              <FileSpreadsheet size={16} /> Template XLSX
            </button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <label className="btn btn-primary cursor-pointer">
            <Upload size={16} /> Pilih file CSV / XLSX
            <input ref={fileRef} type="file" multiple accept=".csv,.txt,.xlsx,.xls" className="sr-only" onChange={(e) => onFiles(e.target.files)} />
          </label>
          <span className="text-sm text-muted">Tahan Ctrl / Shift untuk memilih beberapa file. Setiap file bisa dijadikan log tersendiri.</span>
        </div>
        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-s3/60 bg-s3/10 px-3 py-2 text-sm">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-3 rounded-lg border border-accent2/60 bg-accent/10 px-3 py-2 text-sm">
            {notice}
          </p>
        )}
        <details className="mt-3 text-sm text-muted">
          <summary className="cursor-pointer py-2 font-medium text-ink">Format kolom</summary>
          <p className="mt-1 break-words font-mono text-xs">{COLUMNS.join(' · ')}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>mulai/selesai: "YYYY-MM-DD HH:mm" atau "DD/MM/YYYY HH:mm".</li>
            <li>kejadian: {EVENT_INPUTS}.</li>
            <li>status_manual: S1, S2, S3, S4 atau kosong (jika diisi, mengalahkan klasifikasi otomatis).</li>
            <li>Kolom kosong diabaikan dalam klasifikasi.</li>
          </ul>
        </details>
      </Card>

      <Card
        title="Daftar log operasi"
        finding={`${logs.length} log tersimpan · aktif: ${active.name}`}
        actions={
          <button className="btn" onClick={() => update((w) => addLogs(w, [{ name: `Log Operasi ${(w.logs?.length ?? 0) + 1}`, rows: [] }], true))}>
            <Plus size={16} /> Log kosong baru
          </button>
        }
      >
        <div className="table-wrap">
          <table className="dg-table min-w-[640px]">
            <thead>
              <tr>
                <th>Nama log</th>
                <th>Baris</th>
                <th>Rentang data</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => {
                const isActive = l.id === active.id;
                return (
                  <tr key={l.id} className={cx(isActive && 'bg-accent/10')}>
                    <td className="min-w-[240px]">
                      {renaming === l.id ? (
                        renameInput
                      ) : (
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{l.name}</span>
                          {isActive && <span className="rounded-full border border-accent2/70 bg-accent/20 px-2 py-0.5 text-[11px] font-semibold">Aktif</span>}
                        </span>
                      )}
                    </td>
                    <td className="num font-mono">{l.rows.length}</td>
                    <td className="num whitespace-nowrap font-mono text-xs">{rangeOf(l.rows)}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {!isActive && (
                          <button className="btn !min-h-[36px] !px-3 text-xs" onClick={() => update((w) => activateLog(w, l.id))}>
                            Aktifkan
                          </button>
                        )}
                        <button className="btn !min-h-[36px] !px-2 text-xs" onClick={() => startRename(l.id, l.name)} aria-label={`Ganti nama ${l.name}`}>
                          <Pencil size={14} /> Ganti nama
                        </button>
                        <button className="btn btn-ghost !min-h-[36px] !px-2" onClick={() => setConfirmDelete(l.id)} aria-label={`Hapus ${l.name}`}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Explain className="mt-2">Semua halaman (Dashboard, Monitoring, Prediction, dan lainnya) menganalisis log yang aktif.</Explain>
      </Card>

      <Card
        title="Log operasi (dapat diedit)"
        finding={
          renaming === active.id ? (
            renameInput
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <span>{active.name}</span>
              <button className="btn btn-ghost !min-h-[32px] !px-2 text-xs font-normal" onClick={() => startRename(active.id, active.name)} aria-label="Ganti nama log aktif">
                <Pencil size={14} /> Ganti nama
              </button>
              <span className="text-sm font-normal text-muted">· {rows.length ? `${rows.length} blok aktivitas` : 'belum ada baris'}</span>
            </span>
          )
        }
        actions={
          <>
            {logs.length > 1 && (
              <select aria-label="Pilih log aktif" value={active.id} onChange={(e) => update((w) => activateLog(w, e.target.value))} className="max-w-[220px]">
                {logs.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            )}
            <button className="btn" onClick={addRow}>
              <Plus size={16} /> Tambah baris
            </button>
            {rows.length > 0 && (
              <>
                <button className="btn" onClick={() => exportRows('csv')}>
                  <Download size={16} /> CSV
                </button>
                <button className="btn" onClick={() => exportRows('xlsx')}>
                  <Download size={16} /> XLSX
                </button>
                <button className="btn btn-danger" onClick={() => setConfirmClear(true)}>
                  <Trash2 size={16} /> Kosongkan log
                </button>
              </>
            )}
          </>
        }
      >
        {rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">Impor file di atas atau tambah baris secara manual.</p>
        ) : (
          <>
            <div className="table-wrap">
              <table className="dg-table min-w-[1400px]">
                <thead>
                  <tr>
                    <th>Mulai</th>
                    <th>Selesai</th>
                    <th>Aktivitas</th>
                    <th>Kedalaman (m)</th>
                    <th>ROP (m/jam)</th>
                    <th>WOB (klbf)</th>
                    <th>RPM</th>
                    <th>Torsi (kft·lbf)</th>
                    <th>Tek. pompa (psi)</th>
                    <th>Laju alir (gpm)</th>
                    <th>Kejadian</th>
                    <th>Status manual</th>
                    <th>
                      <span className="sr-only">Hapus</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {view.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <input type="datetime-local" aria-label="Mulai" className="w-[190px] font-mono text-xs" value={r.start} onChange={(e) => patch(r.id, { start: e.target.value })} />
                      </td>
                      <td>
                        <input type="datetime-local" aria-label="Selesai" className="w-[190px] font-mono text-xs" value={r.end} onChange={(e) => patch(r.id, { end: e.target.value })} />
                      </td>
                      <td>
                        <input aria-label="Aktivitas" className="w-[200px]" value={r.activity} onChange={(e) => patch(r.id, { activity: e.target.value })} />
                      </td>
                      {(['depth', 'rop', 'wob', 'rpm', 'torque', 'pumpPressure', 'flowRate'] as const).map((k) => (
                        <td key={k}>
                          <NumberInput ariaLabel={k} className="!w-[96px]" value={r[k]} onChange={(v) => patch(r.id, { [k]: v })} />
                        </td>
                      ))}
                      <td>
                        <select aria-label="Kejadian" value={r.event} onChange={(e) => patch(r.id, { event: e.target.value as EventType })}>
                          {EVENT_OPTIONS.map((o) => (
                            <option key={o} value={o}>
                              {o === '' ? '—' : EVENT_LABEL[o]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          aria-label="Status manual"
                          value={r.manualState === null ? '' : String(r.manualState)}
                          onChange={(e) => patch(r.id, { manualState: e.target.value === '' ? null : (Number(e.target.value) as StateId) })}
                        >
                          <option value="">Otomatis</option>
                          {[0, 1, 2, 3].map((s) => (
                            <option key={s} value={s}>
                              {STATE_META[s as StateId].code}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button className="btn btn-ghost !px-2" aria-label="Hapus baris" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} pages={pages} setPage={setPage} />
          </>
        )}
      </Card>

      <Modal open={pending !== null} title={pending && pending.length > 1 ? `Impor ${pending.length} file` : `Impor ${pending?.[0]?.fileName ?? ''}`} onClose={() => setPending(null)}>
        {pending && (
          <div className="space-y-4 text-sm">
            <ul className="space-y-2">
              {pending.map((p) => (
                <li key={p.key} className={cx('rounded-lg border p-3', p.error ? 'border-s3/60 bg-s3/5' : 'border-line bg-surface2')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex min-h-[32px] items-center gap-2">
                      <input
                        type="checkbox"
                        checked={p.include}
                        disabled={!!p.error}
                        onChange={(e) => setPending((ps) => ps!.map((q) => (q.key === p.key ? { ...q, include: e.target.checked } : q)))}
                      />
                      <span className="break-all font-mono text-xs">{p.fileName}</span>
                    </label>
                    {p.result && <span className="num ml-auto font-mono text-xs text-muted">{p.result.rows.length} baris</span>}
                  </div>
                  {p.error ? (
                    <p className="mt-1 text-xs text-s3">{p.error}</p>
                  ) : (
                    <>
                      {mode === 'separate' && (
                        <label className="mt-2 block">
                          <span className="sr-only">Nama log untuk {p.fileName}</span>
                          <input
                            className="w-full"
                            value={p.name}
                            maxLength={80}
                            onChange={(e) => setPending((ps) => ps!.map((q) => (q.key === p.key ? { ...q, name: e.target.value } : q)))}
                            placeholder="Nama log, mis. Log Operasi Ledok, Cepu"
                          />
                        </label>
                      )}
                      {p.result!.missingColumns.length > 0 && <p className="mt-1 text-xs text-muted">Kolom tidak ditemukan (dianggap kosong): {p.result!.missingColumns.join(', ')}</p>}
                      {p.result!.warnings.length > 0 && (
                        <details className="mt-1 text-xs text-muted">
                          <summary className="cursor-pointer">{p.result!.warnings.length} peringatan baca data</summary>
                          <ul className="mt-1 max-h-28 list-disc overflow-y-auto pl-5">
                            {p.result!.warnings.slice(0, 30).map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>

            <fieldset className="space-y-1.5">
              <legend className="label">Cara memasukkan</legend>
              {(
                [
                  ['separate', pending.length > 1 ? 'Setiap file menjadi log baru (bisa diberi nama)' : 'Jadikan log baru (bisa diberi nama)'],
                  ...(pending.length > 1 ? [['merge-new', 'Gabungkan semua file menjadi satu log baru'] as const] : []),
                  ['replace-active', `Ganti isi log aktif "${active.name}"`],
                  ...(rows.length > 0 ? [['append-active', `Tambahkan ke log aktif "${active.name}"`] as const] : []),
                ] as [ImportMode, string][]
              ).map(([m, label]) => (
                <label key={m} className="flex min-h-[36px] items-center gap-2">
                  <input type="radio" name="import-mode" checked={mode === m} onChange={() => setMode(m)} />
                  <span>{label}</span>
                </label>
              ))}
              {mode === 'merge-new' && (
                <input className="mt-1 w-full" value={mergeName} maxLength={80} onChange={(e) => setMergeName(e.target.value)} placeholder="Nama log gabungan" aria-label="Nama log gabungan" />
              )}
            </fieldset>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
              <span className="mr-auto text-xs text-muted">
                {chosen.length} file · {chosenRows} baris dipilih
              </span>
              <button className="btn" onClick={() => setPending(null)}>
                Batal
              </button>
              <button className="btn btn-primary" onClick={applyImport} disabled={chosen.length === 0}>
                <Upload size={16} /> Impor
              </button>
            </div>
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmClear}
        title={`Kosongkan "${active.name}"?`}
        message="Semua baris pada log ini akan dihapus dari browser. Log lain tidak terpengaruh. Ekspor CSV/XLSX terlebih dahulu jika masih diperlukan."
        confirmLabel="Kosongkan"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          update((w) => clearAlerts({ ...w, rows: [] }, active.id));
          setConfirmClear(false);
          setPage(0);
        }}
      />
      <ConfirmDialog
        open={confirmDelete !== null}
        title={`Hapus "${logs.find((l) => l.id === confirmDelete)?.name ?? ''}"?`}
        message="Log ini beserta seluruh barisnya akan dihapus dari browser. Tindakan ini tidak dapat dibatalkan."
        confirmLabel="Hapus log"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          const id = confirmDelete!;
          update((w) => deleteLog(clearAlerts(w, id), id));
          setConfirmDelete(null);
        }}
      />
    </div>
  );
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (n: number) => void }) {
  if (pages <= 1) return null;
  return (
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
  );
}

const RULE_LABEL: Record<string, string> = {
  manual: '1 · Manual',
  event_npt: '2 · Kejadian NPT',
  event_recovery: '3 · Pemulihan',
  deviation: '4 · Penyimpangan',
  normal: '5 · Normal',
};

function ClassTab() {
  const a = useAnalysis();
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<'all' | StateId>('all');
  const rows = useMemo(() => (filter === 'all' ? a.classified : a.classified.filter((r) => r.state === filter)), [a, filter]);
  if (!a.classified.length) return <EmptyState />;
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const counts = [0, 1, 2, 3].map((s) => a.classified.filter((r) => r.state === s).length);
  return (
    <Card
      title="Hasil klasifikasi per baris"
      finding={`${a.classified.length} baris → ${a.intervals.length} interval ${a.intervalMin} menit${a.invalidRows ? `, ${a.invalidRows} baris diabaikan karena waktu tidak valid` : ''}`}
      actions={
        <select aria-label="Filter status" value={String(filter)} onChange={(e) => { setFilter(e.target.value === 'all' ? 'all' : (Number(e.target.value) as StateId)); setPage(0); }}>
          <option value="all">Semua status</option>
          {[0, 1, 2, 3].map((s) => (
            <option key={s} value={s}>
              {STATE_META[s as StateId].code} {STATE_META[s as StateId].name} ({counts[s]})
            </option>
          ))}
        </select>
      }
    >
      <Explain className="mb-3">
        Urutan aturan: (1) status manual, (2) kejadian NPT → S3, (3) pemulihan → S4, (4) parameter menyimpang dari baseline → S2,
        (5) selain itu → S1 dan menjadi baseline.
      </Explain>
      <div className="table-wrap">
        <table className="dg-table min-w-[860px]">
          <thead>
            <tr>
              <th>Mulai</th>
              <th>Durasi</th>
              <th>Interval</th>
              <th>Aktivitas</th>
              <th>Status</th>
              <th>Aturan</th>
              <th>Alasan</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * PAGE, page * PAGE + PAGE).map((r) => (
              <tr key={r.id} className={r.valid ? '' : 'opacity-60'}>
                <td className="num whitespace-nowrap font-mono text-xs">{Number.isFinite(r.startMs) ? formatDateTime(r.startMs) : '—'}</td>
                <td className="whitespace-nowrap">{r.valid ? duration(r.durationMin) : '—'}</td>
                <td className="num font-mono">{r.nIntervals}</td>
                <td className="max-w-[200px] truncate">{r.activity || '—'}</td>
                <td>
                  <StateBadge s={r.state} />
                </td>
                <td className="whitespace-nowrap text-xs text-muted">{RULE_LABEL[r.rule]}</td>
                <td className="text-xs">
                  <ul className="space-y-0.5">
                    {r.reasons.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pages={pages} setPage={setPage} />
    </Card>
  );
}
