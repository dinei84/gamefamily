import type { RabiscoView } from '@gamefamily/shared';
import { useEffect, useState } from 'react';

const SHOWN_MS = 2500;

/** Anúncio rápido de quem começou a desenhar; quem desenha não precisa dele. Montado de novo a cada vez. */
export function DrawerNotice({ view }: { view: RabiscoView }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="drawer-notice" role="status">
      {shown && view.drawer && view.role !== 'drawer' && (
        <p className="drawer-notice__card">
          <span aria-hidden="true">✏️</span>
          <strong>{view.drawer.name}</strong> está desenhando!
          {view.category && <small>Tema: {view.category}</small>}
        </p>
      )}
    </div>
  );
}
