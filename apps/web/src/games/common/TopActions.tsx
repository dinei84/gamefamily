import { TrophyIcon } from '../../platform/icons';
import { InviteButton } from '../../platform/Invite';

/** Canto do topo: convite (só para o anfitrião) e placar. */
export function TopActions({ inviteCode, onOpenScores }: { inviteCode: string | null; onOpenScores(): void }) {
  return (
    <div className="topbar__actions">
      {inviteCode && <InviteButton code={inviteCode} />}
      <button type="button" className="button button--quiet button--icon" onClick={onOpenScores} aria-label="Ver placar e opções">
        <TrophyIcon />
      </button>
    </div>
  );
}
