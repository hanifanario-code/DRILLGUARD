import { BellRing, Check, CheckCheck, Copy, Link2, Send, Watch } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { HsseCheck, HsseLevel } from '../engine/hsse';
import { LEVEL_COLOR, LEVEL_NAME, newChannel, newMsgId, ntfyAppUrl, parseAck, publish, ackTopic, subscribe, watchUrl, type WatchLevel, type WatchMsg } from '../lib/watchLink';
import { cx } from './ui';

interface Sent {
  /** msg.id = kunci lokal; serverId = id pesan dari ntfy (untuk tanda terima) */
  msg: WatchMsg;
  serverId?: string;
  state: 'mengirim' | 'terkirim' | 'diterima' | 'gagal';
}

const QUICK = ['Segera menuju titik kumpul', 'Hentikan pekerjaan dan tunggu instruksi', 'Laporkan kondisi ke supervisor HSSE'];
const ago = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} dtk lalu` : `${Math.round(ms / 60_000)} mnt lalu`);

/** Panel laptop: tautkan HP pekerja (+ jam Wear OS), kirim pesan, dan kirim peringatan otomatis saat status HSSE berubah. */
export function WatchLinkPanel({
  channel,
  onChannel,
  level,
  checks,
  firstRec,
}: {
  channel: string | undefined;
  onChannel: (c: string | undefined) => void;
  level: HsseLevel;
  checks: HsseCheck[];
  firstRec: string | undefined;
}) {
  const [text, setText] = useState('');
  const [auto, setAuto] = useState(true);
  const [log, setLog] = useState<Sent[]>([]);
  const [lastSeen, setLastSeen] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const lastLevel = useRef<HsseLevel>(level);
  // tanda terima yang datang sebelum respons publish (id server belum diketahui)
  const earlyAcks = useRef(new Set<string>());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(t);
  }, []);

  // Tanda terima & detak jantung dari HP
  useEffect(() => {
    if (!channel) return;
    return subscribe(ackTopic(channel), (data) => {
      const id = parseAck(data);
      if (id === null) return;
      setLastSeen(Date.now());
      if (!id) return;
      earlyAcks.current.add(id);
      setLog((l) => l.map((s) => (s.serverId === id ? { ...s, state: 'diterima' } : s)));
    });
  }, [channel]);

  const send = async (m: Omit<WatchMsg, 'id' | 'at'>) => {
    if (!channel) return;
    const msg: WatchMsg = { ...m, id: newMsgId(), at: Date.now() };
    setLog((l) => [{ msg, state: 'mengirim' as const }, ...l].slice(0, 8));
    try {
      const serverId = await publish(channel, msg);
      const got = earlyAcks.current.has(serverId);
      setLog((l) => l.map((s) => (s.msg.id === msg.id ? { ...s, serverId, state: got ? 'diterima' : s.state === 'mengirim' ? 'terkirim' : s.state } : s)));
    } catch {
      setLog((l) => l.map((s) => (s.msg.id === msg.id ? { ...s, state: 'gagal' } : s)));
    }
  };

  const statusMsg = (lv: HsseLevel): Omit<WatchMsg, 'id' | 'at'> => {
    const bad = checks.filter((c) => c.level > 0);
    const why = bad.map((c) => `${c.label}: ${c.reason}`).join('; ');
    return lv === 0
      ? { kind: 'status', level: 0, title: 'AMAN · HSSE DRILLGUARD', text: 'Kondisi kembali aman. Lanjutkan pekerjaan sesuai prosedur.' }
      : { kind: 'status', level: lv as WatchLevel, title: `${LEVEL_NAME[lv as WatchLevel]} · HSSE DRILLGUARD`, text: `${why}${firstRec ? `. ${firstRec}` : ''}` };
  };

  // Kirim otomatis saat tingkat risiko HSSE berubah
  useEffect(() => {
    if (level === lastLevel.current) return;
    lastLevel.current = level;
    if (channel && auto) void send(statusMsg(level));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void send({ kind: 'pesan', level: level as WatchLevel, title: 'Pesan dari pos pemantauan', text: text.trim() });
    setText('');
  };

  const live = lastSeen !== null && now - lastSeen < 45_000;
  const url = channel ? watchUrl(channel) : '';

  return (
    <div id="hs-jam" className="rounded-xl border border-line bg-surface2 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Watch size={16} className="text-accent2" aria-hidden />
        <span className="font-semibold">Jam pekerja</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold" style={{ borderColor: live ? '#2FBF7199' : '#8A97B099' }}>
          <span className={cx('h-2 w-2 rounded-full', live && 'gps-pulse')} style={{ background: live ? '#2FBF71' : '#8A97B0' }} aria-hidden />
          {!channel ? 'Belum ditautkan' : live ? 'Terhubung' : lastSeen ? `Terakhir aktif ${ago(now - lastSeen)}` : 'Menunggu HP membuka tautan'}
        </span>
        {!channel && (
          <button className="btn btn-primary ml-auto !px-3" onClick={() => onChannel(newChannel())}>
            <Link2 size={16} /> Buat tautan jam
          </button>
        )}
      </div>

      {channel ? (
        <>
          <p className="mt-2 text-xs text-muted">Buka tautan ini di HP Android pekerja yang tersambung ke jam Wear OS (mis. OPPO Watch). HP akan bergetar dan menampilkan notifikasi; Wear OS meneruskannya ke jam sehingga jam ikut bergetar.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-bg px-2 py-1.5 font-mono text-xs">{url}</code>
            <button
              className="btn !px-3"
              onClick={() => {
                void navigator.clipboard?.writeText(url).then(() => {
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                });
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Tersalin' : 'Salin tautan'}
            </button>
          </div>

          <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
            <input className="min-w-0 flex-1" placeholder="Tulis pesan ke jam pekerja…" value={text} maxLength={160} onChange={(e) => setText(e.target.value)} aria-label="Pesan ke jam pekerja" />
            <button type="submit" className="btn btn-primary !px-3" disabled={!text.trim()}>
              <Send size={16} /> Kirim ke jam
            </button>
          </form>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK.map((q) => (
              <button key={q} className="rounded-full border border-line px-2.5 py-1 text-xs hover:bg-accent/10" onClick={() => void send({ kind: 'pesan', level: level as WatchLevel, title: 'Pesan dari pos pemantauan', text: q })}>
                {q}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              Kirim otomatis saat status HSSE berubah (Bahaya = getar panjang)
            </label>
            <button className="btn !px-2.5 !py-1 text-xs" onClick={() => void send(statusMsg(level))}>
              Kirim status sekarang ({LEVEL_NAME[level as WatchLevel]})
            </button>
          </div>

          {log.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {log.map(({ msg, state }) => (
                <li key={msg.id} className="flex items-start gap-2 rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL_COLOR[msg.level] }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{msg.title}</span> — {msg.text}
                  </span>
                  <span className={cx('inline-flex shrink-0 items-center gap-1 font-medium', state === 'diterima' ? 'text-[#2FBF71]' : state === 'gagal' ? 'text-s3' : 'text-muted')}>
                    {state === 'diterima' ? <CheckCheck size={13} /> : state === 'terkirim' ? <Check size={13} /> : null}
                    {state === 'diterima' ? 'Diterima jam' : state === 'terkirim' ? 'Terkirim' : state === 'gagal' ? 'Gagal' : 'Mengirim…'}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 rounded-lg border border-line bg-bg p-2.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold">
              <BellRing size={14} className="text-accent2" aria-hidden /> Agar tetap bergetar saat layar HP terkunci
            </div>
            <p className="mt-1 text-muted">
              Pasang aplikasi <span className="font-semibold text-ink">ntfy</span> (gratis, Play Store) di HP pekerja, lalu buka{' '}
              <a className="font-mono text-accent2 underline" href={ntfyAppUrl(channel)}>
                {ntfyAppUrl(channel)}
              </a>{' '}
              atau tambahkan topik <span className="font-mono text-ink">{channel}</span>. Pesan Bahaya dikirim dengan prioritas maksimum (getar panjang), dan Wear OS meneruskannya ke jam. Tanda terima &ldquo;Diterima jam&rdquo; hanya dikirim oleh halaman Mode Jam.
            </p>
          </div>

          <p className="mt-2 text-[11px] text-muted">
            Pesan lewat layanan push publik ntfy.sh dengan kanal acak; jangan kirim data pribadi.{' '}
            <button className="underline" onClick={() => onChannel(undefined)}>
              Putuskan tautan
            </button>
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted">Tautkan HP pekerja (dengan jam Wear OS seperti OPPO Watch) untuk mengirim pesan dan peringatan getar saat status HSSE menjadi Waspada atau Bahaya.</p>
      )}
    </div>
  );
}
