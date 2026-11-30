import { ArrowRight, BarChart3, ClipboardList, Network, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Explain, Modal, RiskBadge, StateBadge } from '../components/ui';
import { formatDateTime } from '../engine/time';
import type { RiskCategory } from '../engine/types';
import { duration, num } from '../lib/format';
import { useAuth } from '../store/auth';
import { activeLog } from '../store/logs';
import { useAnalysis, useWorkspace } from '../store/workspace';

const STEPS = [
  {
    icon: ClipboardList,
    title: 'Isi data',
    text: 'Impor log operasi (CSV/XLSX) atau isi tabel di Data & Model, lengkap dengan identitas sumur.',
    to: '/data',
    cta: 'Buka Data & Model',
  },
  {
    icon: Network,
    title: 'Klasifikasi S1–S4',
    text: 'Setiap baris log diberi status otomatis beserta alasannya, lalu dibentuk matriks transisi Markov.',
    to: '/prediksi',
    cta: 'Lihat NPT Prediction',
  },
  {
    icon: ShieldCheck,
    title: 'Pantau & mitigasi',
    text: 'Pantau Indeks Risiko, tanggapi peringatan dini, dan bandingkan dampak dengan dan tanpa mitigasi.',
    to: '/dashboard',
    cta: 'Buka Dashboard',
  },
];

const TOUR = [
  {
    title: 'Selamat datang di DRILLGUARD',
    body: 'Aplikasi ini memperkirakan peluang Non-Productive Time (NPT) dari pola perpindahan status operasi menggunakan rantai Markov.',
  },
  {
    title: '1 · Mulai dari data',
    body: 'Semua angka dihitung dari log operasi Anda. Unduh template di Data & Model, isi, lalu impor. Tanpa data, halaman menampilkan petunjuk, bukan angka karangan.',
  },
  {
    title: '2 · Baca status & risiko',
    body: 'S1 Normal, S2 Abnormal, S3 NPT, S4 Recovery. Indeks Risiko (0–100) = peluang NPT terjadi dalam horizon H. Warna selalu disertai teks dan ikon.',
  },
  {
    title: '3 · Gunakan bantuan',
    body: 'Tombol "Mode penjelasan" di atas menampilkan atau menyembunyikan teks bantuan. Ikon ⓘ menjelaskan istilah seperti ROP, WOB, dan MFPT.',
  },
];

export default function WelcomePage() {
  const user = useAuth((s) => s.user);
  const { ws, update } = useWorkspace();
  const a = useAnalysis();
  const [step, setStep] = useState(0);
  const tourOpen = !ws.tourDone;
  const closeTour = () => update((w) => ({ ...w, tourDone: true }));
  const last = a.irSeries[a.irSeries.length - 1];
  const first = a.intervals[0];
  const lastIv = a.intervals[a.intervals.length - 1];

  return (
    <div className="space-y-6">
      <section className="panel relative overflow-hidden p-6 sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #F28C28, transparent 70%)' }}
        />
        <p className="anim-rise text-sm font-medium text-muted">DRILLGUARD · Drilling Risk and Downtime Guard</p>
        <h1 className="anim-rise mt-2 text-2xl font-semibold sm:text-4xl" style={{ animationDelay: '0.1s' }}>
          Selamat datang, <span className="anim-shimmer">{user?.name}</span>
        </h1>
        <Explain className="anim-rise mt-3 max-w-2xl">
          Sistem peringatan dini Non-Productive Time berbasis rantai Markov. Pendukung keputusan, bukan pengganti penilaian engineer
          dan SOP operator.
        </Explain>

        <div className="anim-rise mt-6 rounded-xl border border-line bg-surface2 p-4" style={{ animationDelay: '0.2s' }}>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Status data akun</h2>
          {a.hasData ? (
            <div className="mt-2 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="text-muted">Sumur aktif</div>
                <div className="font-semibold">{ws.well.name || 'Belum diberi nama'}</div>
              </div>
              <div>
                <div className="text-muted">Log operasi aktif</div>
                <div className="font-semibold">{activeLog(ws).name}</div>
                <div className="num font-mono text-xs text-muted">
                  {num(ws.rows.length, 0)} baris · {num(a.intervals.length, 0)} interval · {ws.logs?.length ?? 1} log tersimpan
                </div>
              </div>
              <div>
                <div className="text-muted">Rentang data</div>
                <div className="num font-mono text-xs font-semibold">
                  {formatDateTime(first.timeMs)} – {formatDateTime(lastIv.timeMs + a.intervalMin * 60000)}
                </div>
                <div className="text-xs text-muted">{duration(a.intervals.length * a.intervalMin)}</div>
              </div>
              <div>
                <div className="text-muted">Kondisi terakhir</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <StateBadge s={last.state} />
                  <RiskBadge c={last.category as RiskCategory} />
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-sm">
              Belum ada log operasi di akun ini.{' '}
              <Link to="/data?tab=log" className="font-medium text-accent2 underline underline-offset-2">
                Isi data sumur
              </Link>{' '}
              untuk mulai.
            </p>
          )}
        </div>
      </section>

      <section aria-label="Tiga langkah">
        <h2 className="mb-3 text-lg font-semibold">Tiga langkah</h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="panel anim-rise flex flex-col gap-3 p-5" style={{ animationDelay: `${0.25 + i * 0.1}s` }}>
              <div className="flex items-center gap-3">
                <span className="num flex h-9 w-9 items-center justify-center rounded-full bg-accent/25 font-mono font-semibold text-accent2">
                  {i + 1}
                </span>
                <s.icon size={20} className="text-muted" aria-hidden />
                <h3 className="font-semibold">{s.title}</h3>
              </div>
              <p className="flex-1 text-sm text-muted">{s.text}</p>
              <Link to={s.to} className="btn self-start">
                {s.cta} <ArrowRight size={16} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => { setStep(0); update((w) => ({ ...w, tourDone: false })); }}>
          <BarChart3 size={16} /> Ulangi tour singkat
        </button>
      </div>

      <Modal open={tourOpen} title={TOUR[step].title} onClose={closeTour}>
        <p className="text-sm leading-relaxed">{TOUR[step].body}</p>
        <div className="mt-4 flex items-center gap-1" aria-label={`Langkah ${step + 1} dari ${TOUR.length}`}>
          {TOUR.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-accent2' : 'bg-line'}`} />
          ))}
        </div>
        <div className="mt-5 flex justify-between gap-2">
          <button className="btn btn-ghost" onClick={closeTour}>
            Lewati
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button className="btn" onClick={() => setStep(step - 1)}>
                Kembali
              </button>
            )}
            {step < TOUR.length - 1 ? (
              <button className="btn btn-primary" onClick={() => setStep(step + 1)}>
                Lanjut
              </button>
            ) : (
              <button className="btn btn-primary" onClick={closeTour}>
                Mulai
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
