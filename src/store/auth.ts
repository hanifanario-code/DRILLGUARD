import { create } from 'zustand';

export interface User {
  id: string;
  name: string;
  email: string;
}

/** Antarmuka autentikasi. Implementasi lokal saat ini dapat diganti layanan server tanpa mengubah UI. */
export interface AuthService {
  register(name: string, email: string, password: string): Promise<User>;
  login(email: string, password: string): Promise<User>;
  logout(): void;
  currentUser(): User | null;
}

interface StoredUser extends User {
  salt: string;
  hash: string;
  createdAt: number;
}

const USERS_KEY = 'drillguard:users';
const SESSION_KEY = 'drillguard:session';
export const DEMO_EMAIL = 'demo@drillguard.id';
export const DEMO_PASSWORD = 'drillguard2026';

const toHex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(salt: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(await crypto.subtle.digest('SHA-256', data));
}

function randomSalt(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return toHex(b.buffer);
}

/** Akses localStorage yang aman: bisa diblokir (mode privat, iframe, data situs dihapus). */
const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* penyimpanan tidak tersedia */
    }
  },
  remove(k: string) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* penyimpanan tidak tersedia */
    }
  },
};

function readUsers(): StoredUser[] {
  try {
    return JSON.parse(store.get(USERS_KEY) ?? '[]') as StoredUser[];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]) {
  store.set(USERS_KEY, JSON.stringify(users));
}

const publicUser = ({ id, name, email }: StoredUser): User => ({ id, name, email });

export class AuthError extends Error {}

/** Prototipe: akun disimpan di localStorage browser ini (hash SHA-256 + salt via Web Crypto). */
export class LocalAuthService implements AuthService {
  private ready: Promise<void>;

  constructor() {
    this.ready = this.ensureDemo();
  }

  private async ensureDemo() {
    const users = readUsers();
    if (users.some((u) => u.email === DEMO_EMAIL)) return;
    const salt = randomSalt();
    users.push({
      id: 'demo',
      name: 'Tim Demo',
      email: DEMO_EMAIL,
      salt,
      hash: await sha256(salt, DEMO_PASSWORD),
      createdAt: Date.now(),
    });
    writeUsers(users);
  }

  async register(name: string, email: string, password: string): Promise<User> {
    await this.ready;
    const e = email.trim().toLowerCase();
    if (!name.trim()) throw new AuthError('Nama wajib diisi.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new AuthError('Format email tidak valid.');
    if (password.length < 8) throw new AuthError('Kata sandi minimal 8 karakter.');
    const users = readUsers();
    if (users.some((u) => u.email === e)) throw new AuthError('Email sudah terdaftar. Silakan masuk.');
    const salt = randomSalt();
    const u: StoredUser = {
      id: `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: name.trim(),
      email: e,
      salt,
      hash: await sha256(salt, password),
      createdAt: Date.now(),
    };
    writeUsers([...users, u]);
    store.set(SESSION_KEY, u.id);
    return publicUser(u);
  }

  async login(email: string, password: string): Promise<User> {
    await this.ready;
    const e = email.trim().toLowerCase();
    const u = readUsers().find((x) => x.email === e);
    if (!u || (await sha256(u.salt, password)) !== u.hash) throw new AuthError('Email atau kata sandi salah.');
    store.set(SESSION_KEY, u.id);
    return publicUser(u);
  }

  logout() {
    store.remove(SESSION_KEY);
  }

  currentUser(): User | null {
    const id = store.get(SESSION_KEY);
    const u = id ? readUsers().find((x) => x.id === id) : undefined;
    return u ? publicUser(u) : null;
  }
}

export const authService: AuthService = new LocalAuthService();

interface AuthState {
  user: User | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: authService.currentUser(),
  login: async (email, password) => set({ user: await authService.login(email, password) }),
  register: async (name, email, password) => set({ user: await authService.register(name, email, password) }),
  logout: () => {
    authService.logout();
    set({ user: null });
  },
}));
