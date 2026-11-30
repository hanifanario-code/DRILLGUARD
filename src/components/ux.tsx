import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Kembali ke atas setiap pindah halaman (tanpa animasi agar tidak "terseret"). */
export function ScrollManager() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

/** Elemen muncul halus (fade + naik) saat pertama kali masuk layar. */
export function useReveal<T extends HTMLElement>(): RefObject<T> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduceMotion() || !('IntersectionObserver' in window)) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) return; // sudah terlihat: jangan disembunyikan
    el.classList.add('reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            el.classList.add('reveal-in');
            io.disconnect();
          }
      },
      { rootMargin: '0px 0px -40px 0px', threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

export interface SectionLink {
  id: string;
  label: string;
}

/** Navigasi seksi lengket dengan penanda seksi aktif (scroll-spy) dan lompat halus. */
export function SectionNav({ sections }: { sections: SectionLink[] }) {
  const [active, setActive] = useState(sections[0]?.id ?? '');
  const navRef = useRef<HTMLDivElement>(null);
  const lock = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      if (Date.now() < lock.current) return;
      const line = 140;
      let cur = sections[0]?.id ?? '';
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top - line <= 0) cur = s.id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4)
        cur = sections[sections.length - 1]?.id ?? cur;
      setActive(cur);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [sections]);

  useEffect(() => {
    const chip = navRef.current?.querySelector<HTMLElement>(`[data-sec="${active}"]`);
    const nav = navRef.current;
    if (chip && nav) nav.scrollTo({ left: chip.offsetLeft - nav.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  const go = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    lock.current = Date.now() + 900;
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 57;
    const bar = navRef.current?.parentElement?.getBoundingClientRect().height ?? 56;
    const top = el.getBoundingClientRect().top + window.scrollY - header - bar - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion() ? 'auto' : 'smooth' });
  };

  return (
    <nav
      aria-label="Bagian halaman"
      className="sticky top-[calc(var(--header-h)+env(safe-area-inset-top,0px))] z-30 -mx-4 mb-4 border-b border-line bg-bg/85 px-4 py-2 backdrop-blur sm:-mx-5 sm:px-5"
    >
      <div ref={navRef} className="no-scrollbar flex snap-x gap-1 overflow-x-auto">
        {sections.map((s) => (
          <button
            key={s.id}
            data-sec={s.id}
            onClick={() => go(s.id)}
            aria-current={active === s.id ? 'true' : undefined}
            className={cx(
              'min-h-[40px] shrink-0 snap-start whitespace-nowrap rounded-full border px-3 text-sm font-medium transition-colors',
              active === s.id
                ? 'border-accent2/70 bg-accent/20 text-ink'
                : 'border-transparent text-muted hover:bg-surface2 hover:text-ink',
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
    </nav>
  );
}

/** Tombol kembali ke atas, muncul setelah menggulir cukup jauh. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 700);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <button
      aria-label="Kembali ke atas"
      onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' })}
      className={cx(
        'btn fixed bottom-20 right-5 z-40 !h-12 !w-12 !rounded-full !p-0 shadow-lg transition-all duration-300',
        show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0',
      )}
      tabIndex={show ? 0 : -1}
    >
      <ArrowUp size={20} />
    </button>
  );
}

/** Indikator progres gulir tipis di bawah topbar. */
export function ScrollProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? window.scrollY / max : 0;
        if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px]">
      <div ref={bar} className="h-full origin-left bg-accent2/80" style={{ transform: 'scaleX(0)' }} />
    </div>
  );
}
