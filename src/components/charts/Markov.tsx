import { useState, type ReactNode } from 'react';
import type { Matrix, StateId } from '../../engine/types';
import { num, prob } from '../../lib/format';
import { STATE_META } from '../../lib/meta';
import { LegendRow } from '../ui';
import { useChartTheme } from './theme';

const POS: [number, number][] = [
  [120, 95],
  [420, 95],
  [420, 335],
  [120, 335],
];
const R = 46;
const CENTER: [number, number] = [270, 215];

const sub = (a: [number, number], b: [number, number]): [number, number] => [a[0] - b[0], a[1] - b[1]];
const add = (a: [number, number], b: [number, number]): [number, number] => [a[0] + b[0], a[1] + b[1]];
const mul = (a: [number, number], k: number): [number, number] => [a[0] * k, a[1] * k];
const unit = (a: [number, number]): [number, number] => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};
const bez = (p0: [number, number], c: [number, number], p1: [number, number], t: number): [number, number] => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p1[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p1[1],
];

/** Diagram rantai Markov interaktif: tebal panah ∝ p_ij, S2→S3 merah; arahkan/ketuk node atau panah untuk detail. */
export function MarkovDiagram({ P, insufficient, counts }: { P: Matrix; insufficient: boolean[]; counts?: Matrix }) {
  const c = useChartTheme();
  const [hoverNode, setHoverNode] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [edge, setEdge] = useState<[number, number] | null>(null);
  const node = hoverNode ?? pinned;
  const edges: { i: number; j: number; p: number }[] = [];
  P.forEach((row, i) => row.forEach((p, j) => p > 0 && !insufficient[i] && edges.push({ i, j, p })));
  const color = (i: number, j: number) => (i === 1 && j === 2 ? '#EF4444' : c.muted);
  const isOn = (i: number, j: number) => (edge ? edge[0] === i && edge[1] === j : node === null || node === i);
  const ordered = [...edges].sort((a, b) => Number(isOn(a.i, a.j)) - Number(isOn(b.i, b.j)));
  const rowTotal = (i: number) => (counts ? counts[i].reduce((x, y) => x + y, 0) : null);
  const code = (k: number) => STATE_META[k as StateId].code;

  let detail: ReactNode = 'Arahkan kursor atau ketuk node/panah untuk melihat detail peluang.';
  if (edge) {
    const [i, j] = edge;
    const tot = rowTotal(i);
    detail = (
      <>
        <strong className="text-ink">
          {code(i)} → {code(j)}
        </strong>
        : peluang {num(P[i][j], 3)}
        {counts && tot ? ` · ${counts[i][j]} dari ${tot} perpindahan yang keluar dari ${code(i)}` : ''}
      </>
    );
  } else if (node !== null) {
    const outs = edges.filter((e) => e.i === node).sort((a, b) => b.p - a.p);
    detail = insufficient[node] ? (
      <>
        <strong className="text-ink">{code(node)}</strong>: data belum cukup (belum ada perpindahan keluar).
      </>
    ) : (
      <>
        Dari <strong className="text-ink">{code(node)}</strong>:{' '}
        {outs.map((e, k) => (
          <span key={e.j}>
            {k > 0 && ' · '}
            {e.i === e.j ? 'bertahan' : `ke ${code(e.j)}`} {prob(e.p)}
          </span>
        ))}
        {pinned !== null && ' (ketuk lagi untuk melepas)'}
      </>
    );
  }

  return (
    <div>
      <svg
        viewBox="0 0 540 430"
        className="mx-auto h-auto w-full max-w-[560px] select-none"
        role="img"
        aria-label="Diagram rantai Markov empat status"
        onMouseLeave={() => {
          setHoverNode(null);
          setEdge(null);
        }}
      >
        <defs>
          {['#EF4444', c.muted].map((col, k) => (
            <marker key={k} id={`arr-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={col} />
            </marker>
          ))}
        </defs>
        {ordered.map(({ i, j, p }) => {
          const on = isOn(i, j);
          const strong = edge !== null && on;
          const w = 1.2 + 9 * p + (strong ? 2 : 0);
          const col = color(i, j);
          const marker = `url(#arr-${col === '#EF4444' ? 0 : 1})`;
          const baseOpacity = col === '#EF4444' ? 0.95 : 0.7;
          let d: string;
          let lp: [number, number];
          if (i === j) {
            const out = unit(sub(POS[i], CENTER));
            const base = add(POS[i], mul(out, R));
            const perp: [number, number] = [-out[1], out[0]];
            const a = add(base, mul(perp, 16));
            const b = add(base, mul(perp, -16));
            const far = add(POS[i], mul(out, R + 52));
            const c1 = add(far, mul(perp, 34));
            const c2 = add(far, mul(perp, -34));
            lp = add(POS[i], mul(out, R + 66));
            d = `M${a[0]},${a[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${b[0]},${b[1]}`;
          } else {
            const p0 = POS[i];
            const p1 = POS[j];
            const dv = sub(p1, p0);
            const perp = unit([-dv[1], dv[0]]);
            const diagonal = (i + j) % 2 === 0;
            const ctrl = add(mul(add(p0, p1), 0.5), mul(perp, diagonal ? 70 : 48));
            const s0 = add(p0, mul(unit(sub(ctrl, p0)), R));
            const e0 = add(p1, mul(unit(sub(ctrl, p1)), R + 4));
            lp = bez(s0, ctrl, e0, 0.36);
            d = `M${s0[0]},${s0[1]} Q${ctrl[0]},${ctrl[1]} ${e0[0]},${e0[1]}`;
          }
          return (
            <g
              key={`${i}${j}`}
              style={{ transition: 'opacity 0.2s ease', opacity: on ? 1 : 0.12 }}
              className="cursor-pointer"
              onMouseEnter={() => setEdge([i, j])}
              onMouseLeave={() => setEdge(null)}
              onClick={() => setEdge((e) => (e && e[0] === i && e[1] === j ? null : [i, j]))}
            >
              <path d={d} fill="none" stroke={col} strokeOpacity={baseOpacity} strokeWidth={w} markerEnd={marker} style={{ transition: 'stroke-width 0.2s ease' }} />
              <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
              <Label x={lp[0]} y={lp[1]} text={prob(p)} color={col} strong={strong} />
            </g>
          );
        })}
        {POS.map(([x, y], i) => {
          const m = STATE_META[i as StateId];
          const active = node === i;
          return (
            <g
              key={i}
              tabIndex={0}
              role="button"
              aria-label={`${m.code} ${m.name}: tampilkan perpindahan keluar`}
              aria-pressed={pinned === i}
              className="cursor-pointer outline-none"
              onMouseEnter={() => setHoverNode(i)}
              onMouseLeave={() => setHoverNode(null)}
              onFocus={() => setHoverNode(i)}
              onBlur={() => setHoverNode(null)}
              onClick={() => setPinned((v) => (v === i ? null : i))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPinned((v) => (v === i ? null : i));
                }
              }}
            >
              {active && <circle cx={x} cy={y} r={R + 7} fill="none" stroke={m.color} strokeOpacity={0.45} strokeWidth={6} />}
              <circle
                cx={x}
                cy={y}
                r={R}
                fill={active ? `${m.color}22` : c.bg}
                stroke={m.color}
                strokeWidth={3}
                strokeDasharray={insufficient[i] ? '6 5' : undefined}
                style={{ transition: 'fill 0.2s ease' }}
              />
              <text x={x} y={y - 4} textAnchor="middle" fill={c.ink} fontSize={20} fontWeight={700} fontFamily="IBM Plex Mono">
                {m.code}
              </text>
              <text x={x} y={y + 15} textAnchor="middle" fill={c.muted} fontSize={11}>
                {m.plain}
              </text>
              {insufficient[i] && (
                <text x={x} y={y + (y < 200 ? -R - 8 : R + 18)} textAnchor="middle" fill="#F5A524" fontSize={11}>
                  data belum cukup
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 min-h-[40px] rounded-lg border border-line bg-surface2 px-3 py-2 text-sm text-muted" aria-live="polite">
        {detail}
      </p>
      <LegendRow
        items={[
          { label: 'Perpindahan S2 → S3 (menuju NPT)', color: '#EF4444' },
          { label: 'Perpindahan lain (tebal ∝ peluang)', color: c.muted },
          { label: 'Garis putus pada node = data belum cukup', color: '#F5A524', dash: true },
        ]}
      />
    </div>
  );
}

function Label({ x, y, text, color, strong }: { x: number; y: number; text: string; color: string; strong?: boolean }) {
  const c = useChartTheme();
  return (
    <g>
      <rect x={x - 22} y={y - 11} width={44} height={20} rx={5} fill={c.bg} stroke={color} strokeOpacity={strong ? 1 : 0.6} strokeWidth={strong ? 2 : 1} />
      <text x={x} y={y + 4} textAnchor="middle" fill={c.ink} fontSize={11.5} fontWeight={strong ? 700 : 400} fontFamily="IBM Plex Mono">
        {text}
      </text>
    </g>
  );
}

/** Heatmap matriks 4×4 (peluang atau hitungan). */
export function MatrixHeatmap({
  M,
  kind,
  insufficient,
}: {
  M: Matrix;
  kind: 'p' | 'n';
  insufficient?: boolean[];
}) {
  const max = Math.max(1, ...M.flat());
  return (
    <div className="table-wrap">
      <table className="dg-table min-w-[420px] text-center">
        <thead>
          <tr>
            <th className="!text-left">Dari \ Ke</th>
            {[0, 1, 2, 3].map((j) => (
              <th key={j} className="!text-center">
                {STATE_META[j as StateId].code}
              </th>
            ))}
            <th className="!text-center">{kind === 'p' ? 'Σ baris' : 'Total'}</th>
          </tr>
        </thead>
        <tbody>
          {M.map((row, i) => {
            const sum = row.reduce((a, b) => a + b, 0);
            const flagged = insufficient?.[i];
            return (
              <tr key={i}>
                <th scope="row" className="!bg-transparent !text-left !normal-case">
                  <span className="flex items-center gap-2 text-sm text-ink">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATE_META[i as StateId].color }} aria-hidden />
                    {STATE_META[i as StateId].code}
                  </span>
                </th>
                {row.map((v, j) => {
                  const a = kind === 'p' ? v : v / max;
                  const red = i === 1 && j === 2;
                  return (
                    <td
                      key={j}
                      title={`${STATE_META[i as StateId].code} → ${STATE_META[j as StateId].code}: ${kind === 'p' ? num(v, 4) : `${v} dari ${sum} perpindahan`}`}
                      className="num font-mono transition-[filter] hover:brightness-125"
                      style={{
                        background: flagged ? undefined : `${red ? 'rgba(239,68,68,' : 'rgba(242,140,40,'}${(0.08 + a * 0.6).toFixed(3)})`,
                        outline: red ? '1px solid rgba(239,68,68,0.6)' : undefined,
                        outlineOffset: -1,
                      }}
                    >
                      {flagged ? '—' : kind === 'p' ? num(v, 3) : num(v, 0)}
                    </td>
                  );
                })}
                <td className="num font-mono text-muted">
                  {flagged ? <span className="text-xs text-s2">data belum cukup</span> : kind === 'p' ? num(sum, 3) : num(sum, 0)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
