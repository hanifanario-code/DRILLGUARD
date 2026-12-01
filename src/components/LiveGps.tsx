import { Crosshair, LocateFixed, LocateOff, Satellite, Watch } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { geoToLocal, GPS_PERSON_ID, type GeoPoint } from '../engine/geo';
import type { Person, ZoneConfig } from '../engine/zones';
import { num } from '../lib/format';
import { cx } from './ui';

type Status = 'mati' | 'mencari' | 'aktif' | 'ditolak' | 'tidak-tersedia' | 'galat';

interface Fix {
  lat: number;
  lon: number;
  /** akurasi horizontal (m), dari perangkat */
  acc: number;
  /** waktu fix (ms epoch) */
  at: number;
}

const STATUS: Record<Status, { label: string; color: string }> = {
  mati: { label: 'Mati', color: '#8A97B0' },
  mencari: { label: 'Mencari sinyal…', color: '#EAB308' },
  aktif: { label: 'Realtime', color: '#2FBF71' },
  ditolak: { label: 'Izin lokasi ditolak', color: '#EF4444' },
  'tidak-tersedia': { label: 'GPS tidak tersedia', color: '#EF4444' },
  galat: { label: 'Sinyal hilang', color: '#EF4444' },
};

const clock = (t: number) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * Posisi realtime dari GPS perangkat (Geolocation API peramban), dipakai sebagai sumber posisi sementara
 * sebelum jam pekerja UWB/BLE terhubung. Tidak ada data karangan: semua angka berasal dari perangkat.
 */
export function LiveGps({
  origin,
  onOrigin,
  zones,
  onPeople,
}: {
  origin: GeoPoint | undefined;
  onOrigin: (o: GeoPoint | undefined) => void;
  zones: ZoneConfig;
  onPeople: (fn: (p: Person[]) => Person[]) => void;
}) {
  const [on, setOn] = useState(false);
  const [status, setStatus] = useState<Status>('mati');
  const [fix, setFix] = useState<Fix | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const supported = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  useEffect(() => {
    if (!on) return;
    if (!supported) {
      setStatus('tidak-tersedia');
      setOn(false);
      return;
    }
    setStatus('mencari');
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setFix({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, at: p.timestamp });
        setStatus('aktif');
      },
      (e) => setStatus(e.code === e.PERMISSION_DENIED ? 'ditolak' : e.code === e.POSITION_UNAVAILABLE ? 'tidak-tersedia' : 'galat'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => {
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [on, supported]);

  // onPeople berganti identitas setiap workspace berubah; simpan di ref agar efek tidak memicu dirinya sendiri.
  const onPeopleRef = useRef(onPeople);
  useEffect(() => {
    onPeopleRef.current = onPeople;
  }, [onPeople]);

  // Titik "Perangkat ini (GPS)" di peta zona mengikuti fix terbaru selama GPS aktif dan pusat sumur sudah ditetapkan.
  const oLat = origin?.lat;
  const oLon = origin?.lon;
  useEffect(() => {
    if (!on || !fix || oLat === undefined || oLon === undefined) return;
    const { x, y } = geoToLocal({ lat: oLat, lon: oLon }, fix);
    const me: Person = { id: GPS_PERSON_ID, name: 'Perangkat ini (GPS)', role: 'GPS', x: +x.toFixed(1), y: +y.toFixed(1), source: 'gps' };
    onPeopleRef.current((ps) => {
      const cur = ps.find((p) => p.id === GPS_PERSON_ID);
      if (cur && cur.x === me.x && cur.y === me.y) return ps;
      return cur ? ps.map((p) => (p.id === GPS_PERSON_ID ? me : p)) : [...ps, me];
    });
  }, [on, fix, oLat, oLon]);

  // Jam detik untuk "diperbarui … detik lalu"
  useEffect(() => {
    if (!on) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [on]);

  const stop = () => {
    setOn(false);
    setStatus('mati');
    setFix(null);
    onPeople((ps) => ps.filter((p) => p.id !== GPS_PERSON_ID));
  };

  const st = STATUS[status];
  const live = on && status === 'aktif';
  const age = fix ? Math.max(0, Math.round((now - fix.at) / 1000)) : null;
  const local = fix && origin ? geoToLocal(origin, fix) : null;

  return (
    <div className="rounded-xl border border-line bg-surface2 p-3 text-sm" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <Satellite size={16} className="text-accent2" aria-hidden />
        <span className="font-semibold">GPS langsung</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold" style={{ borderColor: `${st.color}99`, background: `${st.color}1a` }}>
          <span className={cx('h-2 w-2 rounded-full', live && 'gps-pulse')} style={{ background: st.color }} aria-hidden />
          {st.label}
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          {on ? (
            <button className="btn !px-3" onClick={stop}>
              <LocateOff size={16} /> Hentikan GPS
            </button>
          ) : (
            <button className="btn btn-primary !px-3" onClick={() => setOn(true)} disabled={!supported}>
              <LocateFixed size={16} /> Mulai GPS perangkat
            </button>
          )}
          <button className="btn !px-3" disabled={!fix} onClick={() => fix && onOrigin({ lat: fix.lat, lon: fix.lon })} title="Tetapkan posisi perangkat saat ini sebagai pusat sumur (well center)">
            <Crosshair size={16} /> Jadikan pusat sumur
          </button>
        </div>
      </div>

      {fix ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <div>
            <dt className="text-muted">Koordinat</dt>
            <dd className="num font-mono">
              {fix.lat.toFixed(5)}, {fix.lon.toFixed(5)}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Akurasi</dt>
            <dd className="num font-mono">± {num(fix.acc, 0)} m</dd>
          </div>
          <div>
            <dt className="text-muted">Pembaruan terakhir</dt>
            <dd className="num font-mono">
              {clock(fix.at)}
              {age !== null && age > 2 ? ` · ${age} dtk lalu` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Dari pusat sumur</dt>
            <dd className="num font-mono">{local ? `${num(Math.hypot(local.x, local.y), 1)} m` : 'pusat belum ditetapkan'}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-2 text-xs text-muted">
          {status === 'ditolak'
            ? 'Izinkan akses lokasi di peramban untuk memakai GPS.'
            : status === 'tidak-tersedia'
              ? 'Perangkat atau peramban ini tidak menyediakan GPS.'
              : 'Nyalakan GPS untuk menampilkan posisi perangkat ini di peta zona secara realtime. Berdiri di well center lalu tekan "Jadikan pusat sumur".'}
        </p>
      )}

      {fix && fix.acc > zones.red && (
        <p className="mt-2 text-xs text-s2">
          Akurasi ± {num(fix.acc, 0)} m lebih besar dari jari-jari zona merah ({zones.red} m), jadi penentuan zona dari GPS belum andal. Presisi zona direncanakan memakai tag UWB/BLE pada jam pekerja.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs">
        <Watch size={14} className="text-muted" aria-hidden />
        <span className="font-medium">Posisi dari tag UWB/BLE di jam</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 font-semibold text-muted">
          <span className="h-2 w-2 rounded-full bg-[#8A97B0]" aria-hidden /> Rencana pengembangan
        </span>
        <span className="text-muted">Saat ini sumber posisi realtime adalah GPS perangkat ini; pesan &amp; getar ke jam diatur di panel Jam pekerja.</span>
      </div>
      {origin && (
        <p className="mt-1 text-[11px] text-muted">
          Pusat sumur: {origin.lat.toFixed(5)}, {origin.lon.toFixed(5)} ·{' '}
          <button className="underline" onClick={() => onOrigin(undefined)}>
            hapus
          </button>
          . Lokasi hanya disimpan di peramban ini.
        </p>
      )}
    </div>
  );
}
