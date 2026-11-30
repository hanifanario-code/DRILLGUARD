import type { ReactNode } from 'react';
import { invert } from '../engine/linalg';
import { riskCategory, riskWithinHorizon } from '../engine/markov';
import type { Analysis } from '../engine/pipeline';
import { formatDateTime } from '../engine/time';
import type { RiskLimits, StateId } from '../engine/types';
import { duration, num, pct } from '../lib/format';
import { RISK_META, STATE_META } from '../lib/meta';
import { Card, RiskBadge, StateBadge } from './ui';

const code = (i: number) => STATE_META[i as StateId].code;
const sub = (i: number, j: number) => `${'₁₂₃₄'[i]}${'₁₂₃₄'[j]}`;

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="relative grid grid-cols-[32px_minmax(0,1fr)] gap-3">
      <span className="num z-[1] flex h-8 w-8 items-center justify-center rounded-full border border-accent2/60 bg-surface font-mono text-sm font-semibold text-accent2">
        {n}
      </span>
      <div className="min-w-0 pb-6">
        <h3 className="font-semibold leading-8">{title}</h3>
        <div className="mt-1 space-y-2 text-sm">{children}</div>
      </div>
    </li>
  );
}

function Formula({ children }: { children: ReactNode }) {
  return <div className="num overflow-x-auto rounded-md border border-line bg-surface2 px-3 py-2 font-mono text-[13px]">{children}</div>;
}

function MiniMatrix({ rows, labels, digits = 3, highlight }: { rows: number[][]; labels: number[]; digits?: number; highlight?: number }) {
  return (
    <div className="table-wrap inline-block max-w-full">
      <table className="dg-table text-center">
        <thead>
          <tr>
            <th />
            {labels.map((l) => (
              <th key={l} className="!text-center">
                {code(l)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={highlight === labels[i] ? 'bg-accent/15' : undefined}>
              <th scope="row" className="!bg-transparent !text-left">
                {code(labels[i])}
              </th>
              {r.map((v, j) => (
                <td key={j} className="num font-mono">
                  {num(Math.abs(v) < 1e-9 ? 0 : v, digits)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Menampilkan jalur hitung dari status saat ini sampai IR dan MFPT, dengan angka sebenarnya. */
export function CalcSteps({ a, limits }: { a: Analysis; limits: RiskLimits }) {
  const n = a.intervals.length;
  const last = a.intervals[n - 1];
  const s = last.state;
  const row = a.classified[last.rowIndex];
  const counts = a.model.counts[s];
  const total = a.model.rowTotals[s];
  const P = a.model.P;
  const H = a.H;
  const curve = riskWithinHorizon(P, s, H).curve;
  const ir = 100 * curve[H];
  const cat = riskCategory(ir, limits);
  const others = [0, 1, 3];
  const Q = others.map((i) => others.map((j) => P[i][j]));
  const IminusQ = others.map((i, r) => others.map((j, c) => (r === c ? 1 : 0) - P[i][j]));
  const N = invert(IminusQ);
  const t = N ? N.map((r) => r.reduce((x, y) => x + y, 0)) : null;
  const tCur = s === 2 ? 0 : t ? t[others.indexOf(s)] : Infinity;
  const tFinite = Number.isFinite(tCur) && tCur >= 0;
  const showK = Array.from({ length: H }, (_, k) => k + 1);

  return (
    <Card
      id="pr-proses"
      title="Proses perhitungan"
      finding={
        <>
          Dari status {code(s)} saat ini, IR = {num(ir, 1)} ({RISK_META[cat].name}) dan waktu ke NPT{' '}
          {s === 2 ? 'nol (sedang NPT)' : tFinite ? `± ${duration(tCur * a.intervalMin)}` : '∞'}
        </>
      }
    >
      <ol className="relative before:absolute before:bottom-6 before:left-[15px] before:top-2 before:w-px before:bg-line">
        <Step n={1} title="Status operasi saat ini">
          <p className="flex flex-wrap items-center gap-2">
            <StateBadge s={s} long /> pada interval terakhir ({formatDateTime(last.timeMs)}), interval ke-{n} dari {n}.
          </p>
          <p className="text-muted">Dasar klasifikasi: {row?.reasons.join('; ')}</p>
          <Formula>π₀ = [{[0, 1, 2, 3].map((i) => (i === s ? 1 : 0)).join(', ')}] (S1, S2, S3, S4)</Formula>
        </Step>

        <Step n={2} title={`Probabilitas perpindahan dari ${code(s)}`}>
          <p className="text-muted">
            Dihitung dari {total} perpindahan yang keluar dari {code(s)} pada data: p<sub>ij</sub> = n<sub>ij</sub> / Σ<sub>j</sub> n<sub>ij</sub>.
          </p>
          {total === 0 ? (
            <p className="text-s2">Belum ada perpindahan keluar dari {code(s)}: data belum cukup, baris ini sementara dianggap bertahan.</p>
          ) : (
            <Formula>
              {counts.map((c, j) => (
                <div key={j}>
                  p{sub(s, j)} = {c} / {total} = {num(P[s][j], 3)}
                  {s === 1 && j === 2 ? '  ← S2 menuju NPT' : ''}
                </div>
              ))}
            </Formula>
          )}
          <p className="text-muted">Matriks lengkap P dan nᵢⱼ ada di bawah (diagram dan heatmap).</p>
        </Step>

        <Step n={3} title={`Indeks Risiko NPT dalam horizon H = ${H} interval (${duration(H * a.intervalMin)})`}>
          <p className="text-muted">
            Baris S3 dibuat menyerap (p₃₃ = 1) agar yang dihitung adalah NPT pertama. Lalu π(k) = π₀·P̃ᵏ, dan P(NPT ≤ k) = π(k)[S3].
          </p>
          <div className="table-wrap">
            <table className="dg-table text-center">
              <thead>
                <tr>
                  <th className="!text-left">k</th>
                  {showK.map((k) => (
                    <th key={k} className="!text-center">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="!bg-transparent !text-left !normal-case">
                    P(NPT ≤ k)
                  </th>
                  {showK.map((k) => (
                    <td key={k} className={`num font-mono ${k === H ? 'font-semibold text-ink' : ''}`}>
                      {pct(curve[k] * 100, 1)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <Formula>
            IR = 100 × P(NPT ≤ {H}) = 100 × {num(curve[H], 4)} = {num(ir, 1)}
          </Formula>
          <p className="flex flex-wrap items-center gap-2">
            Kategori: <RiskBadge c={cat} />
            <span className="text-muted">
              (batas Medium ≥ {limits.medium}, High ≥ {limits.high}, Critical ≥ {limits.critical})
            </span>
          </p>
        </Step>

        <Step n={4} title="Estimasi waktu menuju NPT (MFPT)">
          <p className="text-muted">Q = P tanpa baris & kolom S3. Lalu t = (I − Q)⁻¹·1, dikali durasi interval {a.intervalMin} menit.</p>
          <div className="flex flex-wrap items-start gap-4">
            <div>
              <div className="mb-1 text-xs text-muted">Q</div>
              <MiniMatrix rows={Q} labels={others} highlight={s} />
            </div>
            <div>
              <div className="mb-1 text-xs text-muted">(I − Q)⁻¹</div>
              {N ? <MiniMatrix rows={N} labels={others} digits={2} highlight={s} /> : <p className="text-s2">Matriks singular → ∞ (NPT tidak tercapai)</p>}
            </div>
          </div>
          {t && (
            <Formula>
              {others.map((i, k) => (
                <div key={i}>
                  t({code(i)}) = {Number.isFinite(t[k]) && t[k] >= 0 ? `${num(t[k], 2)} interval × ${a.intervalMin} menit = ${duration(t[k] * a.intervalMin)}` : '∞ (NPT tidak tercapai)'}
                  {i === s ? '  ← status saat ini' : ''}
                </div>
              ))}
            </Formula>
          )}
          {s === 2 && <p>Operasi sedang NPT, jadi waktu menuju NPT = 0.</p>}
        </Step>
      </ol>
      <p className="text-xs text-muted">
        Angka di atas sama dengan KPI di Dashboard karena keduanya memakai matriks dari seluruh data sampai interval terakhir.
      </p>
    </Card>
  );
}
