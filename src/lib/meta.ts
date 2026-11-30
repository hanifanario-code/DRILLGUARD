import type { RiskCategory, StateId } from '../engine/types';

export const STATE_META: Record<StateId, { code: string; name: string; color: string; plain: string }> = {
  0: { code: 'S1', name: 'Normal Drilling', color: '#2FBF71', plain: 'Normal' },
  1: { code: 'S2', name: 'Abnormal Operation', color: '#F5A524', plain: 'Abnormal' },
  2: { code: 'S3', name: 'Non-Productive Time', color: '#EF4444', plain: 'NPT' },
  3: { code: 'S4', name: 'Recovery', color: '#3B82F6', plain: 'Pemulihan' },
};

export const RISK_META: Record<RiskCategory, { name: string; color: string; label: string }> = {
  0: { name: 'Low', color: '#2FBF71', label: 'Rendah' },
  1: { name: 'Medium', color: '#EAB308', label: 'Sedang' },
  2: { name: 'High', color: '#EF4444', label: 'Tinggi' },
  3: { name: 'Critical', color: '#A855F7', label: 'Kritis' },
};
