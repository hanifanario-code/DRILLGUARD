import { describe, expect, it } from 'vitest';
import type { LogRow } from '../src/engine/types';
import { activateLog, activeLog, addLogs, defaultLogName, deleteLog, ensureLogs, renameLog, syncActive, uniqueName, type WithLogs } from '../src/store/logs';

const W = (rows: LogRow[]): WithLogs => ({ rows });

const row = (start: string): LogRow => ({
  id: start,
  wellId: 'w',
  start,
  end: start,
  activity: '',
  depth: null,
  rop: null,
  wob: null,
  rpm: null,
  torque: null,
  pumpPressure: null,
  flowRate: null,
  event: '',
  manualState: null,
});

describe('banyak log operasi bernama', () => {
  it('data lama tanpa logs → satu log berisi baris yang ada', () => {
    const w = ensureLogs(W([row('a')]));
    expect(w.logs).toHaveLength(1);
    expect(w.logs![0].rows).toEqual([row('a')]);
    expect(activeLog(w).name).toBe('Log Operasi 1');
  });

  it('nama awal dari nama file dan nama unik', () => {
    expect(defaultLogName('ledok_cepu.xlsx')).toBe('Log Operasi ledok cepu');
    expect(defaultLogName('log-jangkrik-balikpapan.csv')).toBe('Log jangkrik balikpapan');
    const logs = [{ id: '1', name: 'Log A', rows: [], createdAt: 0 }];
    expect(uniqueName('Log A', logs)).toBe('Log A (2)');
    expect(uniqueName('  ', logs)).toBe('Log Operasi');
  });

  it('impor 3 file sekaligus → 3 log baru, log pertama aktif', () => {
    let w = ensureLogs(W([row('lama')]));
    w = addLogs(
      w,
      [
        { name: 'Log Operasi Ledok, Cepu', rows: [row('l1'), row('l2')] },
        { name: 'Log Operasi Jangkrik, Balikpapan', rows: [row('j1')] },
        { name: 'Log Operasi Ledok, Cepu', rows: [row('x')] },
      ],
      true,
    );
    expect(w.logs!.map((l) => l.name)).toEqual(['Log Operasi 1', 'Log Operasi Ledok, Cepu', 'Log Operasi Jangkrik, Balikpapan', 'Log Operasi Ledok, Cepu (2)']);
    expect(activeLog(w).name).toBe('Log Operasi Ledok, Cepu');
    expect(w.rows.map((r) => r.id)).toEqual(['l1', 'l2']);
  });

  it('edit baris log aktif tersimpan; pindah log membawa barisnya sendiri', () => {
    let w = addLogs(ensureLogs(W([row('a')])), [{ name: 'B', rows: [row('b')] }], false);
    w = syncActive({ ...w, rows: [...w.rows, row('a2')] });
    const idB = w.logs![1].id;
    w = activateLog(w, idB);
    expect(w.rows.map((r) => r.id)).toEqual(['b']);
    w = activateLog(w, 'log-1');
    expect(w.rows.map((r) => r.id)).toEqual(['a', 'a2']);
  });

  it('ganti nama dan hapus log aktif', () => {
    let w = addLogs(ensureLogs(W([])), [{ name: 'B', rows: [row('b')] }], false);
    w = renameLog(w, 'log-1', 'Log Operasi Ledok, Cepu');
    expect(activeLog(w).name).toBe('Log Operasi Ledok, Cepu');
    w = deleteLog(w, 'log-1');
    expect(w.logs).toHaveLength(1);
    expect(activeLog(w).name).toBe('B');
    expect(w.rows.map((r) => r.id)).toEqual(['b']);
    w = deleteLog(w, w.activeLogId!);
    expect(w.logs).toHaveLength(1);
    expect(w.rows).toEqual([]);
  });
});
