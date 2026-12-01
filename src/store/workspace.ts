import { useMemo } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { analyze, type Analysis } from '../engine/pipeline';
import { DEFAULT_PARAMS, DEFAULT_WELL, type ModelParams, type WellInfo } from '../engine/params';
import type { HsseInput, Incident } from '../engine/hsse';
import type { Person, ZoneConfig } from '../engine/zones';
import type { GeoPoint } from '../engine/geo';
import type { LogRow } from '../engine/types';
import { useAuth } from './auth';
import { activeLog, ensureLogs, syncActive, type OpLog } from './logs';

export type AlertStatus = 'ack' | 'resolved';
export interface AlertState {
  status: AlertStatus;
  at: number;
  by: string;
}

export type ActionOutcome = 'Belum dinilai' | 'Efektif' | 'Sebagian efektif' | 'Tidak efektif';

export interface ActionLog {
  id: string;
  /** waktu dicatat / direncanakan */
  time: string;
  action: string;
  /** penanggung jawab */
  officer: string;
  evaluation: string;
  status: 'Direncanakan' | 'Berjalan' | 'Selesai';
  /** kunci rekomendasi terkait (jenis NPT) */
  recKey?: string;
  /** peringatan terkait */
  alertId?: string;
  /** tenggat */
  dueAt?: string;
  /** waktu tindakan dilaksanakan */
  doneAt?: string;
  outcome?: ActionOutcome;
}

export interface Workspace {
  version: 1;
  well: WellInfo;
  params: ModelParams;
  /** baris log AKTIF (selalu sama dengan logs[activeLogId].rows) */
  rows: LogRow[];
  /** semua log operasi bernama (opsional untuk data lama) */
  logs?: OpLog[];
  activeLogId?: string;
  alertStatus: Record<string, AlertState>;
  actions: ActionLog[];
  hsse: HsseInput;
  /** riwayat insiden / near miss (opsional untuk data lama) */
  incidents?: Incident[];
  /** personel di peta zona HSSE (opsional untuk data lama) */
  personnel?: Person[];
  /** jari-jari zona (asumsi pengguna) */
  zones?: ZoneConfig;
  /** koordinat GPS pusat sumur, ditetapkan pengguna dari GPS perangkat (opsional) */
  gpsOrigin?: GeoPoint;
  /** kanal pesan ke jam pekerja (ntfy.sh, acak) */
  watchChannel?: string;
  tourDone: boolean;
  updatedAt: number;
}

export const EMPTY_HSSE: HsseInput = {
  h2sPpm: null,
  lelPct: null,
  lelSetpoint: null,
  redZonePersons: null,
  ptwActive: false,
  windSpeed: null,
  craneWindLimit: null,
};

export const newWorkspace = (): Workspace => ({
  version: 1,
  well: { ...DEFAULT_WELL },
  params: structuredClone(DEFAULT_PARAMS),
  rows: [],
  logs: [{ id: 'log-1', name: 'Log Operasi 1', rows: [], createdAt: Date.now() }],
  activeLogId: 'log-1',
  alertStatus: {},
  actions: [],
  hsse: { ...EMPTY_HSSE },
  incidents: [],
  tourDone: false,
  updatedAt: Date.now(),
});

interface WsState {
  workspaces: Record<string, Workspace>;
  update: (userId: string, fn: (w: Workspace) => Workspace) => void;
  replace: (userId: string, w: Workspace) => void;
  reset: (userId: string) => void;
}

export const useWorkspaceStore = create<WsState>()(
  persist(
    (set) => ({
      workspaces: {},
      update: (userId, fn) =>
        set((s) => ({
          workspaces: {
            ...s.workspaces,
            [userId]: { ...syncActive(fn(ensureLogs(s.workspaces[userId] ?? newWorkspace()))), updatedAt: Date.now() },
          },
        })),
      replace: (userId, w) => set((s) => ({ workspaces: { ...s.workspaces, [userId]: w } })),
      reset: (userId) =>
        set((s) => ({
          workspaces: { ...s.workspaces, [userId]: { ...newWorkspace(), tourDone: s.workspaces[userId]?.tourDone ?? false } },
        })),
    }),
    { name: 'drillguard:workspaces', storage: createJSONStorage(() => localStorage) },
  ),
);

const FALLBACK = newWorkspace();

/** Workspace milik akun yang sedang masuk, plus fungsi pembaruan terikat. */
export function useWorkspace() {
  const userId = useAuth((s) => s.user?.id ?? '');
  const raw = useWorkspaceStore((s) => s.workspaces[userId]) ?? FALLBACK;
  const ws = useMemo(() => ensureLogs(raw), [raw]);
  const updateRaw = useWorkspaceStore((s) => s.update);
  const replaceRaw = useWorkspaceStore((s) => s.replace);
  const resetRaw = useWorkspaceStore((s) => s.reset);
  return useMemo(
    () => ({
      ws,
      userId,
      update: (fn: (w: Workspace) => Workspace) => updateRaw(userId, fn),
      replace: (w: Workspace) => replaceRaw(userId, w),
      reset: () => resetRaw(userId),
    }),
    [ws, userId, updateRaw, replaceRaw, resetRaw],
  );
}

let cache: { rows: LogRow[]; params: ModelParams; wellId: string; result: Analysis } | null = null;

/** Hasil analisis (memo global agar tidak dihitung ulang di setiap komponen). */
export function useAnalysis(): Analysis {
  const { ws } = useWorkspace();
  const { rows, params } = ws;
  // Kunci analisis per log agar status peringatan tidak tercampur antar-log.
  const wellId = ws.activeLogId ?? ws.well.id;
  return useMemo(() => {
    if (cache && cache.rows === rows && cache.params === params && cache.wellId === wellId) return cache.result;
    const result = analyze(rows, params, wellId);
    cache = { rows, params, wellId, result };
    return result;
  }, [rows, params, wellId]);
}

export function isValidWorkspace(x: unknown): x is Workspace {
  if (!x || typeof x !== 'object') return false;
  const w = x as Partial<Workspace>;
  return Array.isArray(w.rows) && !!w.params && !!w.well;
}

/** Log aktif (nama & id) untuk ditampilkan. */
export function useActiveLog(): OpLog {
  const { ws } = useWorkspace();
  return useMemo(() => activeLog(ws), [ws]);
}
