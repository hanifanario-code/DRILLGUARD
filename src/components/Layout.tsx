import {
  Activity,
  BellRing,
  BookOpen,
  Database,
  Gauge,
  HardHat,
  Home,
  LineChart,
  LogOut,
  Menu,
  Moon,
  Network,
  Sun,
  Wrench,
  X,
  Leaf,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { useUi } from '../store/ui';
import { useAnalysis, useWorkspace } from '../store/workspace';
import { cx } from './ui';
import { Logo } from './Logo';
import { activeLog } from '../store/logs';
import { BackToTop, ScrollManager, ScrollProgress } from './ux';
import { AssistantPanel } from './AssistantPanel';

export const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/selamat-datang', label: 'Selamat datang', icon: Home },
  { to: '/dashboard', label: 'Dashboard', icon: Gauge },
  { to: '/monitoring', label: 'Live Monitoring', icon: Activity },
  { to: '/prediksi', label: 'NPT Prediction', icon: Network },
  { to: '/peringatan', label: 'Early Warning', icon: BellRing },
  { to: '/evaluasi', label: 'Actual vs Predicted', icon: Target },
  { to: '/mitigasi', label: 'Mitigation', icon: Wrench },
  { to: '/dampak', label: 'Scenario & Impact', icon: Leaf },
  { to: '/hsse', label: 'HSSE Monitoring', icon: HardHat },
  { to: '/data', label: 'Data & Model', icon: Database },
  { to: '/panduan', label: 'Panduan', icon: BookOpen },
];

function Brand() {
  return (
    <div className="px-1">
      <Logo size={34} />
    </div>
  );
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  const active = a.alerts.filter((x) => ws.alertStatus[x.id]?.status !== 'resolved').length;
  return (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition',
              isActive ? 'bg-accent/20 text-ink shadow-[inset_3px_0_0_rgb(var(--accent2))]' : 'text-muted hover:bg-surface2 hover:text-ink',
            )
          }
        >
          <Icon size={18} aria-hidden />
          <span className="flex-1">{label}</span>
          {to === '/peringatan' && active > 0 && (
            <span className="num rounded-full bg-s3 px-2 py-0.5 font-mono text-[11px] font-semibold text-white" aria-label={`${active} peringatan aktif`}>
              {active}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout() {
  const { drawerOpen, setDrawer, theme, toggleTheme, explain, toggleExplain } = useUi();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);
  const navigate = useNavigate();
  const loc = useLocation();
  const { ws } = useWorkspace();

  useEffect(() => setDrawer(false), [loc.pathname, setDrawer]);
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
  }, [drawerOpen]);

  const current = NAV.find((n) => loc.pathname.startsWith(n.to));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 overflow-y-auto border-r border-line bg-surface px-3 py-5 lg:flex">
        <Brand />
        <SideNav />
        <p className="mt-auto px-2 text-[11px] leading-relaxed text-muted">
          Prototipe IDEAS 2026. Pendukung keputusan, bukan pengganti penilaian engineer dan SOP operator.
        </p>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col gap-5 overflow-y-auto border-r border-line bg-surface px-3 py-4">
            <div className="flex items-center justify-between">
              <Brand />
              <button className="btn btn-ghost !px-2" onClick={() => setDrawer(false)} aria-label="Tutup menu">
                <X size={20} />
              </button>
            </div>
            <SideNav onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-[env(safe-area-inset-top,0px)] z-40 flex h-[var(--header-h)] items-center gap-2 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-5">
          <ScrollProgress />
          <button className="btn btn-ghost !px-2 lg:hidden" onClick={() => setDrawer(true)} aria-label="Buka menu">
            <Menu size={20} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{current?.label ?? 'DRILLGUARD'}</div>
            <div className="truncate text-xs text-muted">
              <LineChart size={12} className="mr-1 inline" aria-hidden />
              {activeLog(ws).name}
              {ws.well.name ? ` · ${ws.well.name}` : ''}
              {ws.well.field ? ` · ${ws.well.field}` : ''}
            </div>
          </div>
          <button
            className={cx('btn !px-3', explain && 'border-accent2/60')}
            onClick={toggleExplain}
            aria-pressed={explain}
            title="Tampilkan/sembunyikan teks bantuan"
          >
            <BookOpen size={16} aria-hidden />
            <span className="hidden sm:inline">Mode penjelasan</span>
            <span className="text-xs text-muted">{explain ? 'Aktif' : 'Mati'}</span>
          </button>
          <button
            className="btn !px-3"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <div className="hidden text-right text-xs md:block">
            <div className="font-medium">{user?.name}</div>
            <div className="text-muted">{user?.email}</div>
          </div>
          <button
            className="btn !px-3"
            onClick={() => {
              logout();
              navigate('/login', { replace: true });
            }}
            aria-label="Keluar"
          >
            <LogOut size={16} aria-hidden />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </header>
        <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 px-4 py-4 sm:px-5 sm:py-6">
          <div key={loc.pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
        <ScrollManager />
        <BackToTop />
        <AssistantPanel />
      </div>
    </div>
  );
}
