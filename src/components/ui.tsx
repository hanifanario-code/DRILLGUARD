import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Database,
  Info,
  ShieldAlert,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { RiskCategory, StateId } from '../engine/types';
import { GLOSSARY } from '../lib/glossary';
import { RISK_META, STATE_META } from '../lib/meta';
import { useUi } from '../store/ui';
import { useReveal } from './ux';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/** Teks bantuan yang hanya tampil saat "Mode penjelasan" aktif. */
export function Explain({ children, className }: { children: ReactNode; className?: string }) {
  const on = useUi((s) => s.explain);
  if (!on) return null;
  return <p className={cx('text-sm leading-relaxed text-muted', className)}>{children}</p>;
}

export function InfoTip({ k, text }: { k?: keyof typeof GLOSSARY | string; text?: string }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const g = k ? GLOSSARY[k] : undefined;
  const body = text ?? g?.plain;
  if (!body) return null;
  const show = () => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const w = Math.min(256, window.innerWidth - 16);
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    setPos({ left, top: r.bottom + 4 });
  };
  const open = pos !== null;
  return (
    <span className="inline-flex align-middle">
      <button
        ref={btn}
        type="button"
        aria-label={`Penjelasan ${g?.term ?? ''}`}
        aria-describedby={open ? id : undefined}
        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:text-ink"
        onMouseEnter={show}
        onMouseLeave={() => setPos(null)}
        onFocus={show}
        onBlur={() => setPos(null)}
        onClick={() => (open ? setPos(null) : show())}
      >
        <Info size={15} aria-hidden />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{ left: pos.left, top: pos.top, width: Math.min(256, window.innerWidth - 16) }}
          className="pointer-events-none fixed z-[70] rounded-lg border border-line bg-surface2 p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-ink shadow-xl"
        >
          {g && <strong className="mb-1 block text-[13px]">{g.term}</strong>}
          {body}
        </span>
      )}
    </span>
  );
}

export function Card({
  title,
  finding,
  info,
  actions,
  children,
  className,
  bodyClass,
  id,
}: {
  title: string;
  finding?: ReactNode;
  info?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  id?: string;
}) {
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} id={id} className={cx('panel flex min-w-0 flex-col', className)} aria-label={title}>
      <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted">
            {title}
            {info && <InfoTip k={info} />}
          </h2>
          {finding && <p className="mt-1 text-[15px] font-semibold leading-snug text-ink">{finding}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={cx('min-w-0 flex-1 p-4', bodyClass)}>{children}</div>
    </section>
  );
}

export function Kpi({
  label,
  value,
  sub,
  meaning,
  icon: Icon,
  tone,
  info,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  meaning: string;
  icon: LucideIcon;
  tone?: string;
  info?: string;
}) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className="panel flex min-w-0 flex-col gap-1 p-4" style={tone ? { boxShadow: `inset 3px 0 0 ${tone}` } : undefined}>
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
        <Icon size={15} aria-hidden style={tone ? { color: tone } : undefined} />
        <span className="truncate">{label}</span>
        {info && <InfoTip k={info} />}
      </div>
      <div className="num break-words font-mono text-2xl font-semibold leading-tight text-ink">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
      <Explain className="!text-xs">Artinya: {meaning}</Explain>
    </div>
  );
}

export function EmptyState({ title, text }: { title?: string; text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line px-4 py-10 text-center">
      <Database size={28} className="text-muted" aria-hidden />
      <p className="font-semibold">{title ?? 'Belum ada data operasi'}</p>
      <p className="max-w-md text-sm text-muted">
        {text ?? 'Grafik ini dihitung dari log operasi sumur Anda. Isi atau impor data terlebih dahulu.'}
      </p>
      <Link to="/data" className="btn btn-primary">
        Isi data sumur
      </Link>
    </div>
  );
}

export function StateBadge({ s, long }: { s: StateId; long?: boolean }) {
  const m = STATE_META[s];
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-sans text-xs font-semibold text-ink"
      style={{ borderColor: `${m.color}88`, background: `${m.color}22` }}
    >
      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} aria-hidden />
      {m.code}
      {long ? ` ${m.name}` : ` ${m.plain}`}
    </span>
  );
}

const RISK_ICON: Record<RiskCategory, LucideIcon> = {
  0: CheckCircle2,
  1: AlertTriangle,
  2: ShieldAlert,
  3: AlertOctagon,
};

export function RiskBadge({ c, size = 'sm' }: { c: RiskCategory; size?: 'sm' | 'lg' }) {
  const m = RISK_META[c];
  const Icon = RISK_ICON[c];
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-sans font-semibold text-ink',
        size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs',
      )}
      style={{ borderColor: `${m.color}99`, background: `${m.color}26` }}
    >
      <Icon size={size === 'lg' ? 16 : 13} style={{ color: m.color }} aria-hidden />
      {m.name}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, input, select, textarea')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-b-none p-5 sm:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn btn-ghost !px-2" onClick={onClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <div className="text-sm text-muted">{message}</div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="btn" onClick={onCancel}>
          Batal
        </button>
        <button className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function LegendRow({ items }: { items: { label: string; color: string; dash?: boolean; dot?: boolean }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legenda">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={cx('inline-block', i.dot ? 'h-2.5 w-2.5 rounded-full' : 'h-1 w-4 rounded')}
            style={
              i.dash
                ? { borderTop: `2px dashed ${i.color}`, height: 0 }
                : { background: i.color }
            }
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function Field({
  label,
  hint,
  children,
  info,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  info?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="label flex items-center gap-1">
        {label}
        {info && <InfoTip text={info} />}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function NumberInput({
  value,
  onChange,
  step,
  min,
  max,
  placeholder,
  ariaLabel,
  className,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  step?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    const parsed = text.trim() === '' ? null : Number(text.replace(',', '.'));
    if (parsed !== value) setText(value === null ? '' : String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      className={cx('w-full font-mono', className)}
      value={text}
      placeholder={placeholder}
      data-step={step}
      onChange={(e) => {
        setText(e.target.value);
        const t = e.target.value.trim().replace(',', '.');
        if (t === '') return onChange(null);
        const n = Number(t);
        if (!Number.isFinite(n)) return;
        if (min !== undefined && n < min) return;
        if (max !== undefined && n > max) return;
        onChange(n);
      }}
    />
  );
}

export function Disclaimer() {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-line bg-surface2 px-3 py-2 text-xs text-muted">
      <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
      Pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator.
    </p>
  );
}

export function PageHeader({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold sm:text-2xl">{title}</h1>
        {desc && <Explain className="mt-1 max-w-3xl">{desc}</Explain>}
      </div>
      {children}
    </div>
  );
}
