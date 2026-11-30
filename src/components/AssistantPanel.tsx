import { ArrowRight, Bot, MessageCircle, SendHorizontal, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { answer, type AssistantContext, type AssistantReply } from '../lib/assistant';
import { useAnalysis, useWorkspace } from '../store/workspace';
import { cx } from './ui';

interface Msg {
  id: number;
  from: 'user' | 'bot';
  text?: string;
  reply?: AssistantReply;
}

const todayMs = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
};

/** Menyusun baris jawaban: baris "• " dikelompokkan menjadi daftar butir. */
function Lines({ lines }: { lines: string[] }) {
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length)
      out.push(
        <ul key={`u${out.length}`} className="list-disc space-y-0.5 pl-4">
          {bullets.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>,
      );
    bullets = [];
  };
  lines.forEach((l, i) => {
    if (l.startsWith('• ')) bullets.push(l.slice(2));
    else {
      flush();
      out.push(<p key={`p${i}`}>{l}</p>);
    }
  });
  flush();
  return <div className="space-y-1.5">{out}</div>;
}

export function AssistantPanel() {
  const a = useAnalysis();
  const { ws } = useWorkspace();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const idRef = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const ctx: AssistantContext = useMemo(
    () => ({
      a,
      well: ws.well,
      params: ws.params,
      alertStatus: ws.alertStatus,
      actions: ws.actions,
      hsse: ws.hsse,
      incidents: ws.incidents ?? [],
      personnel: ws.personnel ?? [],
      zones: ws.zones,
      todayMs: todayMs(),
    }),
    [a, ws],
  );

  const [msgs, setMsgs] = useState<Msg[]>(() => [{ id: 0, from: 'bot', reply: answer('halo', ctx) }]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [msgs, open]);

  const ask = (q: string) => {
    const text = q.trim();
    if (!text) return;
    const reply = answer(text, ctx);
    setMsgs((m) => [...m, { id: idRef.current++, from: 'user', text }, { id: idRef.current++, from: 'bot', reply }]);
    setInput('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="dg-assistant"
        className={cx(
          'btn btn-primary fixed bottom-5 right-5 z-[45] !h-12 !rounded-full !px-4 shadow-lg shadow-black/30 transition-transform',
          open && 'scale-90 opacity-0 pointer-events-none',
        )}
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <MessageCircle size={20} aria-hidden />
        <span className="hidden sm:inline">Asisten</span>
      </button>

      {open && (
        <section
          id="dg-assistant"
          role="dialog"
          aria-label="Asisten DRILLGUARD"
          className="toast-in panel fixed bottom-3 right-3 z-[55] flex h-[min(620px,calc(100vh-90px))] w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden shadow-2xl shadow-black/40"
        >
          <header className="flex items-center gap-2 border-b border-line bg-surface2 px-3 py-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/25 text-accent2">
              <Bot size={18} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">Asisten DRILLGUARD</div>
              <div className="truncate text-[11px] text-muted">Berbasis aturan · tanpa AI generatif · jawaban dari data aplikasi</div>
            </div>
            <button
              className="btn btn-ghost !min-h-[36px] !px-2"
              aria-label="Bersihkan percakapan"
              title="Bersihkan percakapan"
              onClick={() => setMsgs([{ id: idRef.current++, from: 'bot', reply: answer('halo', ctx) }])}
            >
              <Trash2 size={16} />
            </button>
            <button className="btn btn-ghost !min-h-[36px] !px-2" aria-label="Tutup asisten" onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-3 py-3 text-sm" aria-live="polite">
            {msgs.map((m) =>
              m.from === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3 py-2 text-onaccent">{m.text}</div>
                </div>
              ) : (
                <div key={m.id} className="row-in flex gap-2">
                  <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/20 text-accent2">
                    <Bot size={13} aria-hidden />
                  </span>
                  <div className="min-w-0 max-w-[88%] space-y-2">
                    <div className="rounded-2xl rounded-tl-md border border-line bg-surface2 px-3 py-2 leading-relaxed">
                      <Lines lines={m.reply!.lines} />
                    </div>
                    {m.reply!.links && (
                      <div className="flex flex-wrap gap-1">
                        {m.reply!.links.map((l) => (
                          <button
                            key={l.to}
                            className="btn !min-h-[32px] !px-2.5 text-xs"
                            onClick={() => {
                              navigate(l.to);
                              if (window.innerWidth < 768) setOpen(false);
                            }}
                          >
                            {l.label} <ArrowRight size={13} />
                          </button>
                        ))}
                      </div>
                    )}
                    {m.reply!.suggestions && m === msgs[msgs.length - 1] && (
                      <div className="flex flex-wrap gap-1">
                        {m.reply!.suggestions.map((s) => (
                          <button key={s} onClick={() => ask(s)} className="min-h-[32px] rounded-full border border-accent2/50 px-2.5 text-xs text-ink hover:bg-accent/15">
                            {s}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-line bg-surface px-3 py-2">
            <label htmlFor="dg-assistant-input" className="sr-only">
              Tulis pertanyaan
            </label>
            <input
              id="dg-assistant-input"
              ref={inputRef}
              className="min-w-0 flex-1 text-sm"
              placeholder="Tanya soal risiko, NPT, skenario, HSSE…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoComplete="off"
            />
            <button type="submit" className="btn btn-primary !px-3" aria-label="Kirim" disabled={!input.trim()}>
              <SendHorizontal size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
