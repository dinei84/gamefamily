import { useEffect, useRef, useState, type ReactNode } from 'react';

/** "GameFamily" riscado a giz de cera; é desenho, então não depende das fontes do aparelho. */
export function Wordmark() {
  return (
    <svg className="wordmark" viewBox="0 0 512 124" role="img" aria-label="GameFamily">
      <filter id="wax" x="-5%" y="-10%" width="110%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="2" seed="4" result="grain" />
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="5" result="rough" />
        <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -9 6" result="holes" />
        <feComposite in="rough" in2="holes" operator="in" />
      </filter>
      <g fill="none" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" filter="url(#wax)">
        <path stroke="#c93224" d="M62 36C52 18 18 20 14 54c-3 34 30 44 48 28 4-6 4-16 2-22l-22 1" />
        <path stroke="#1c62b0" d="M112 58c-12-14-34-6-34 14 0 20 24 22 34 4M113 54c-1 16-1 30 7 36" />
        <path stroke="#1f7a45" d="m134 54 1 36M135 68c7-18 23-18 23 0v22M158 68c7-18 24-18 24 0l1 22" />
        <path stroke="#c93224" d="m198 73 32-5c-2-22-32-20-33 4 0 22 25 22 35 10" />
        <path stroke="#1c62b0" d="m262 22-2 68M260 24l40-4M260 54l30-2" />
        <path stroke="#b8326f" d="M340 58c-12-14-34-6-34 14 0 20 24 22 34 4M341 54c-1 16-1 30 7 36" />
        <path stroke="#c93224" d="m362 54 1 36M363 68c7-18 23-18 23 0v22M386 68c7-18 24-18 24 0l1 22" />
        <path stroke="#1f7a45" d="M428 56v34M428 36l1 1" />
        <path stroke="#1c62b0" d="m446 18 1 66c0 6 5 7 9 5" />
        <path stroke="#b8326f" d="M468 54c2 24 22 26 28 2M497 54c1 36-1 62-23 58" />
      </g>
    </svg>
  );
}

/** Tela inteira com um recado curto. */
export function Message({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="message">
      <section className="sheet">
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}

const CONFIRM_MS = 3000;

/** Ação sem volta: o primeiro toque pergunta, o segundo confirma. */
export function ConfirmButton({ className, children, question, label, onConfirm }: {
  className?: string;
  children: ReactNode;
  question: string;
  label?: string;
  onConfirm(): void;
}) {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [asking]);

  return (
    <button
      type="button"
      className={`${className ?? ''} ${asking ? 'is-asking' : ''}`}
      aria-label={asking ? question : label}
      title={label}
      onClick={() => {
        setAsking(!asking);
        if (asking) onConfirm();
      }}
    >
      {asking ? question : children}
    </button>
  );
}

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="sheet dialog" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="dialog__body">
          <header className="dialog__header">
            <h2>{title}</h2>
            <button type="button" className="button button--quiet button--small" onClick={onClose}>
              Fechar
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
