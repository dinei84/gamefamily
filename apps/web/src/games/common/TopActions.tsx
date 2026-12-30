import type { ReactNode } from 'react';
import { TrophyIcon } from '../../platform/icons';
import { InviteButton } from '../../platform/Invite';

/** Canto do topo: ajuda, convite (só para o anfitrião) e placar. */
export function TopActions({ help, inviteCode, onOpenScores }: { help?: ReactNode; inviteCode: string | null; onOpenScores(): void }) {
  return (
    <div className="topbar__actions">
      {help}
      {inviteCode && <InviteButton code={inviteCode} />}
      <button type="button" className="button button--quiet button--icon" onClick={onOpenScores} aria-label="Ver placar e opções">
        <TrophyIcon />
      </button>
    </div>
  );
}
