import { describe, expect, it } from 'vitest';
import { buildPublish, parseAck, parseNtfy, validChannel, VIBRATE, type WatchMsg } from '../src/lib/watchLink';

describe('jalur pesan ke jam (ntfy)', () => {
  const m: WatchMsg = { id: 'a1b2c3d4', kind: 'status', level: 2, title: 'BAHAYA · HSSE DRILLGUARD', text: 'Zona merah: 2 personel tanpa PTW', at: 1_800_000_000_000 };

  it('pesan bolak-balik utuh lewat format ntfy', () => {
    const pub = buildPublish('drillguard-0123456789ab', m);
    expect(pub.priority).toBe(5);
    const event = JSON.stringify({ event: 'message', title: pub.title, message: pub.message, tags: pub.tags });
    expect(parseNtfy(event)).toEqual(m);
  });

  it('mengabaikan event lain dan pesan bukan DRILLGUARD', () => {
    expect(parseNtfy(JSON.stringify({ event: 'open' }))).toBeNull();
    expect(parseNtfy(JSON.stringify({ event: 'message', message: 'x', tags: ['lain'] }))).toBeNull();
    expect(parseNtfy('bukan json')).toBeNull();
  });

  it('tanda terima & detak jantung', () => {
    expect(parseAck(JSON.stringify({ event: 'message', tags: ['dg', 'ack_a1b2c3d4'] }))).toBe('a1b2c3d4');
    expect(parseAck(JSON.stringify({ event: 'message', tags: ['dg', 'hb'] }))).toBe('');
    expect(parseAck(JSON.stringify({ event: 'keepalive' }))).toBeNull();
  });

  it('kanal harus acak berformat tetap; getar Bahaya paling panjang', () => {
    expect(validChannel('drillguard-0123456789ab')).toBe(true);
    expect(validChannel('drillguard-xyz')).toBe(false);
    const total = (p: number[]) => p.reduce((a, b) => a + b, 0);
    expect(total(VIBRATE[2])).toBeGreaterThan(total(VIBRATE[1]));
    expect(total(VIBRATE[1])).toBeGreaterThan(total(VIBRATE[0]));
  });
});
