import { useState, type ReactNode } from 'react';
import { ExitIcon, TrophyIcon } from '../../platform/icons';
import { InviteButton } from '../../platform/Invite';
import { Sheet } from '../../platform/ui';

interface TopActionsProps {
  help?: ReactNode;
  /** null = não é o anfitrião: não convida nem encerra o jogo. */
  host: HostControls | null;
  onOpenScores(): void;
}

export interface HostControls {
  inviteCode: string;
  onExitGame(): void;
}

/** Canto do topo: ajuda, placar e, para o anfitrião, convite e saída do jogo. */
export function TopActions({ help, host, onOpenScores }: TopActionsProps) {
  return (
    <div className="topbar__actions">
      {help}
      {host && <InviteButton code={host.inviteCode} />}
      <button type="button" className="button button--quiet button--icon" onClick={onOpenScores} aria-label="Ver placar e opções">
        <TrophyIcon />
      </button>
      {host && <ExitGameButton onExit={host.onExitGame} />}
    </div>
  );
}

/** Encerra o jogo para todos, sem desfazer a sala. Pergunta antes: fica ao lado do placar. */
function ExitGameButton({ onExit }: { onExit(): void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="button button--quiet button--icon" onClick={() => setAsking(true)} aria-label="Sair do jogo">
        <ExitIcon />
      </button>
      <Sheet open={asking} title="Sair do jogo?" onClose={() => setAsking(false)}>
        <p>A partida acaba agora para todos, sem pódio, e a sala volta à escolha de jogos.</p>
        <div className="dialog__actions">
          <button type="button" className="button button--quiet" onClick={() => setAsking(false)}>
            Continuar jogando
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              setAsking(false);
              onExit();
            }}
          >
            Encerrar para todos
          </button>
        </div>
      </Sheet>
    </>
  );
}
