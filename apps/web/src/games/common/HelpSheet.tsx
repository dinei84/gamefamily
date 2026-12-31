import { useState, type ReactNode } from 'react';
import { HelpIcon } from '../../platform/icons';
import { Sheet } from '../../platform/ui';
import './common.css';

/** O "?" do topo e a folha com as regras do jogo. */
export function HelpSheet({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button button--quiet button--icon" onClick={() => setOpen(true)} aria-label="Como se joga">
        <HelpIcon />
      </button>
      <Sheet open={open} title="Como se joga" onClose={() => setOpen(false)}>
        <div className="help">{children}</div>
      </Sheet>
    </>
  );
}
