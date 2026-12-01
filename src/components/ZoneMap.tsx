import { Laptop, MousePointerClick, Pause, Play, Plus, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { bearingLabel, distanceOf, validZones, ZONE_META, zoneCounts, zoneOf, type Person, type ZoneConfig, type ZoneId } from '../engine/zones';
import { newId } from '../lib/id';
import { num } from '../lib/format';
import { useChartTheme } from './charts/theme';
import { cx, Explain, Field, NumberInput } from './ui';

const SIZE = 440; // viewBox
const GPS_COLOR = '#38BDF8';
const PAD = 26;

/**
 * Peta zona dengan well center (menara bor) sebagai pusat; laptop = pos pemantauan di zona hijau. Posisi personel dalam meter (timur, utara).
 * Pada prototipe posisi diisi manual (klik/seret) atau simulasi; nantinya dari tag UWB/BLE atau kamera.
 */
export function ZoneMap({
  people,
  zones,
  onPeople,
  onZones,
}: {
  people: Person[];
  zones: ZoneConfig;
  onPeople: (fn: (p: Person[]) => Person[]) => void;
  onZones: (z: ZoneConfig) => void;
}) {
  const c = useChartTheme();
  const svg = useRef<SVGSVGElement>(null);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sim, setSim] = useState(false);
  const R = zones.range;
  const scale = (SIZE / 2 - PAD) / R;
  const toSvg = (p: { x: number; y: number }) => ({ cx: SIZE / 2 + p.x * scale, cy: SIZE / 2 - p.y * scale });
  const toWorld = (clientX: number, clientY: number) => {
    const r = svg.current!.getBoundingClientRect();
    const sx = ((clientX - r.left) / r.width) * SIZE;
    const sy = ((clientY - r.top) / r.height) * SIZE;
    return { x: +((sx - SIZE / 2) / scale).toFixed(1), y: +(-(sy - SIZE / 2) / scale).toFixed(1) };
  };
  const counts = zoneCounts(people, zones);

  // Simulasi gerak acak (bukan data sensor)
  useEffect(() => {
    if (!sim) return;
    const id = window.setInterval(() => {
      onPeople((ps) =>
        ps.map((p) => {
          if (p.source === 'gps') return p; // posisi GPS asli tidak ikut disimulasikan
          let x = p.x + (Math.random() - 0.5) * 3;
          let y = p.y + (Math.random() - 0.5) * 3;
          const d = Math.hypot(x, y);
          if (d > R) {
            x = (x / d) * R;
            y = (y / d) * R;
          }
          return { ...p, x: +x.toFixed(1), y: +y.toFixed(1) };
        }),
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [sim, R, onPeople]);

  const add = (x: number, y: number) => {
    const n = people.length + 1;
    const id = newId();
    onPeople((ps) => [...ps, { id, name: `Personel ${n}`, role: '', x, y }]);
    setSelected(id);
  };

  const rings = [];
  const step = R <= 30 ? 5 : R <= 80 ? 10 : 25;
  for (let m = step; m < R; m += step) rings.push(m);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={cx('btn !px-3', adding && 'border-accent2 bg-accent/20')} aria-pressed={adding} onClick={() => setAdding((v) => !v)}>
          <MousePointerClick size={16} /> {adding ? 'Klik peta untuk menempatkan…' : 'Tambah personel'}
        </button>
        <button className="btn !px-3" onClick={() => add(0, 0)}>
          <Plus size={16} /> Tambah di pusat
        </button>
        <button className={cx('btn !px-3', sim && 'border-s2 bg-s2/15')} aria-pressed={sim} onClick={() => setSim((v) => !v)} disabled={people.length === 0}>
          {sim ? <Pause size={16} /> : <Play size={16} />} {sim ? 'Hentikan simulasi gerak' : 'Simulasi gerak'}
        </button>
        {sim && <span className="rounded-full border border-s2/60 bg-s2/10 px-2 py-0.5 text-xs font-semibold">Simulasi, bukan data sensor</span>}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div>
          <svg
            ref={svg}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className={cx('mx-auto block h-auto w-full max-w-[480px] touch-none select-none rounded-xl border border-line', adding ? 'cursor-crosshair' : 'cursor-default')}
            style={{ background: c.bg }}
            role="img"
            aria-label={`Peta zona: ${counts.merah} personel di zona merah, ${counts.kuning} di zona kuning, ${counts.hijau} di zona hijau`}
            onPointerDown={(e) => {
              if (!adding || e.target !== e.currentTarget && !(e.target as Element).hasAttribute('data-ground')) return;
              const w = toWorld(e.clientX, e.clientY);
              if (Math.hypot(w.x, w.y) <= R) {
                add(w.x, w.y);
                setAdding(false);
              }
            }}
            onPointerMove={(e) => {
              if (!drag) return;
              const w = toWorld(e.clientX, e.clientY);
              const d = Math.hypot(w.x, w.y);
              const k = d > R ? R / d : 1;
              onPeople((ps) => ps.map((p) => (p.id === drag ? { ...p, x: +(w.x * k).toFixed(1), y: +(w.y * k).toFixed(1) } : p)));
            }}
            onPointerUp={() => setDrag(null)}
            onPointerLeave={() => setDrag(null)}
          >
            <circle data-ground cx={SIZE / 2} cy={SIZE / 2} r={R * scale} fill={ZONE_META.hijau.color} fillOpacity={0.1} stroke={ZONE_META.hijau.color} strokeOpacity={0.6} />
            <circle data-ground cx={SIZE / 2} cy={SIZE / 2} r={zones.yellow * scale} fill={ZONE_META.kuning.color} fillOpacity={0.14} stroke={ZONE_META.kuning.color} strokeOpacity={0.8} />
            <circle data-ground cx={SIZE / 2} cy={SIZE / 2} r={zones.red * scale} fill={ZONE_META.merah.color} fillOpacity={0.2} stroke={ZONE_META.merah.color} strokeWidth={1.5} />
            {rings.map((m) => (
              <g key={m} pointerEvents="none">
                <circle cx={SIZE / 2} cy={SIZE / 2} r={m * scale} fill="none" stroke={c.grid} strokeDasharray="2 4" />
                <text x={SIZE / 2 + 3} y={SIZE / 2 - m * scale - 3} fill={c.muted} fontSize={9} fontFamily="IBM Plex Mono">
                  {m} m
                </text>
              </g>
            ))}
            <line x1={SIZE / 2} x2={SIZE / 2} y1={PAD - 6} y2={SIZE - PAD + 6} stroke={c.grid} pointerEvents="none" />
            <line y1={SIZE / 2} y2={SIZE / 2} x1={PAD - 6} x2={SIZE - PAD + 6} stroke={c.grid} pointerEvents="none" />
            {(['U', 'T', 'S', 'B'] as const).map((l, k) => {
              const pos = [
                [SIZE / 2, 14],
                [SIZE - 10, SIZE / 2 + 4],
                [SIZE / 2, SIZE - 6],
                [10, SIZE / 2 + 4],
              ][k];
              return (
                <text key={l} x={pos[0]} y={pos[1]} textAnchor="middle" fill={c.ink} fontSize={12} fontWeight={700} pointerEvents="none">
                  {l}
                </text>
              );
            })}
            {/* Pos pemantauan (laptop) di tengah zona hijau, arah tenggara */}
            {(() => {
              const d = (zones.yellow + zones.range) / 2;
              const pos = toSvg({ x: d * Math.SQRT1_2, y: -d * Math.SQRT1_2 });
              return (
                <g pointerEvents="none">
                  <line x1={SIZE / 2} y1={SIZE / 2} x2={pos.cx} y2={pos.cy} stroke={c.muted} strokeOpacity={0.45} strokeDasharray="2 4" />
                  <g transform={`translate(${pos.cx} ${pos.cy})`}>
                    <rect x={-17} y={-15} width={34} height={30} rx={7} fill={c.bg} stroke={ZONE_META.hijau.color} strokeWidth={1.5} />
                    <rect x={-10} y={-8} width={20} height={12} rx={2} fill={c.ink} />
                    <rect x={-8} y={-6} width={16} height={8} rx={1} fill={c.bg} />
                    <rect x={-13} y={5} width={26} height={2.5} rx={1.2} fill={c.ink} />
                    <text y={28} textAnchor="middle" fill={c.ink} fontSize={9.5} fontWeight={600}>
                      Pos pemantauan
                    </text>
                    <text y={39} textAnchor="middle" fill={c.muted} fontSize={8.5} fontFamily="IBM Plex Mono">
                      laptop · {num(d, 0)} m
                    </text>
                  </g>
                </g>
              );
            })()}
            {/* Pusat: menara bor (derrick) di atas rotary table / well center */}
            <g pointerEvents="none" transform={`translate(${SIZE / 2} ${SIZE / 2})`}>
              <circle r={4} fill={ZONE_META.merah.color} stroke={c.ink} strokeWidth={1.5} />
              <circle r={8} fill="none" stroke={c.ink} strokeOpacity={0.6} strokeWidth={1} />
              <line x1={-15} y1={4} x2={15} y2={4} stroke={c.ink} strokeWidth={2.5} strokeLinecap="round" />
              <line x1={-11} y1={4} x2={-3} y2={-30} stroke={c.ink} strokeWidth={2} strokeLinecap="round" />
              <line x1={11} y1={4} x2={3} y2={-30} stroke={c.ink} strokeWidth={2} strokeLinecap="round" />
              <line x1={-9.1} y1={-4} x2={7.2} y2={-12} stroke={c.ink} strokeWidth={1} />
              <line x1={9.1} y1={-4} x2={-7.2} y2={-12} stroke={c.ink} strokeWidth={1} />
              <line x1={-7.2} y1={-12} x2={5.3} y2={-20} stroke={c.ink} strokeWidth={1} />
              <line x1={7.2} y1={-12} x2={-5.3} y2={-20} stroke={c.ink} strokeWidth={1} />
              <line x1={-5.3} y1={-20} x2={3.9} y2={-26} stroke={c.ink} strokeWidth={1} />
              <line x1={5.3} y1={-20} x2={-3.9} y2={-26} stroke={c.ink} strokeWidth={1} />
              <rect x={-5} y={-34} width={10} height={4} rx={1} fill={c.ink} />
              <line x1={0} y1={-30} x2={0} y2={0} stroke={ZONE_META.merah.color} strokeWidth={1} strokeDasharray="2 2" />
              <text y={20} textAnchor="middle" fill={c.ink} fontSize={10} fontWeight={600}>
                Pusat sumur
              </text>
            </g>
            {people.map((p, k) => {
              const s = toSvg(p);
              const z = zoneOf(p, zones);
              const sel = selected === p.id;
              return (
                <g
                  key={p.id}
                  className="cursor-grab"
                  style={{ transform: `translate(${s.cx}px, ${s.cy}px)`, transition: drag === p.id || !sim ? undefined : 'transform 0.9s linear' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelected(p.id);
                    if (p.source === 'gps') return; // posisi dari GPS, tidak diseret manual
                    (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture(e.pointerId);
                    setDrag(p.id);
                    setSelected(p.id);
                  }}
                  role="button"
                  aria-label={`${p.name}: ${num(distanceOf(p), 1)} m ke ${bearingLabel(p)}, ${ZONE_META[z].label}`}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    const d = e.shiftKey ? 5 : 1;
                    const mv = { ArrowUp: [0, d], ArrowDown: [0, -d], ArrowLeft: [-d, 0], ArrowRight: [d, 0] }[e.key];
                    if (!mv) return;
                    e.preventDefault();
                    onPeople((ps) => ps.map((q) => (q.id === p.id ? { ...q, x: +(q.x + mv[0]).toFixed(1), y: +(q.y + mv[1]).toFixed(1) } : q)));
                  }}
                >
                  {z === 'merah' && <circle r={9} fill="none" stroke={ZONE_META.merah.color} strokeWidth={2} className="live-ping" />}
                  {p.source === 'gps' && <circle r={12.5} fill="none" stroke={GPS_COLOR} strokeWidth={2} strokeDasharray="3 2" />}
                  <circle r={sel ? 10 : 8} fill={ZONE_META[z].color} stroke={sel ? c.ink : c.bg} strokeWidth={2} />
                  {p.source === 'gps' && (
                    <g transform="translate(10 6)" pointerEvents="none">
                      <rect x={0} y={-6} width={22} height={11} rx={5.5} fill={GPS_COLOR} />
                      <text x={11} y={2.5} textAnchor="middle" fill="#0B1426" fontSize={7.5} fontWeight={800}>
                        GPS
                      </text>
                    </g>
                  )}
                  <text y={4} textAnchor="middle" fill="#0B1426" fontSize={9} fontWeight={700} pointerEvents="none">
                    {k + 1}
                  </text>
                  <text y={-13} textAnchor="middle" fill={c.ink} fontSize={10} pointerEvents="none">
                    {p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name}
                  </text>
                </g>
              );
            })}
          </svg>
          <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
            {(['merah', 'kuning', 'hijau'] as ZoneId[]).map((z) => (
              <li key={z} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: ZONE_META[z].color }} aria-hidden />
                {ZONE_META[z].label} {z === 'merah' ? `≤ ${zones.red} m` : z === 'kuning' ? `${zones.red}–${zones.yellow} m` : `${zones.yellow}–${zones.range} m`}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <svg width="12" height="14" viewBox="-12 -35 24 42" aria-hidden>
                <line x1={-11} y1={4} x2={-3} y2={-30} stroke="currentColor" strokeWidth={3} />
                <line x1={11} y1={4} x2={3} y2={-30} stroke="currentColor" strokeWidth={3} />
                <line x1={-14} y1={4} x2={14} y2={4} stroke="currentColor" strokeWidth={3} />
              </svg>
              pusat = menara bor / well center
            </li>
            <li className="flex items-center gap-1.5">
              <Laptop size={12} aria-hidden /> laptop = pos pemantauan (zona hijau)
            </li>
            {people.some((p) => p.source === 'gps') && (
              <li className="flex items-center gap-1.5">
                <span className="rounded-full px-1.5 text-[10px] font-extrabold text-[#0B1426]" style={{ background: GPS_COLOR }}>
                  GPS
                </span>
                posisi realtime perangkat
              </li>
            )}
          </ul>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
            {(['merah', 'kuning', 'hijau', 'luar'] as ZoneId[]).map((z) => (
              <div key={z} className="rounded-lg border p-3" style={{ borderColor: `${ZONE_META[z].color}88`, background: `${ZONE_META[z].color}14` }}>
                <div className="flex items-center gap-1.5 text-xs text-muted">
                  <Users size={13} aria-hidden /> {ZONE_META[z].label}
                </div>
                <div className="num font-mono text-2xl font-semibold">{counts[z]}</div>
              </div>
            ))}
          </div>

          {people.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
              Belum ada personel di peta. Klik "Tambah personel", lalu klik posisi mereka di peta.
            </p>
          ) : (
            <div className="table-wrap max-h-72 overflow-y-auto">
              <table className="dg-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Nama</th>
                    <th>Peran</th>
                    <th>Posisi</th>
                    <th>Zona</th>
                    <th>
                      <span className="sr-only">Hapus</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {people.map((p, k) => {
                    const z = zoneOf(p, zones);
                    return (
                      <tr key={p.id} className={cx(selected === p.id && 'bg-accent/10')} onClick={() => setSelected(p.id)}>
                        <td className="num font-mono">{k + 1}</td>
                        <td>
                          <input aria-label="Nama personel" className="w-[130px]" value={p.name} onChange={(e) => onPeople((ps) => ps.map((q) => (q.id === p.id ? { ...q, name: e.target.value } : q)))} />
                        </td>
                        <td>
                          <input aria-label="Peran personel" className="w-[110px]" placeholder="mis. roughneck" value={p.role} onChange={(e) => onPeople((ps) => ps.map((q) => (q.id === p.id ? { ...q, role: e.target.value } : q)))} />
                        </td>
                        <td className="num whitespace-nowrap font-mono text-xs">
                          {num(distanceOf(p), 1)} m · {bearingLabel(p)}
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ZONE_META[z].color }} aria-hidden />
                            {ZONE_META[z].label}
                          </span>
                        </td>
                        <td>
                          <button className="btn btn-ghost !px-2" aria-label={`Hapus ${p.name}`} onClick={() => onPeople((ps) => ps.filter((q) => q.id !== p.id))}>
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

          <details className="rounded-lg border border-line bg-surface2 px-3 py-2 text-sm">
            <summary className="cursor-pointer py-1 font-medium">Atur jari-jari zona (asumsi)</summary>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Field label="Merah ≤ (m)">
                <NumberInput value={zones.red} min={1} onChange={(v) => v !== null && onZones({ ...zones, red: v })} />
              </Field>
              <Field label="Kuning ≤ (m)">
                <NumberInput value={zones.yellow} min={1} onChange={(v) => v !== null && onZones({ ...zones, yellow: v })} />
              </Field>
              <Field label="Jangkauan (m)">
                <NumberInput value={zones.range} min={1} onChange={(v) => v !== null && onZones({ ...zones, range: v })} />
              </Field>
            </div>
            {!validZones(zones) && <p className="mt-2 text-xs text-s3">Urutan harus merah &lt; kuning &lt; jangkauan.</p>}
            <p className="mt-2 text-xs text-muted">Nilai awal 10 / 25 / 50 m adalah asumsi aplikasi. Sesuaikan dengan zonasi red/yellow zone di rig operator.</p>
          </details>
          <Explain className="!text-xs">
            Titik pusat adalah well center (rotary table) di lantai bor, karena zona merah (red zone) di rig adalah area di sekitar penanganan pipa. Laptop berperan sebagai pos
            pemantauan di area aman (zona hijau). Seret titik personel untuk memindahkan, atau pilih titik lalu gunakan tombol panah (Shift = 5 m). Di lapangan,
            posisi dapat berasal dari tag UWB/BLE yang dipakai personel atau modul kamera.
          </Explain>
        </div>
      </div>
    </div>
  );
}
