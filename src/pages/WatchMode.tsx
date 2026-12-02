import { BellRing, ExternalLink, Smartphone, Vibrate, Watch, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LEVEL_COLOR, LEVEL_NAME, ntfyAppUrl, parseNtfy, sendAck, subscribe, validChannel, VIBRATE, type WatchMsg } from '../lib/watchLink';

type NotifOpts = NotificationOptions & { vibrate?: number[]; renotify?: boolean; requireInteraction?: boolean };

const clock = (t: number) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * Mode Jam: dibuka di HP Android pekerja. Menerima pesan & status HSSE dari laptop (ntfy.sh), menggetarkan HP,
 * dan menampilkan notifikasi sistem yang diteruskan Wear OS ke jam (mis. OPPO Watch) sehingga jam ikut bergetar.
 */
export default function WatchModePage() {
  const [params] = useSearchParams();
  const k = params.get('k');
  const channel = validChannel(k) ? k : null;
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<WatchMsg[]>([]);
  const [armed, setArmed] = useState(false);
  const [perm, setPerm] = useState<NotificationPermission | 'tidak-didukung'>(() => ('Notification' in window ? Notification.permission : 'tidak-didukung'));
  const [awake, setAwake] = useState(false);
  const swReg = useRef<ServiceWorkerRegistration | null>(null);
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  const canVibrate = 'vibrate' in navigator;
  // iPhone/iPad (termasuk iPadOS yang mengaku Mac) tidak punya Vibration API di peramban mana pun
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const [copied, setCopied] = useState(false);

  const alert = useCallback((m: WatchMsg) => {
    if (canVibrate) navigator.vibrate(VIBRATE[m.level]);
    const reg = swReg.current;
    if (reg && 'Notification' in window && Notification.permission === 'granted') {
      const opts: NotifOpts = {
        body: m.text,
        tag: 'drillguard-hsse',
        renotify: true,
        vibrate: VIBRATE[m.level],
        requireInteraction: m.level === 2,
        icon: 'brand/drillguard-ikon-app-512.png',
      };
      void reg.showNotification(m.title, opts);
    }
  }, [canVibrate]);

  // Langganan pesan dari laptop
  useEffect(() => {
    if (!channel) return;
    return subscribe(
      channel,
      (data) => {
        const m = parseNtfy(data);
        if (!m) return;
        setMsgs((l) => (l.some((x) => x.id === m.id) ? l : [m, ...l].slice(0, 6)));
        alert(m);
        void sendAck(channel, m.id).catch(() => undefined);
      },
      setOpen,
    );
  }, [channel, alert]);

  // Detak jantung agar laptop tahu jam/HP masih terhubung
  useEffect(() => {
    if (!channel) return;
    const beat = () => void sendAck(channel, null).catch(() => undefined);
    beat();
    const t = window.setInterval(beat, 20_000);
    return () => window.clearInterval(t);
  }, [channel]);

  const keepAwake = useCallback(async () => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wl) return;
    try {
      lock.current = await wl.request('screen');
      setAwake(true);
    } catch {
      setAwake(false);
    }
  }, []);

  const toggleAwake = async () => {
    if (lock.current) {
      await lock.current.release();
      lock.current = null;
      setAwake(false);
      return;
    }
    await keepAwake();
  };

  // Wake lock lepas saat halaman disembunyikan; minta lagi saat halaman tampil kembali
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && awake) void keepAwake();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [awake, keepAwake]);

  const arm = async () => {
    if ('serviceWorker' in navigator) {
      try {
        swReg.current = await navigator.serviceWorker.register('sw.js');
        await navigator.serviceWorker.ready;
      } catch {
        swReg.current = null;
      }
    }
    if ('Notification' in window) setPerm(await Notification.requestPermission());
    if (canVibrate) navigator.vibrate(VIBRATE[0]);
    setArmed(true);
    void keepAwake();
  };

  const cur = msgs[0];
  const color = cur ? LEVEL_COLOR[cur.level] : '#8A97B0';

  if (!channel)
    return (
      <main className="grid min-h-screen place-items-center bg-bg p-6 text-center text-ink">
        <div className="max-w-sm space-y-3">
          <Watch className="mx-auto text-accent2" size={36} aria-hidden />
          <h1 className="text-xl font-semibold">Mode Jam DRILLGUARD</h1>
          <p className="text-sm text-muted">Buka tautan dari laptop: HSSE Monitoring → Jam pekerja → Salin tautan, lalu buka di HP Android pekerja.</p>
        </div>
      </main>
    );

  return (
    <main className="min-h-screen bg-bg p-4 text-ink">
      <div className="mx-auto max-w-sm space-y-4">
        <header className="flex items-center gap-2">
          <Watch size={18} className="text-accent2" aria-hidden />
          <h1 className="font-semibold">Mode Jam DRILLGUARD</h1>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 text-xs font-semibold">
            <span className="h-2 w-2 rounded-full" style={{ background: open ? '#2FBF71' : '#EF4444' }} aria-hidden />
            {open ? 'Terhubung' : 'Menyambung…'}
          </span>
        </header>

        <section className="rounded-[2.2rem] border-4 p-5 text-center shadow-lg" style={{ borderColor: color, background: `${color}14` }} aria-live="assertive">
          <div className="mx-auto inline-block rounded-full px-5 py-1.5 text-lg font-extrabold tracking-wide" style={{ background: color, color: cur?.level === 1 ? '#0B1426' : '#fff' }}>
            {cur ? LEVEL_NAME[cur.level] : 'MENUNGGU'}
          </div>
          <p className="mt-3 text-base font-semibold">{cur ? cur.title : 'Belum ada pesan dari pos pemantauan'}</p>
          {cur && <p className="mt-1 text-sm">{cur.text}</p>}
          {cur && <p className="mt-2 font-mono text-xs text-muted">{clock(cur.at)}</p>}
        </section>

        {!canVibrate && (
          <section className="space-y-2 rounded-xl border-2 border-s2 bg-s2/10 p-3 text-sm" aria-live="polite">
            <p className="font-semibold">Peramban ini tidak bisa menggetarkan HP</p>
            <p className="text-xs">
              {isIos
                ? 'Safari/Chrome di iPhone tidak mendukung getar dari situs web (batasan Apple). Pakai aplikasi ntfy agar HP bergetar:'
                : 'Kemungkinan tautan terbuka di peramban dalam aplikasi (mis. WhatsApp). Buka di Chrome, atau pakai aplikasi ntfy:'}
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-xs">
              <li>Pasang aplikasi ntfy ({isIos ? 'App Store' : 'Play Store'}, gratis).</li>
              <li>
                Tambah langganan (+): server <span className="font-mono">ntfy.sh</span>, topik:
              </li>
            </ol>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md border border-line bg-bg px-2 py-1.5 font-mono text-xs">{channel}</code>
              <button
                className="btn !px-3 text-xs"
                onClick={() => {
                  void navigator.clipboard?.writeText(channel).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  });
                }}
              >
                {copied ? 'Tersalin' : 'Salin topik'}
              </button>
            </div>
            <p className="text-xs text-muted">Pesan Bahaya dikirim dengan prioritas maksimum, jadi aplikasi ntfy akan bergetar walau layar terkunci.</p>
          </section>
        )}

        {!armed ? (
          <>
            <button className="btn btn-primary w-full justify-center !py-3" onClick={() => void arm()}>
              <BellRing size={18} /> {canVibrate ? <>Aktifkan getar &amp; notifikasi</> : 'Aktifkan notifikasi'}
            </button>
            {canVibrate && <p className="text-center text-xs text-s2">Ketuk sekali dulu: peramban hanya mengizinkan getar setelah ada sentuhan di halaman ini.</p>}
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn justify-center" onClick={() => alert({ id: 'tes', kind: 'pesan', level: 2, title: 'Tes getar · DRILLGUARD', text: 'Ini tes getar dan notifikasi di HP dan jam.', at: Date.now() })}>
              <Vibrate size={16} /> Tes getar
            </button>
            <button className={`btn justify-center ${awake ? 'border-accent2 bg-accent/20' : ''}`} onClick={() => void toggleAwake()}>
              <Zap size={16} /> {awake ? 'Layar tetap nyala' : 'Jaga layar nyala'}
            </button>
          </div>
        )}

        <ul className="space-y-1 text-xs text-muted">
          <li>Getar HP: {canVibrate ? 'didukung' : 'tidak didukung peramban ini'}</li>
          <li>Notifikasi: {perm === 'granted' ? 'diizinkan' : perm === 'denied' ? 'ditolak (izinkan di pengaturan situs)' : perm === 'tidak-didukung' ? 'tidak didukung' : 'belum diizinkan'}</li>
        </ul>

        {msgs.length > 1 && (
          <section className="space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Pesan sebelumnya</h2>
            {msgs.slice(1).map((m) => (
              <div key={m.id} className="flex items-start gap-2 rounded-lg border border-line bg-surface2 px-2.5 py-1.5 text-xs">
                <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: LEVEL_COLOR[m.level] }} aria-hidden />
                <span className="flex-1">
                  <span className="font-semibold">{m.title}</span> — {m.text}
                </span>
                <span className="font-mono text-muted">{clock(m.at)}</span>
              </div>
            ))}
          </section>
        )}

        <a className="btn w-full justify-center" href={ntfyAppUrl(channel)}>
          <ExternalLink size={16} /> Langganan di aplikasi ntfy (getar saat layar terkunci)
        </a>

        <p className="flex items-start gap-2 rounded-lg border border-line bg-surface2 p-3 text-xs text-muted">
          <Smartphone size={14} className="mt-0.5 shrink-0" aria-hidden />
          Jam Wear OS (mis. OPPO Watch) menerima notifikasi ini dari HP lewat aplikasi pendampingnya dan ikut bergetar, selama notifikasi Chrome (atau aplikasi ntfy) diizinkan tampil di jam. Halaman ini hanya bergetar selama terbuka dan layar menyala; untuk layar terkunci, pakai aplikasi ntfy.
        </p>
      </div>
    </main>
  );
}
