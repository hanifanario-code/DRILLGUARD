import { KeyRound, LogIn, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { DEMO_EMAIL, DEMO_PASSWORD, useAuth } from '../store/auth';
import { useUi } from '../store/ui';
import { Moon, Sun } from 'lucide-react';

export default function LoginPage({ mode }: { mode: 'login' | 'register' }) {
  const user = useAuth((s) => s.user);
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const navigate = useNavigate();
  const { theme, toggleTheme } = useUi();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/selamat-datang" replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(name, email, password);
      navigate('/selamat-datang', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <button
        className="btn absolute right-4 top-4 !px-3"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-line bg-surface md:grid-cols-2">
        <div className="hidden flex-col justify-between gap-6 border-r border-line bg-surface2 p-8 md:flex">
          <div>
            <div className="flex items-center gap-2">
              <Logo size={44} />
            </div>
            <h1 className="mt-8 text-2xl font-semibold leading-snug">
              Peringatan dini Non-Productive Time pada operasi pengeboran.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Log operasi diklasifikasikan ke empat status (S1–S4), lalu rantai Markov menghitung peluang NPT,
              perkiraan waktu menuju NPT, dan dampak biaya, diesel, serta CO₂.
            </p>
          </div>
          <ul className="space-y-2 text-sm">
            {[
              ['#2FBF71', 'S1 Normal Drilling'],
              ['#F5A524', 'S2 Abnormal Operation'],
              ['#EF4444', 'S3 Non-Productive Time'],
              ['#3B82F6', 'S4 Recovery'],
            ].map(([c, l]) => (
              <li key={l} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} aria-hidden />
                {l}
              </li>
            ))}
          </ul>
        </div>

        <form className="flex flex-col gap-4 p-6 sm:p-8" onSubmit={submit} noValidate>
          <div className="md:hidden">
            <Logo size={38} />
          </div>
          <div>
            <h2 className="text-xl font-semibold">{mode === 'login' ? 'Masuk' : 'Daftar akun'}</h2>
            <p className="mt-1 text-sm text-muted">
              {mode === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
              <Link className="font-medium text-accent2 underline-offset-2 hover:underline" to={mode === 'login' ? '/daftar' : '/login'}>
                {mode === 'login' ? 'Daftar' : 'Masuk'}
              </Link>
            </p>
          </div>
          <p className="rounded-lg border border-s2/50 bg-s2/10 px-3 py-2 text-xs text-ink">
            <KeyRound size={13} className="mr-1 inline" aria-hidden />
            Prototipe: akun tersimpan di browser ini (kata sandi di-hash SHA-256 + salt).
          </p>
          {mode === 'register' && (
            <label>
              <span className="label">Nama</span>
              <input className="w-full" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </label>
          )}
          <label>
            <span className="label">Email</span>
            <input
              className="w-full"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </label>
          <label>
            <span className="label">Kata sandi</span>
            <input
              className="w-full"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
            />
            {mode === 'register' && <span className="mt-1 block text-xs text-muted">Minimal 8 karakter.</span>}
          </label>
          {error && (
            <p role="alert" className="rounded-lg border border-s3/60 bg-s3/10 px-3 py-2 text-sm">
              {error}
            </p>
          )}
          <button className="btn btn-primary w-full" disabled={busy} type="submit">
            {mode === 'login' ? <LogIn size={16} /> : <UserPlus size={16} />}
            {busy ? 'Memproses…' : mode === 'login' ? 'Masuk' : 'Buat akun'}
          </button>
          {mode === 'login' && (
            <button
              type="button"
              className="btn w-full"
              onClick={() => {
                setEmail(DEMO_EMAIL);
                setPassword(DEMO_PASSWORD);
              }}
            >
              Isi akun demo ({DEMO_EMAIL})
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
