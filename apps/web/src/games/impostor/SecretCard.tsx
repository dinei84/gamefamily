import type { ImpostorView } from '@gamefamily/shared';
import { useEffect, useState } from 'react';

interface SecretCardProps {
  view: ImpostorView;
  onSeen?(): void;
}

/**
 * Só mostra enquanto o dedo segura. Fechada, a carta do impostor é igual às outras,
 * e a palavra nem está na página: ninguém descobre nada olhando de lado.
 */
export function SecretCard({ view, onSeen }: SecretCardProps) {
  const [open, setOpen] = useState(false);
  const show = () => {
    setOpen(true);
    onSeen?.();
  };
  const hide = () => setOpen(false);

  // Soltar fora da carta, ou trocar de aplicativo, também esconde.
  useEffect(() => {
    if (!open) return;
    const events = ['pointerup', 'pointercancel', 'blur'] as const;
    for (const event of events) window.addEventListener(event, hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      for (const event of events) window.removeEventListener(event, hide);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [open]);

  return (
    <div className={`secret ${open ? 'secret--open' : ''}`}>
      {/* Acima do botão: o dedo não tapa a palavra. */}
      <div className="secret__face" role="status">
        {!open && <span aria-hidden="true">?</span>}
        {open && view.role === 'impostor' && (
          <>
            <strong>Você é o impostor</strong>
            <small>Finja que sabe a palavra</small>
          </>
        )}
        {open && view.role === 'innocent' && (
          <>
            <strong>{view.word}</strong>
            <small>O impostor não sabe a palavra</small>
          </>
        )}
      </div>
      <button
        type="button"
        className="secret__hold"
        onPointerDown={show}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) show();
        }}
        onKeyUp={hide}
        onBlur={hide}
      >
        Segure para ver sua carta
      </button>
    </div>
  );
}
