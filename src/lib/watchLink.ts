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

/** Badan JSON untuk publish ntfy (POST ke NTFY). */
export function buildPublish(topic: string, m: WatchMsg) {
  return {
    topic,
    title: m.title,
    message: m.text,
    priority: m.level === 2 ? 5 : m.level === 1 ? 4 : 3,
    tags: ['dg', `lvl${m.level}`, `id_${m.id}`, `k_${m.kind}`, `t_${m.at}`],
  };
}

/** Ubah event SSE ntfy menjadi WatchMsg; null bila bukan pesan DRILLGUARD. */
export function parseNtfy(data: string): WatchMsg | null {
  let d: { event?: string; title?: string; message?: string; tags?: string[] };
  try {
    d = JSON.parse(data);
  } catch {
    return null;
  }
  if (d.event !== 'message' || !d.tags?.includes('dg')) return null;
  const tag = (p: string) => d.tags!.find((t) => t.startsWith(p))?.slice(p.length);
  const lvl = Number(tag('lvl'));
  const id = tag('id_');
  const kind = tag('k_');
  const at = Number(tag('t_'));
  if (!id || ![0, 1, 2].includes(lvl) || (kind !== 'pesan' && kind !== 'status')) return null;
  return { id, kind, level: lvl as WatchLevel, title: d.title ?? '', text: d.message ?? '', at: Number.isFinite(at) ? at : Date.now() };
}

export async function publish(channel: string, m: WatchMsg): Promise<void> {
  const r = await fetch(NTFY, { method: 'POST', body: JSON.stringify(buildPublish(channel, m)) });
  if (!r.ok) throw new Error(`ntfy ${r.status}`);
}

/** Tanda terima / detak jantung dari HP ke laptop. id = id pesan yang diterima, atau null untuk detak. */
export async function sendAck(channel: string, id: string | null): Promise<void> {
  await fetch(NTFY, {
    method: 'POST',
    body: JSON.stringify({ topic: ackTopic(channel), message: id ? 'diterima' : 'aktif', tags: ['dg', id ? `ack_${id}` : 'hb'] }),
  });
}

/** Ambil id pesan dari event tanda terima; '' untuk detak jantung; null bila bukan event DRILLGUARD. */
export function parseAck(data: string): string | null {
  try {
    const d = JSON.parse(data) as { event?: string; tags?: string[] };
    if (d.event !== 'message' || !d.tags?.includes('dg')) return null;
    return d.tags.find((t) => t.startsWith('ack_'))?.slice(4) ?? (d.tags.includes('hb') ? '' : null);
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

export function watchUrl(channel: string): string {
  return `${location.origin}${location.pathname}#/jam?k=${channel}`;
}
