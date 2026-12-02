import { describe, expect, it } from 'vitest';
import { buildPublish, ntfyAppUrl, parseAck, parseNtfy, validChannel, VIBRATE } from '../src/lib/watchLink';

describe('jalur pesan ke jam (ntfy)', () => {
  it('status Bahaya: prioritas maksimum, tag emoji, dan terbaca kembali sebagai Bahaya', () => {
    const pub = buildPublish('drillguard-0123456789ab', { kind: 'status', level: 2, title: 'BAHAYA · HSSE DRILLGUARD', text: 'Zona merah: 2 personel tanpa PTW' });
    expect(pub.priority).toBe(5);
    expect(pub.tags).toEqual(['rotating_light']);
    // bentuk event SSE dari server ntfy
    const ev = JSON.stringify({ id: 'Xy12Ab', time: 1_800_000_000, event: 'message', topic: pub.topic, title: pub.title, message: pub.message, priority: pub.priority, tags: pub.tags });
    expect(parseNtfy(ev)).toEqual({ id: 'Xy12Ab', kind: 'status', level: 2, title: pub.title, text: pub.message, at: 1_800_000_000_000 });
  });

  it('pesan manual Waspada dikenali sebagai pesan; prioritas default dibaca Aman', () => {
    const pub = buildPublish('drillguard-0123456789ab', { kind: 'pesan', level: 1, title: 'Pesan', text: 'Segera ke titik kumpul' });
    expect(pub.priority).toBe(4);
    const m = parseNtfy(JSON.stringify({ id: 'a', time: 1, event: 'message', message: 'x', priority: 4, tags: pub.tags }));
    expect(m?.kind).toBe('pesan');
    expect(m?.level).toBe(1);
    expect(parseNtfy(JSON.stringify({ id: 'b', time: 1, event: 'message', message: 'x' }))?.level).toBe(0);
  });

  it('mengabaikan event selain pesan', () => {
    expect(parseNtfy(JSON.stringify({ id: 'c', event: 'open' }))).toBeNull();
    expect(parseNtfy(JSON.stringify({ id: 'd', event: 'keepalive' }))).toBeNull();
    expect(parseNtfy('bukan json')).toBeNull();
  });

  it('tanda terima & detak jantung', () => {
    expect(parseAck(JSON.stringify({ event: 'message', message: 'ack:Xy12Ab' }))).toBe('Xy12Ab');
    expect(parseAck(JSON.stringify({ event: 'message', message: 'hb' }))).toBe('');
    expect(parseAck(JSON.stringify({ event: 'message', message: 'lain' }))).toBeNull();
    expect(parseAck(JSON.stringify({ event: 'keepalive' }))).toBeNull();
  });

  it('kanal acak berformat tetap; tautan aplikasi ntfy; getar Bahaya paling panjang', () => {
    expect(validChannel('drillguard-0123456789ab')).toBe(true);
    expect(validChannel('drillguard-xyz')).toBe(false);
    expect(ntfyAppUrl('drillguard-0123456789ab')).toBe('ntfy://ntfy.sh/drillguard-0123456789ab');
    const total = (p: number[]) => p.reduce((a, b) => a + b, 0);
    expect(total(VIBRATE[2])).toBeGreaterThan(total(VIBRATE[1]));
    expect(total(VIBRATE[1])).toBeGreaterThan(total(VIBRATE[0]));
  });
});
