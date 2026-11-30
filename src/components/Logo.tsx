/**
 * Logo DRILLGUARD: ikon perisai + menara bor (derrick) di atas well center, dan wordmark DRILL·GUARD.
 * Warna mengikuti token tema: oranye brand untuk perisai & "GUARD", warna teks untuk menara & "DRILL".
 */
export function LogoIcon({ size = 32, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path
        d="M32 4 L56 13 L56 33 C56 47 46 56 32 61 C18 56 8 47 8 33 L8 13 Z"
        fill="rgb(var(--brand) / 0.12)"
        stroke="rgb(var(--brand))"
        strokeWidth={4}
        strokeLinejoin="round"
      />
      <g stroke="rgb(var(--ink))" strokeLinecap="round" fill="none">
        <line x1={20} y1={47} x2={44} y2={47} strokeWidth={3.5} />
        <line x1={24} y1={47} x2={30} y2={17} strokeWidth={3} />
        <line x1={40} y1={47} x2={34} y2={17} strokeWidth={3} />
        <line x1={25.6} y1={39} x2={36.8} y2={31} strokeWidth={1.6} />
        <line x1={38.4} y1={39} x2={27.2} y2={31} strokeWidth={1.6} />
        <line x1={27.2} y1={31} x2={35.6} y2={23} strokeWidth={1.6} />
        <line x1={36.8} y1={31} x2={28.4} y2={23} strokeWidth={1.6} />
      </g>
      <rect x={27.5} y={12} width={9} height={5} rx={1.5} fill="rgb(var(--ink))" />
      <circle cx={32} cy={51} r={3.2} fill="rgb(var(--brand))" />
    </svg>
  );
}

export function Logo({ size = 30, tagline = true, className }: { size?: number; tagline?: boolean; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className ?? ''}`}>
      <LogoIcon size={size} />
      <div className="leading-tight">
        <div className="font-bold tracking-[0.06em]" style={{ fontSize: size * 0.56 }}>
          <span className="text-ink">DRILL</span>
          <span className="text-brand">GUARD</span>
        </div>
        {tagline && (
          <div className="whitespace-nowrap font-medium uppercase tracking-[0.03em] text-muted" style={{ fontSize: Math.max(9.5, size * 0.28) }}>
            Drilling Risk &amp; Downtime Guard
          </div>
        )}
      </div>
    </div>
  );
}
