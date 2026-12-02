/**
 * Jalur pesan laptop → HP pekerja → jam (Wear OS) lewat ntfy.sh (layanan push publik gratis, tanpa akun).
 * Laptop mengirim ke kanal acak; HP berlangganan lewat SSE, bergetar, menampilkan notifikasi
 * (diteruskan Wear OS ke jam), lalu mengirim tanda terima ke kanal "<kanal>-ack".
 */
export const NTFY = 'https://ntfy.sh';

export type WatchLevel = 0 | 1 | 2;

export interface WatchMsg {
  id: string;
  kind: 'pesan' | 'status';
  level: WatchLevel;
  title: string;
  text: string;
  /** waktu kirim (ms epoch) */
  at: number;
}

export const LEVEL_NAME: Record<WatchLevel, string> = { 0: 'AMAN', 1: 'WASPADA', 2: 'BAHAYA' };
export const LEVEL_COLOR: Record<WatchLevel, string> = { 0: '#2FBF71', 1: '#EAB308', 2: '#EF4444' };
/** pola getar (ms) per level: makin berbahaya makin panjang */
export const VIBRATE: Record<WatchLevel, number[]> = { 0: [150], 1: [300, 150, 300], 2: [600, 200, 600, 200, 1000] };

const CHANNEL_RE = /^drillguard-[0-9a-f]{12}$/;

export function newChannel(): string {
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return `drillguard-${[...b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export const validChannel = (k: string | null | undefined): k is string => !!k && CHANNEL_RE.test(k);
export const ackTopic = (channel: string) => `${channel}-ack`;

export function newMsgId(): string {
  const b = new Uint8Array(4);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** tag emoji ntfy per level (tampil rapi di aplikasi ntfy Android) */
const LEVEL_TAG: Record<WatchLevel, string> = { 0: 'white_check_mark', 1: 'warning', 2: 'rotating_light' };
const PESAN_TAG = 'speech_balloon';

/**
 * Badan JSON untuk publish ntfy (POST ke NTFY). Tingkat bahaya dibawa oleh prioritas ntfy
 * (5 = maksimum: getar panjang & pop-up di aplikasi ntfy), sehingga pesan juga tampil benar di aplikasi ntfy.
 */
export function buildPublish(topic: string, m: Pick<WatchMsg, 'kind' | 'level' | 'title' | 'text'>) {
  return {
    topic,
    title: m.title,
    message: m.text,
    priority: m.level === 2 ? 5 : m.level === 1 ? 4 : 3,
    tags: m.kind === 'pesan' ? [LEVEL_TAG[m.level], PESAN_TAG] : [LEVEL_TAG[m.level]],
  };
}

/** Ubah event SSE ntfy menjadi WatchMsg (id = id pesan dari server ntfy); null bila bukan pesan. */
export function parseNtfy(data: string): WatchMsg | null {
  let d: { id?: string; time?: number; event?: string; title?: string; message?: string; tags?: string[]; priority?: number };
  try {
    d = JSON.parse(data);
  } catch {
    return null;
  }
  if (d.event !== 'message' || !d.id) return null;
  const p = d.priority ?? 3;
  return {
    id: d.id,
    kind: d.tags?.includes(PESAN_TAG) ? 'pesan' : 'status',
    level: p >= 5 ? 2 : p === 4 ? 1 : 0,
    title: d.title ?? '',
    text: d.message ?? '',
    at: typeof d.time === 'number' ? d.time * 1000 : Date.now(),
  };
}

/** Kirim pesan; mengembalikan id pesan dari server ntfy (dipakai untuk mencocokkan tanda terima). */
export async function publish(channel: string, m: Pick<WatchMsg, 'kind' | 'level' | 'title' | 'text'>): Promise<string> {
  const r = await fetch(NTFY, { method: 'POST', body: JSON.stringify(buildPublish(channel, m)) });
  if (!r.ok) throw new Error(`ntfy ${r.status}`);
  const j = (await r.json()) as { id?: string };
  return j.id ?? '';
}

/** Tanda terima / detak jantung dari HP ke laptop. id = id pesan yang diterima, atau null untuk detak. */
export async function sendAck(channel: string, id: string | null): Promise<void> {
  await fetch(NTFY, { method: 'POST', body: JSON.stringify({ topic: ackTopic(channel), message: id ? `ack:${id}` : 'hb' }) });
}

/** Ambil id pesan dari event tanda terima; '' untuk detak jantung; null bila bukan tanda terima. */
export function parseAck(data: string): string | null {
  try {
    const d = JSON.parse(data) as { event?: string; message?: string };
    if (d.event !== 'message' || !d.message) return null;
    if (d.message === 'hb') return '';
    return d.message.startsWith('ack:') ? d.message.slice(4) : null;
  } catch {
    return null;
  }
}

/** Berlangganan topik lewat Server-Sent Events. Mengembalikan fungsi untuk menutup. */
export function subscribe(topic: string, onData: (data: string) => void, onState?: (open: boolean) => void): () => void {
  const es = new EventSource(`${NTFY}/${topic}/sse`);
  es.onopen = () => onState?.(true);
  es.onerror = () => onState?.(false);
  es.onmessage = (e) => onData(e.data);
  return () => es.close();
}

/** Tautan langganan untuk aplikasi ntfy Android (tetap bergetar walau layar terkunci). */
export const ntfyAppUrl = (channel: string) => `ntfy://ntfy.sh/${channel}`;

export function watchUrl(channel: string): string {
  return `${location.origin}${location.pathname}#/jam?k=${channel}`;
}
