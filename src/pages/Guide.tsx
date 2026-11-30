import { ArrowDown, ArrowRight } from 'lucide-react';
import { Fragment } from 'react';
import { Card, Disclaimer, PageHeader } from '../components/ui';
import { SOURCES, DEFAULT_PARAMS } from '../engine/params';
import type { StateId } from '../engine/types';
import { GLOSSARY } from '../lib/glossary';
import { STATE_META } from '../lib/meta';
import { SectionNav } from '../components/ux';

const th = DEFAULT_PARAMS.thresholds;
const STATES: { s: StateId; def: string; from: string; ex: string }[] = [
  {
    s: 0,
    def: 'Operasi pengeboran berlangsung normal dan produktif.',
    from: 'Tidak ada kejadian, dan parameter berada dalam batas baseline (median 8 baris S1 terakhir).',
    ex: 'Drilling dengan ROP, torsi, tekanan pompa, dan laju alir stabil.',
  },
  {
    s: 1,
    def: 'Terjadi penyimpangan parameter atau penurunan kinerja operasi yang berpotensi menimbulkan NPT.',
    from: `ROP turun ≥${th.ropDrop * 100}%, torsi naik ≥${th.torqueRise * 100}%, tekanan pompa atau laju alir berubah ≥${th.pumpChange * 100}% dari baseline (dapat diatur).`,
    ex: 'Torsi melonjak saat drilling, atau tekanan pompa dan laju alir turun bersamaan.',
  },
  {
    s: 2,
    def: 'Operasi mengalami gangguan sehingga tidak menghasilkan kemajuan pengeboran.',
    from: 'Kolom kejadian berisi stuck pipe, lost circulation, kegagalan peralatan, atau NPT lainnya.',
    ex: 'Jarring untuk membebaskan pipa yang terjepit; perbaikan top drive.',
  },
  {
    s: 3,
    def: 'Tahap penanganan gangguan dan pemulihan operasi sebelum pengeboran kembali normal.',
    from: 'Kolom kejadian berisi pemulihan.',
    ex: 'Sirkulasi dan pengondisian lumpur setelah pipa bebas; uji fungsi peralatan.',
  },
];

const FLOW = ['Data log operasi', 'Klasifikasi S1–S4', 'Rantai Markov (matriks P)', 'Indeks Risiko & MFPT', 'Peringatan dini', 'Rekomendasi mitigasi', 'Markov Reward Model'];

const FEATURES: [string, string, string][] = [
  ['Operational Monitoring', 'Status operasi pengeboran terkini', 'Dashboard, Live Monitoring'],
  ['NPT Prediction', 'Probabilitas NPT dalam horizon prediksi', 'NPT Prediction'],
  ['NPT Risk Index', 'Skor dan kategori risiko', 'Dashboard, Early Warning'],
  ['Time to NPT Estimation', 'Estimasi waktu menuju NPT', 'NPT Prediction, Dashboard'],
  ['Early Warning', 'Notifikasi ketika risiko meningkat', 'Early Warning'],
  ['Mitigation Recommendation', 'Rekomendasi evaluasi berdasarkan pola gangguan', 'Mitigation'],
  ['Economic Impact', 'Estimasi kerugian dan potensi penghematan biaya', 'Scenario & Impact'],
  ['Carbon Impact', 'Estimasi konsumsi diesel dan emisi CO₂', 'Scenario & Impact, HSSE Monitoring'],
  ['Actual vs Predicted', 'Accuracy, precision, recall, F1, Brier score, MAE waktu ke NPT', 'Actual vs Predicted'],
  ['Mitigation Tracking', 'Status tindak lanjut, penanggung jawab, waktu, dan hasil tindakan', 'Mitigation'],
  ['HSSE Monitoring', 'Risiko HSSE (terpisah dari IR NPT), insiden & near miss, rekomendasi pencegahan', 'HSSE Monitoring'],
  ['Scenario Simulation', 'Efek skenario mitigasi pada matriks, IR, MFPT, biaya, diesel, CO₂', 'Scenario & Impact'],
];

const USAGE = [
  'Masukkan atau impor data operasional pengeboran.',
  'Data diperiksa dan diklasifikasikan untuk menentukan status operasi.',
  'Rantai Markov menghitung peluang transisi dan memperkirakan kemungkinan NPT pada periode berikutnya.',
  'Hasilnya membentuk Indeks Risiko NPT dan estimasi waktu menuju gangguan, lalu menentukan tingkat peringatan.',
  'Markov Reward Model menghitung estimasi konsekuensi ekonomi dan lingkungan.',
  'Tim operasional memantau dashboard, mengevaluasi potensi gangguan, dan menentukan tindakan preventif sesuai prosedur.',
];

const PHASES = [
  ['Tahap 1', 'Pengumpulan dan integrasi data historis pengeboran untuk membangun basis data dan model awal.'],
  ['Tahap 2', 'Pengujian model dengan data historis dan pengembangan prototipe aplikasi.'],
  ['Tahap 3', 'Uji coba terbatas pada operasi dengan data memadai; peringatan dibandingkan dengan kondisi aktual dan evaluasi tim.'],
  ['Tahap 4', 'Penyempurnaan model berdasarkan uji coba sebelum penerapan lebih luas, melibatkan tim pengeboran, drilling engineer, dan HSSE.'],
];

const LIMITS = [
  'Rantai Markov orde satu: kondisi berikutnya hanya bergantung pada status saat ini, bukan urutan kejadian sebelumnya.',
  'Matriks bersifat stasioner: peluang dianggap sama sepanjang data, padahal kondisi lubang dan formasi berubah dengan kedalaman.',
  'Kualitas hasil bergantung pada kelengkapan log dan konsistensi pencatatan jenis kejadian.',
  'Batas kategori 25/50/75 adalah nilai awal dan wajib dikalibrasi dengan data historis operator.',
  'Skenario mitigasi adalah asumsi, bukan hasil pengukuran; penghematan aktual perlu diuji lapangan.',
  'Akun dan data tersimpan di browser ini saja (prototipe); belum ada server, enkripsi data, atau kontrol akses multi-pengguna.',
  'Mode Live Monitoring adalah simulasi dari data historis, belum terhubung ke sensor rig waktu nyata.',
];

export default function GuidePage() {
  return (
    <div className="space-y-4">
      <PageHeader title="Panduan" desc="Penjelasan status, alur kerja, istilah, dan asumsi DRILLGUARD dalam bahasa sehari-hari." />

      <SectionNav
        sections={[
          { id: 'pd-status', label: 'Status S1–S4' },
          { id: 'pd-alur', label: 'Alur kerja' },
          { id: 'pd-fitur', label: 'Fitur & glosarium' },
          { id: 'pd-sumber', label: 'Asumsi & sumber' },
          { id: 'pd-penggunaan', label: 'Penggunaan & implementasi' },
          { id: 'pd-batas', label: 'Keterbatasan' },
        ]}
      />
      <section id="pd-status" aria-label="Status operasi">
        <h2 className="mb-3 text-lg font-semibold">Empat status operasi</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {STATES.map(({ s, def, from, ex }) => {
            const m = STATE_META[s];
            return (
              <article key={s} className="panel p-4" style={{ boxShadow: `inset 0 3px 0 ${m.color}` }}>
                <div className="flex items-center gap-2">
                  <span className="num rounded-md px-2 py-0.5 font-mono text-sm font-semibold" style={{ background: `${m.color}26`, border: `1px solid ${m.color}88` }}>
                    {m.code}
                  </span>
                  <h3 className="font-semibold">{m.name}</h3>
                </div>
                <p className="mt-2 text-sm">{def}</p>
                <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Dikenali dari</h4>
                <p className="text-sm text-muted">{from}</p>
                <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Contoh</h4>
                <p className="text-sm text-muted">{ex}</p>
              </article>
            );
          })}
        </div>
      </section>

      <Card id="pd-alur" title="Alur kerja" finding="Dari log operasi sampai estimasi dampak">
        <ol className="flex flex-col items-stretch gap-1 md:flex-row md:flex-wrap md:items-center">
          {FLOW.map((f, i) => (
            <Fragment key={f}>
              <li className="rounded-lg border border-line bg-surface2 px-3 py-2 text-center text-sm font-medium">
                <span className="num mr-1 font-mono text-accent2">{i + 1}</span>
                {f}
              </li>
              {i < FLOW.length - 1 && (
                <li aria-hidden className="flex justify-center text-muted">
                  <ArrowDown size={16} className="md:hidden" />
                  <ArrowRight size={16} className="hidden md:block" />
                </li>
              )}
            </Fragment>
          ))}
        </ol>
      </Card>

      <div id="pd-fitur" className="grid gap-4 lg:grid-cols-2">
        <Card title="Fitur" finding="Fitur utama aplikasi beserta halamannya">
          <div className="table-wrap">
            <table className="dg-table min-w-[480px]">
              <thead>
                <tr>
                  <th>Fitur</th>
                  <th>Informasi</th>
                  <th>Halaman</th>
                </tr>
              </thead>
              <tbody>
                {FEATURES.map(([a, b, c]) => (
                  <tr key={a}>
                    <td className="font-medium">{a}</td>
                    <td className="text-muted">{b}</td>
                    <td>{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Glosarium" finding="Istilah teknis dalam bahasa awam">
          <dl className="space-y-3">
            {['rop', 'wob', 'rpm', 'torque', 'npt', 'mfpt', 'markov', 'ir', 'mrm'].map((k) => (
              <div key={k}>
                <dt className="text-sm font-semibold">{GLOSSARY[k].term}</dt>
                <dd className="text-sm text-muted">{GLOSSARY[k].plain}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card id="pd-sumber" title="Asumsi & sumber" finding="Satu sumber per klaim; nilai default dapat diubah di Data & Model">
        <div className="table-wrap">
          <table className="dg-table min-w-[620px]">
            <thead>
              <tr>
                <th>Klaim</th>
                <th>Nilai</th>
                <th>Sumber</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map((s) => (
                <tr key={s.key}>
                  <td>{s.claim}</td>
                  <td className="num whitespace-nowrap font-mono">{s.value}</td>
                  <td className="text-muted">{s.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div id="pd-penggunaan" className="grid gap-4 lg:grid-cols-2">
        <Card title="Alur penggunaan" finding="Enam langkah dari data sampai tindakan preventif">
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {USAGE.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ol>
        </Card>
        <Card title="Tahap implementasi di PHE" finding="Bertahap sesuai kesiapan data">
          <ol className="space-y-3">
            {PHASES.map(([t, d]) => (
              <li key={t} className="flex gap-3 text-sm">
                <span className="num shrink-0 rounded-md border border-line bg-surface2 px-2 py-0.5 font-mono text-xs">{t}</span>
                <span>{d}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card id="pd-batas" title="Keterbatasan" finding="Hal yang perlu diingat saat menafsirkan hasil">
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {LIMITS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </Card>
      <Disclaimer />
    </div>
  );
}
